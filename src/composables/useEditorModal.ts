// src/components/editor/useEditorModal.ts
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  toRaw,
  watch,
  type Ref,
} from "vue";
import { useSpellcheck } from "@/composables/useSpellcheck";
import { useMessagesStore } from "@/stores/messages";

import {
  createCanvas,
  createChecklist,
  createCode,
  createDivider,
  createFromFile,
  createTable,
  createText,
  releaseBlock,
  uid,
} from "@/components/editor/editor.blocks"; // Проверьте, правильный ли у вас путь к блокам

import type {
  BlockHighlight,
  EditorBlock,
  EditorTheme,
  TextAlign,
  TextVariant,
} from "@/types/editor.types";
import type { EditorAction } from "@/types/toolbar.types";

const FILE_ACCEPT: Partial<Record<EditorAction, string>> = {
  image: "image/*",
  video: "video/*",
  audio: "audio/*",
  file: "",
};

export function useEditorModal(
  isOpen: Ref<boolean>,
  emit: (event: "close" | "save", ...args: any[]) => void,
) {
  const messagesStore = useMessagesStore();

  const {
    isChecking,
    issues,
    lastReport,
    checkBlocks,
    applySuggestion,
    autoFixAllBlocks,
  } = useSpellcheck();

  const initialBlock = createText();
  const blocks = ref<EditorBlock[]>([initialBlock]);
  const focusedId = ref<string | null>(initialBlock.id);
  const fileInput = ref<HTMLInputElement | null>(null);
  const sheetRef = ref<HTMLElement | null>(null);
  const isDragging = ref(false);

  const isToolbarCollapsed = ref(false);
  const currentTheme = ref<EditorTheme>("aether");

  const contextMenu = ref({
    isOpen: false,
    x: 0,
    y: 0,
  });

  const currentBlock = computed(() =>
    blocks.value.find((b) => b.id === focusedId.value),
  );

  const sending = ref(false);
  const sendError = ref("");
  const canSend = computed(() => !sending.value &&
    blocks.value.some((b) => {
      if (b.type === "text") return b.text.trim().length > 0;
      if (b.type === "code") return b.code.trim().length > 0;
      if (b.type === "checklist")
        return b.items.some((i) => i.text.trim().length > 0);
      if (b.type === "table")
        return b.rows.some((r) => r.some((c) => c.trim().length > 0));
      if (b.type === "canvas")
        return b.nodes.length > 0 || b.strokes.length > 0;
      return true;
    }),
  );

  const closeModal = () => {
    emit("close");
  };

  const focusBlockById = async (id: string) => {
    focusedId.value = id;
    await nextTick();
    const el = sheetRef.value?.querySelector<HTMLElement>(
      `[data-block-id="${id}"] [data-block-focus]`,
    );
    el?.focus();
  };

  // Следим за пропсом isOpen
  watch(isOpen, async (open) => {
    if (open) {
      if (messagesStore.draftText?.trim()) {
        blocks.value = [createText(messagesStore.draftText)];
        messagesStore.draftText = "";
      } else if (!blocks.value.length) {
        blocks.value = [createText()];
      }
      const firstBlock = blocks.value[0];
      if (firstBlock) {
        await focusBlockById(firstBlock.id);
      }
    }
  });

  const insertBlocksAfter = (
    afterId: string | null,
    ...items: EditorBlock[]
  ) => {
    if (!items.length) return;
    const i = blocks.value.findIndex((b) => b.id === afterId);
    const at = i === -1 ? blocks.value.length : i + 1;
    blocks.value.splice(at, 0, ...items);

    const lastInserted = items[items.length - 1];
    if (lastInserted) {
      focusBlockById(lastInserted.id);
    }
  };

  const insertBlocks = (...items: EditorBlock[]) => {
    insertBlocksAfter(focusedId.value, ...items);
  };

  const removeBlock = (id: string) => {
    const index = blocks.value.findIndex((b) => b.id === id);
    const block = blocks.value[index];
    if (block) releaseBlock(block);

    blocks.value = blocks.value.filter((b) => b.id !== id);
    if (!blocks.value.length) {
      const fresh = createText();
      blocks.value.push(fresh);
      focusBlockById(fresh.id);
    } else {
      const prev = blocks.value[Math.max(0, index - 1)];
      if (prev) focusBlockById(prev.id);
    }
  };

  const duplicateFocusedBlock = () => {
    const b = currentBlock.value;
    if (!b) return;
    const raw = structuredClone(toRaw(b));
    raw.id = uid();
    insertBlocksAfter(b.id, raw);
  };

  const focusedText = () => {
    const b = currentBlock.value;
    return b?.type === "text" ? b : null;
  };

  const wrapTextBasic = (prefix: string, suffix = prefix) => {
    const b = focusedText();
    if (!b) return;
    b.text = `${b.text}${prefix}текст${suffix}`;
  };

  const addFiles = (files: File[]) => {
    if (files.length) insertBlocks(...files.map((f) => createFromFile(f)));
  };

  const openPicker = (accept: string) => {
    const el = fileInput.value;
    if (!el) return;
    el.accept = accept;
    el.value = "";
    el.click();
  };

  const onPicked = (e: Event) => {
    addFiles(Array.from((e.target as HTMLInputElement).files ?? []));
  };

  const onDragOver = (e: DragEvent) => {
    if (e.dataTransfer?.types.includes("Files")) isDragging.value = true;
  };

  const onDragLeave = (e: DragEvent) => {
    const host = e.currentTarget as HTMLElement;
    if (!host.contains(e.relatedTarget as Node)) isDragging.value = false;
  };

  const onDrop = (e: DragEvent) => {
    isDragging.value = false;
    addFiles(Array.from(e.dataTransfer?.files ?? []));
  };

  const onPaste = (e: ClipboardEvent) => {
    const files = Array.from(e.clipboardData?.files ?? []);
    if (!files.length) return;
    e.preventDefault();
    addFiles(files);
  };

  const openContextMenu = (e: MouseEvent, blockId?: string) => {
    if (blockId) focusedId.value = blockId;
    contextMenu.value = {
      isOpen: true,
      x: e.clientX,
      y: e.clientY,
    };
  };

  const handleFormat = (action: EditorAction, value?: unknown) => {
    const accept = FILE_ACCEPT[action];
    if (accept !== undefined) return openPicker(accept);

    switch (action) {
      case "text_block":
        return insertBlocks(createText());
      case "code_block":
        return insertBlocks(createCode());
      case "todo":
        return insertBlocks(createChecklist());
      case "table":
        return insertBlocks(createTable());
      case "divider":
        return insertBlocks(createDivider());
      case "canvas":
        return insertBlocks(createCanvas());
      case "variant": {
        const b = focusedText();
        if (b) b.variant = value as TextVariant;
        else
          insertBlocks(
            Object.assign(createText(), { variant: value as TextVariant }),
          );
        return;
      }
      case "align": {
        const b = focusedText();
        if (b) b.align = value as TextAlign;
        return;
      }
      case "highlight": {
        if (currentBlock.value)
          currentBlock.value.highlight = value as BlockHighlight;
        return;
      }
      case "theme": {
        currentTheme.value = value as EditorTheme;
        return;
      }
      case "bold":
        return wrapTextBasic("**");
      case "italic":
        return wrapTextBasic("*");
      case "underline":
        return wrapTextBasic("__");
      case "strike":
        return wrapTextBasic("~~");
      case "code":
        return wrapTextBasic("`");
      case "list":
      case "ordered_list":
        return insertBlocks(createText("\n"));
      case "duplicate_block":
        return duplicateFocusedBlock();
      case "delete_block":
        if (focusedId.value) removeBlock(focusedId.value);
        return;
      case "spellcheck":
        return checkBlocks(blocks.value);
      case "ai_fix":
        return autoFixAllBlocks(blocks.value);
    }
  };

  const handleSendToChat = async () => {
    if (!canSend.value) return;
    const rawBlocks = toRaw(blocks.value);
    sending.value = true;
    sendError.value = "";
    try {
      await messagesStore.sendFromEditor(rawBlocks);
    } catch (reason) {
      sendError.value = reason instanceof Error ? reason.message : "Не удалось отправить заметку";
      return;
    } finally {
      sending.value = false;
    }
    emit("save", rawBlocks);

    const fresh = createText();
    blocks.value = [fresh];
    focusedId.value = fresh.id;
    closeModal();
  };

  const onGlobalKeydown = (e: KeyboardEvent) => {
    if (!isOpen.value) return;
    if ((e.ctrlKey || e.metaKey) && e.code === "Backslash") {
      e.preventDefault();
      isToolbarCollapsed.value = !isToolbarCollapsed.value;
    } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleSendToChat();
    }
  };

  onMounted(() => window.addEventListener("keydown", onGlobalKeydown));
  onBeforeUnmount(() => window.removeEventListener("keydown", onGlobalKeydown));

  // Возвращаем все переменные и функции, чтобы vue-компонент мог их использовать
  return {
    blocks,
    focusedId,
    fileInput,
    sheetRef,
    isDragging,
    isToolbarCollapsed,
    currentTheme,
    contextMenu,
    currentBlock,
    canSend,
    sendError,
    isChecking,
    issues,
    lastReport,
    closeModal,
    insertBlocksAfter,
    removeBlock,
    onPicked,
    onDragOver,
    onDragLeave,
    onDrop,
    onPaste,
    openContextMenu,
    handleFormat,
    handleSendToChat,
    applySuggestion,
    autoFixAllBlocks,
    createText,
  };
}
