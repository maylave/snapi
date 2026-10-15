// src/composables/useChatInput.ts
import { ref, computed, watch, nextTick, onBeforeUnmount } from "vue";
import { storeToRefs } from "pinia";
import type { Component } from "vue";
import {
  FileText,
  Image as ImageIcon,
  Video,
  Code,
  Palette,
  ListTodo,
  Link as LinkIcon,
  Mic,
} from "lucide-vue-next";
import { useContextMenuStore } from "@/stores/contexMenu";
import { useSettingsStore } from "@/stores/settings";
import {
  getCompactAttachmentItems,
  getFullAttachmentItems,
  DEFAULT_USE_BIG_PICKER,
  type ChatAttachment,
  type AttachmentHandlers,
} from "@/config/chatInput";

interface UseChatInputOptions {
  modelValue: () => string;
  onUpdateModelValue: (val: string) => void;
  onSend: (payload: { text: string; attachments: ChatAttachment[] }) => void;
  onUploadFiles?: (files: File[]) => void;
}

export function useChatInput(options: UseChatInputOptions) {
  // --- Refs ---
  const textareaRef = ref<HTMLTextAreaElement>();
  const fileInputRef = ref<HTMLInputElement>();
  const plusBtnRef = ref<HTMLButtonElement>();

  // --- Состояние ---
  const acceptTypes = ref("*/*");
  const showBigPicker = ref(false);
  const showColorPicker = ref(false);
  const attachments = ref<ChatAttachment[]>([]);
  const isDraggingOver = ref(false);

  // Режим мини-конструктора (для кода, списка или ссылки)
  const activeCreator = ref<null | "code" | "todo" | "link">(null);
  const creatorInput = ref("");
  const creatorMeta = ref("ts");

  let idCounter = 0;
  const nextId = (prefix = "att") => `${prefix}-${++idCounter}-${Date.now()}`;

  // --- Сторы ---
  const contextMenuStore = useContextMenuStore();
  const settingsStore = useSettingsStore();
  const { isOpen: isMenuOpen } = storeToRefs(contextMenuStore);

  // --- Вычисляемые свойства ---
  const isPlusActive = computed(
    () =>
      attachments.value.length > 0 ||
      showBigPicker.value ||
      showColorPicker.value ||
      activeCreator.value !== null,
  );

  const canSend = computed(
    () =>
      options.modelValue().trim().length > 0 || attachments.value.length > 0,
  );

  // --- Закрытие всех всплывающих окон ---
  const closePopups = () => {
    showBigPicker.value = false;
    showColorPicker.value = false;
    activeCreator.value = null;
    if (isMenuOpen.value) contextMenuStore.close();
  };

  // --- Логика добавления ФАЙЛОВ ---
  const triggerFileInput = (accept: string) => {
    closePopups();
    acceptTypes.value = accept;
    nextTick(() => fileInputRef.value?.click());
  };

  const addFiles = (fileList: FileList | File[]) => {
    const filesArray = Array.from(fileList).filter(
      (f): f is File => f !== undefined,
    );
    if (!filesArray.length) return;

    filesArray.forEach((file) => {
      const isImg = file.type.startsWith("image/");
      attachments.value.push({
        id: nextId("file"),
        kind: "file",
        title: file.name,
        subtitle: `${file.type.split("/")[1]?.toUpperCase() || "FILE"} · ${formatSize(file.size)}`,
        file,
        size: file.size,
        mimeType: file.type,
        previewUrl: isImg ? URL.createObjectURL(file) : undefined,
      });
    });

    options.onUploadFiles?.(filesArray);
  };

  const onFilesSelected = (event: Event) => {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      addFiles(input.files);
      input.value = "";
    }
  };

  // 🌟 УЛУЧШЕННЫЙ МЕТОД: Поддержка вставки файлов и скриншотов из буфера обмена (Ctrl + V)
  const onPaste = (event: ClipboardEvent) => {
    const clipboardData = event.clipboardData;
    if (!clipboardData) return;

    // 1. Проверяем обычные файлы (если скопирован файл из папки)
    const files = clipboardData.files;
    if (files && files.length > 0) {
      addFiles(files);
      return;
    }

    // 2. Проверяем элементы (если это скриншот или скопированная картинка)
    const items = clipboardData.items;
    if (items) {
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          const blob = items[i].getAsFile();
          if (blob) {
            const fileName = `clipboard_image_${Date.now()}.png`;
            const file = new File([blob], fileName, { type: blob.type });
            imageFiles.push(file);
          }
        }
      }

      if (imageFiles.length > 0) {
        event.preventDefault();
        addFiles(imageFiles);
      }
    }
  };

  const onDrop = (event: DragEvent) => {
    isDraggingOver.value = false;
    if (event.dataTransfer?.files?.length) {
      addFiles(event.dataTransfer.files);
    }
  };

  // --- Логика добавления НЕ-ФАЙЛОВ (Цвет, Код, Чек-лист, Ссылка) ---
  const addColor = (hex: string) => {
    attachments.value.push({
      id: nextId("color"),
      kind: "color",
      title: hex.toUpperCase(),
      subtitle: "HEX ЦВЕТ",
      color: hex.toUpperCase(),
    });
  };

  const openCreator = (type: "code" | "todo" | "link") => {
    activeCreator.value = type;
    creatorInput.value = "";
    creatorMeta.value = type === "code" ? "ts" : "";
  };

  const confirmCreator = () => {
    const raw = creatorInput.value.trim();
    if (!raw || !activeCreator.value) {
      activeCreator.value = null;
      return;
    }

    if (activeCreator.value === "code") {
      const lines = raw.split("\n").length;
      attachments.value.push({
        id: nextId("code"),
        kind: "code",
        title: `Сниппет (${creatorMeta.value || "txt"})`,
        subtitle: `${lines} стр. кода`,
        code: { language: creatorMeta.value || "txt", content: raw },
      });
    } else if (activeCreator.value === "todo") {
      const items = raw
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((text) => ({ text, done: false }));
      attachments.value.push({
        id: nextId("todo"),
        kind: "todo",
        title: "Чек-лист",
        subtitle: `${items.length} задач(и)`,
        todoList: items,
      });
    } else if (activeCreator.value === "link") {
      attachments.value.push({
        id: nextId("link"),
        kind: "link",
        title: creatorMeta.value.trim() || raw,
        subtitle: "ССЫЛКА",
        url: raw,
      });
    }

    creatorInput.value = "";
    activeCreator.value = null;
  };

  // --- Обработчики для меню вложений ---
  const attachmentHandlers: AttachmentHandlers = {
    onPickPhoto: () => triggerFileInput("image/*"),
    onPickVideo: () => triggerFileInput("video/*"),
    onPickFile: () => triggerFileInput("*/*"),
    onAddCode: () => openCreator("code"),
    onAddColor: () => {
      closePopups();
      showColorPicker.value = true;
    },
    onAddTodo: () => openCreator("todo"),
    onAddLink: () => openCreator("link"),
  };

  const fullAttachmentItems = computed(() =>
    getFullAttachmentItems(attachmentHandlers),
  );

  // --- Удаление и очистка ---
  const removeAttachment = (id: string) => {
    const index = attachments.value.findIndex((a) => a.id === id);
    if (index !== -1) {
      const item = attachments.value[index];
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      attachments.value.splice(index, 1);
    }
  };

  const clearAllAttachments = () => {
    attachments.value.forEach((a) => {
      if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
    });
    attachments.value = [];
  };

  onBeforeUnmount(() => clearAllAttachments());

  // --- Кнопка "+" / "X" ---
  const toggleAttachmentMenu = () => {
    if (!plusBtnRef.value) return;

    const settingDef = {
      id: "enable_attachment_picker",
      defaultValue: DEFAULT_USE_BIG_PICKER,
    };
    const useBig = settingsStore.get(settingDef as any) as boolean;

    if (useBig) {
      showBigPicker.value = !showBigPicker.value;
    } else {
      const items = getCompactAttachmentItems(attachmentHandlers);
      contextMenuStore.toggleAt(plusBtnRef.value, items, "top", "compact");
    }
  };

  const handlePlusAction = () => {
    if (isPlusActive.value) {
      if (showBigPicker.value || showColorPicker.value || activeCreator.value) {
        closePopups();
        return;
      }
      if (attachments.value.length > 0) {
        clearAllAttachments();
      }
    } else {
      toggleAttachmentMenu();
    }
  };

  // --- Авто-высота и отправка ---
  const autoResize = () => {
    const textarea = textareaRef.value;
    if (!textarea) return;
    const max = parseFloat(getComputedStyle(textarea).maxHeight) || 150;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, max)}px`;
  };

  const onInput = (event: Event) => {
    const target = event.target as HTMLTextAreaElement;
    options.onUpdateModelValue(target.value);
    autoResize();
  };

  const handleSend = () => {
    if (!canSend.value) return;
    options.onSend({
      text: options.modelValue(),
      attachments: [...attachments.value],
    });
    attachments.value = [];
    closePopups();
  };

  watch(options.modelValue, async (newVal) => {
    if (!newVal) {
      await nextTick();
      autoResize();
    }
  });

  const formatSize = (bytes: number): string => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  const getAttachmentIcon = (att: ChatAttachment): Component => {
    if (att.kind === "code") return Code;
    if (att.kind === "color") return Palette;
    if (att.kind === "todo") return ListTodo;
    if (att.kind === "link") return LinkIcon;
    if (att.kind === "voice") return Mic;
    if (att.mimeType?.startsWith("image/")) return ImageIcon;
    if (att.mimeType?.startsWith("video/")) return Video;
    return FileText;
  };

  return {
    textareaRef,
    fileInputRef,
    plusBtnRef,
    acceptTypes,
    showBigPicker,
    showColorPicker,
    attachments,
    isDraggingOver,
    activeCreator,
    creatorInput,
    creatorMeta,
    isMenuOpen,
    isPlusActive,
    canSend,
    fullAttachmentItems,
    onFilesSelected,
    addColor,
    onPaste,
    onDrop,
    confirmCreator,
    removeAttachment,
    handlePlusAction,
    onInput,
    handleSend,
    getAttachmentIcon,
  };
}
