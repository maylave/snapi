// src/composables/useChatInput.ts
import { checkInlineCodeTyping } from "@/utils/codeDetection";
import { ref, computed } from "vue";
import { storeToRefs } from "pinia";
import { useInputStore } from "@/stores/input";
import { useMessagesStore } from "@/stores/messages";
import {
  getFullAttachmentItems,
  type ChatAttachment,
} from "@/config/chatInput";
import { FileText, Image, Video, Music } from "lucide-vue-next";

export interface UseChatInputOptions {
  onSend: (payload: { text: string; attachments: ChatAttachment[] }) => void;
  onUploadFiles: (files: File[]) => void;
}

export function useChatInput(options: UseChatInputOptions) {
  const inputStore = useInputStore();
  const messagesStore = useMessagesStore();

  // 🌟 1. ГЛОБАЛЬНОЕ СОСТОЯНИЕ (Из стора)
  const {
    text: modelValue,
    attachments,
    activePanel,
  } = storeToRefs(inputStore);

  // 2. DOM Рефы
  const textareaRef = ref<HTMLTextAreaElement | null>(null);
  const fileInputRef = ref<HTMLInputElement | null>(null);
  const plusBtnRef = ref<HTMLButtonElement | null>(null);

  // 3. UI Состояние
  const showBigPicker = ref(false);
  const isMenuOpen = ref(false);
  const isDraggingOver = ref(false);
  const editingAttachmentId = ref<string | null>(null);

  // 4. Подсказки (исправлено на any[] для совместимости с WordEntry)
  const showSuggestions = ref(false);
  const suggestions = ref<any[]>([]);
  const selectedSuggestionIndex = ref(0);
  const currentWordPrefix = ref("");

  // 5. Состояния для Inline-определения
  const inlineCodeState = ref({
    isCode: false,
    language: "",
    hasBackticks: false,
    prefixFound: false,
  });
  const inlineColorState = ref({ isColor: false, hex: "", title: "" });

  // 6. Начальные данные для нативных панелей
  const panelInitialCode = ref("");
  const panelInitialLang = ref("plaintext");
  const panelInitialFileName = ref("");
  const panelInitialColor = ref("#38bdf8");
  const panelInitialColorTitle = ref("");
  const panelInitialChecklistTitle = ref("");
  const panelInitialChecklistItems = ref<{ text: string; done: boolean }[]>(
    [],
  );
  const panelInitialLinkUrl = ref("");
  const panelInitialLinkTitle = ref("");

  const acceptTypes = "*/*";

  // --- ВЫЧИСЛЯЕМЫЕ СВОЙСТВА ---
  const isPlusActive = computed(
    () => activePanel.value !== null || showBigPicker.value || isMenuOpen.value,
  );
  const canSend = computed(
    () => modelValue.value.trim().length > 0 || attachments.value.length > 0,
  );

  // --- ОТКРЫТИЕ ПАНЕЛЕЙ ИЗ МЕНЮ ПЛЮСА ---
  const openPanelFromPicker = (
    panelId: string,
    payload?: Record<string, any>,
  ) => {
    showBigPicker.value = false;
    isMenuOpen.value = false;
    editingAttachmentId.value = null;
    inputStore.openPanel(panelId, payload);
  };

  const fullAttachmentItems = computed(() =>
    getFullAttachmentItems({
      onPickPhoto: () => {
        showBigPicker.value = false;
        fileInputRef.value?.click();
      },
      onPickVideo: () => {
        showBigPicker.value = false;
        fileInputRef.value?.click();
      },
      onPickFile: () => {
        showBigPicker.value = false;
        fileInputRef.value?.click();
      },
      onAddCode: () => openPanelFromPicker("code"),
      onAddColor: () => openPanelFromPicker("color"),
      onAddTodo: () => {
        panelInitialChecklistTitle.value = "";
        panelInitialChecklistItems.value = [];
        openPanelFromPicker("todo");
      },
      onAddLink: () => openPanelFromPicker("link"),
      onCamera: () => openPanelFromPicker("camera"),
      onVoice: () => openPanelFromPicker("voice"),
      onOpenPluginPanel: (panelId, defaultProps) =>
        openPanelFromPicker(panelId, defaultProps),
    }),
  );

  // --- ЛОГИКА ВВОДА ---
  const onInput = (e: Event) => {
    const target = e.target as HTMLTextAreaElement;
    inputStore.setText(target.value);

    target.style.height = "auto";
    target.style.height = `${Math.min(target.scrollHeight, 150)}px`;

    checkForInlineTriggers(target.value);
    updateSuggestions();
  };

  const checkForInlineTriggers = (val: string) => {
    inlineCodeState.value = checkInlineCodeTyping(val);
  };

  // --- МЕТОДЫ ВЛОЖЕНИЙ ---
  const removeAttachment = (id: string) => inputStore.removeAttachment(id);
  const clearAllAttachments = () => inputStore.clearAttachments();

  const editAttachment = (item: ChatAttachment) => {
    editingAttachmentId.value = item.id;
    if (item.kind === "code" && item.code) {
      panelInitialLang.value = item.code.language;
      panelInitialCode.value = item.code.content;
      inputStore.openPanel("code");
    } else if (item.kind === "color" && item.color) {
      panelInitialColor.value = item.color;
      panelInitialColorTitle.value = item.title;
      inputStore.openPanel("color");
    } else if (item.kind === "todo" && item.todoList) {
      panelInitialChecklistTitle.value = item.title;
      panelInitialChecklistItems.value = item.todoList.map((t) => ({
        text: t.text,
        done: t.done,
      }));
      inputStore.openPanel("todo", { initialStyle: item.listStyle });
    } else if (item.kind === "link" && item.url) {
      panelInitialLinkUrl.value = item.url;
      panelInitialLinkTitle.value = item.title;
      inputStore.openPanel("link");
    } else if (item.meta) {
      inputStore.openPanel(item.kind, item.meta);
    }
  };

  const getAttachmentIcon = (item: ChatAttachment) => {
    if (item.mimeType?.startsWith("image/")) return Image;
    if (item.mimeType?.startsWith("video/")) return Video;
    if (item.mimeType?.startsWith("audio/")) return Music;
    return FileText;
  };

  // --- МЕТОДЫ ПАНЕЛЕЙ ---
  const handlePlusAction = () => {
    if (isPlusActive.value) {
      inputStore.closePanel();
      showBigPicker.value = false;
      isMenuOpen.value = false;
    } else {
      showBigPicker.value = true;
    }
  };

  const cancelEditing = () => {
    messagesStore.cancelEditMessage();
    inputStore.setText("");
  };

  // --- ОБРАБОТЧИКИ СОБЫТИЙ ---
  const handleSend = () => {
    if (!canSend.value) return;

    options.onSend({
      text: modelValue.value,
      attachments: [...attachments.value],
    });

    inputStore.setText("");
    inputStore.clearAttachments();
    inputStore.closePanel();
    editingAttachmentId.value = null;

    if (textareaRef.value) {
      textareaRef.value.style.height = "auto";
    }
    cancelEditing();
  };

  const handleKeydown = (e: KeyboardEvent) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
    if (e.key === "Escape") {
      if (messagesStore.editingMessage) cancelEditing();
      if (messagesStore.replyingMessage) messagesStore.cancelReplyMessage();
    }
  };

  const onFilesSelected = (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.files?.length) {
      options.onUploadFiles(Array.from(target.files));
    }
    target.value = "";
  };

  const onDrop = (e: DragEvent) => {
    isDraggingOver.value = false;
    if (e.dataTransfer?.files.length) {
      options.onUploadFiles(Array.from(e.dataTransfer.files));
    }
  };

  const onPaste = (e: ClipboardEvent) => {
    if (e.clipboardData?.files.length) {
      e.preventDefault();
      options.onUploadFiles(Array.from(e.clipboardData.files));
    }
  };

  // --- INLINE ЭКШЕНЫ ---
  const convertInlineCodeToSnippet = () => {
    inputStore.addAttachment({
      id: Date.now().toString(),
      kind: "code",
      title: "Сниппет",
      subtitle: inlineCodeState.value.language,
      code: {
        language: inlineCodeState.value.language,
        content: checkInlineCodeTyping(modelValue.value).code,
      },
    });
    inputStore.setText("");
    inlineCodeState.value.isCode = false;
  };

  const openInlineCodeInPanel = () => {
    panelInitialLang.value = inlineCodeState.value.language;
    panelInitialCode.value = checkInlineCodeTyping(modelValue.value).code;
    inputStore.openPanel("code");
    inputStore.setText("");
    inlineCodeState.value.isCode = false;
  };

  const convertInlineColorToChip = () => {
    inputStore.addAttachment({
      id: Date.now().toString(),
      kind: "color",
      title: inlineColorState.value.title || inlineColorState.value.hex,
      subtitle: "Цвет",
      color: inlineColorState.value.hex,
    });
    inputStore.setText("");
    inlineColorState.value.isColor = false;
  };

  const openInlineColorInPanel = () => {
    panelInitialColor.value = inlineColorState.value.hex;
    inputStore.openPanel("color");
    inlineColorState.value.isColor = false;
  };

  // --- СИСТЕМНЫЕ ПОДСКАЗКИ ---
  const updateSuggestions = () => {
    showSuggestions.value = false;
  };

  const applySuggestion = (_suggestion: any) => {
    // Исправлено на any
    showSuggestions.value = false;
  };

  // --- ОБРАБОТЧИКИ НАТИВНЫХ ПАНЕЛЕЙ ---
  const handleConfirmCode = (payload: {code: string; language: string; fileName: string}) => {
    inputStore.addAttachment({
      id: editingAttachmentId.value || Date.now().toString(),
      kind: "code",
      title: payload.fileName,
      code: {language: payload.language, content: payload.code},
    });
    editingAttachmentId.value = null;
    inputStore.closePanel();
  };

  const handleConfirmColor = (payload: any) => {
    inputStore.addAttachment({
      id: editingAttachmentId.value || Date.now().toString(),
      kind: "color",
      ...payload,
    });
    editingAttachmentId.value = null;
    inputStore.closePanel();
  };

  const handleConfirmChecklist = (payload: {title: string; items: NonNullable<ChatAttachment["todoList"]>; style: ChatAttachment["listStyle"]}) => {
    inputStore.addAttachment({
      id: editingAttachmentId.value || Date.now().toString(),
      kind: "todo",
      title: payload.title,
      todoList: payload.items,
      listStyle: payload.style,
    });
    editingAttachmentId.value = null;
    inputStore.closePanel();
  };

  const handleConfirmLink = (payload: any) => {
    inputStore.addAttachment({
      id: editingAttachmentId.value || Date.now().toString(),
      kind: "link",
      ...payload,
    });
    editingAttachmentId.value = null;
    inputStore.closePanel();
  };

  const handleConfirmCameraPhoto = (file: File) => {
    options.onUploadFiles([file]);
    inputStore.closePanel();
  };

  const handleConfirmVoiceRecording = (file: File) => {
    options.onUploadFiles([file]);
    inputStore.closePanel();
  };

  return {
    textareaRef,
    fileInputRef,
    plusBtnRef,
    modelValue,
    attachments,
    activePanel,
    acceptTypes,
    showBigPicker,
    isDraggingOver,
    isMenuOpen,
    isPlusActive,
    canSend,
    editingAttachmentId,
    fullAttachmentItems,
    panelInitialCode,
    panelInitialLang,
    panelInitialFileName,
    panelInitialColor,
    panelInitialColorTitle,
    panelInitialChecklistTitle,
    panelInitialChecklistItems,
    panelInitialLinkUrl,
    panelInitialLinkTitle,
    inlineCodeState,
    inlineColorState,
    showSuggestions,
    suggestions,
    selectedSuggestionIndex,
    currentWordPrefix,
    onInput,
    handleSend,
    handleKeydown,
    onFilesSelected,
    onPaste,
    onDrop,
    handlePlusAction,
    removeAttachment,
    clearAllAttachments,
    editAttachment,
    cancelEditing,
    getAttachmentIcon,
    updateSuggestions,
    applySuggestion,
    convertInlineCodeToSnippet,
    openInlineCodeInPanel,
    convertInlineColorToChip,
    openInlineColorInPanel,
    handleConfirmCode,
    handleConfirmColor,
    handleConfirmChecklist,
    handleConfirmLink,
    handleConfirmCameraPhoto,
    handleConfirmVoiceRecording,
  };
}
