<!-- src/components/ChatHome/chat-input/ChatInput.vue -->
<script setup lang="ts">
import { useMessageMarks } from "@/stores/messageMarks";
import { computed } from "vue";
import {
  Plus,
  X as XIcon,
  Send,
  Maximize2,
  Code,
  FileCode2,
  Trash2,
  Edit3,
  CornerUpLeft,
  Check,
  Palette,
} from "lucide-vue-next";
import AttachmentPicker from "@/components/ui/AttachmentPicker.vue";
import SuggestionsMenu from "./SuggestionsMenu.vue";
import { useChatInput } from "@/composables/useChatInput";
import { useMessagesStore } from "@/stores/messages";
import { useInputStore } from "@/stores/input";
import type { ChatAttachment } from "@/config/chatInput";
import { chatTextFileThreshold, getChatFileViewer } from "@/config/chatFileViewers";
import { useModalStore } from "@/stores/appModal";
import { pluginRegistry } from "@/services/plugins/ComponentRegistry";

// Нативные панели
import CodePanel from "./panels/CodePanel.vue";
import ColorPanel from "./panels/ColorPanel.vue";
import ChecklistPanel from "./panels/ChecklistPanel.vue";
import LinkPanel from "./panels/LinkPanel.vue";
import CameraPanel from "./panels/CameraPanel.vue";
import VoicePanel from "./panels/VoicePanel.vue";

const props = defineProps<{ placeholder?: string; compact?: boolean }>(); // modelValue убран
const emit = defineEmits<{
  send: [payload: { text: string; attachments: ChatAttachment[] }];
  typing: [hasText: boolean];
}>();

const modal = useModalStore();
const messagesStore = useMessagesStore();
const inputStore = useInputStore();
const marks = useMessageMarks();
const tagSuggestions = computed(() => {
  const match = inputStore.text.match(/(?:^|\s)#([\p{L}\p{N}_-]*)$/u);
  if (!match) return [];
  const prefix = match[1]!.normalize("NFC").toLocaleLowerCase();
  const known = Object.values(marks.entries).flatMap(mark => [...mark.tags, ...(mark.inlineTags ?? [])]);
  return [...new Set(known)].filter(tag => tag.startsWith(prefix) && tag !== prefix).slice(0, 6);
});
function completeTag(tag: string) {
  inputStore.setText(inputStore.text.replace(/#[\p{L}\p{N}_-]*$/u, () => "#" + tag + " "));
  textareaRef.value?.focus();
}

const {
  textareaRef,
  fileInputRef,
  plusBtnRef,
  acceptTypes,
  showBigPicker,
  activePanel,
  editingAttachmentId,
  editAttachment,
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
  convertInlineCodeToSnippet,
  openInlineCodeInPanel,
  inlineColorState,
  convertInlineColorToChip,
  openInlineColorInPanel,
  cancelEditing,
  showSuggestions,
  suggestions,
  selectedSuggestionIndex,
  currentWordPrefix,
  applySuggestion,
  handleKeydown,
  updateSuggestions,
  attachments,
  isDraggingOver,
  isMenuOpen,
  isPlusActive,
  canSend,
  fullAttachmentItems,
  onFilesSelected,
  onPaste,
  onDrop,
  removeAttachment,
  clearAllAttachments,
  handlePlusAction,
  onInput,
  handleSend,
  getAttachmentIcon,
  handleConfirmCode,
  handleConfirmColor,
  handleConfirmChecklist,
  handleConfirmLink,
  handleConfirmCameraPhoto,
  handleConfirmVoiceRecording,
} = useChatInput({
  // 🌟 Убрали modelValue, так как теперь он в Pinia
  onSend: (payload) => emit("send", payload),
  onUploadFiles: addFiles,
});

function onDraftInput(event: Event) {
  onInput(event);
  const target = event.target as HTMLTextAreaElement;
  emit("typing", !messagesStore.editingMessage && !!target.value.trim());
}

function addFiles(files: File[]) {
  for (const file of files) {
    inputStore.addAttachment({
      id: crypto.randomUUID(), kind: "file", title: file.name, file,
      subtitle: getChatFileViewer(file.name)?.label.toUpperCase(),
    });
  }
}

defineExpose({ addFiles });

const handleConfirmPlugin = (panelId: string, payload: any) => {
  const pluginDef = pluginRegistry.get("input-panels", panelId);
  const customFormatter = pluginDef?.options?.formatAttachment;

  const baseAttachment: ChatAttachment = customFormatter
    ? {
        id: editingAttachmentId.value || Date.now().toString(),
        ...customFormatter(payload),
      }
    : {
        id: editingAttachmentId.value || Date.now().toString(),
        kind: panelId,
        title: payload?.title || pluginDef?.options?.label || panelId,
        subtitle: payload?.subtitle || "Плагин",
        meta: payload,
      };

  inputStore.addAttachment(baseAttachment);
  editingAttachmentId.value = null;
  inputStore.closePanel();
};

const resolveAttachmentIcon = (item: ChatAttachment) => {
  const pluginPanel = pluginRegistry.get("input-panels", item.kind);
  if (pluginPanel?.options?.icon) {
    return pluginPanel.options.icon;
  }
  return getAttachmentIcon(item);
};

const getMessagePreview = (msg: any, fallbackText: string) => {
  if (!msg) return "";
  for (const b of msg.content) {
    if (b.type === "text" && b.text) return b.text;
    if (b.type === "code" && b.code) return `Код: ${b.fileName || b.language}`;
    if (b.type === "file" && b.name) return `Файл: ${b.name}`;
    if (b.title) return `${b.title}`;
  }
  return fallbackText;
};

const editingMessagePreview = computed(() =>
  getMessagePreview(messagesStore.editingMessage, "Вложение"),
);
const replyingMessagePreview = computed(() =>
  getMessagePreview(messagesStore.replyingMessage, "Сообщение"),
);

const isEditing = computed(() => !!messagesStore.editingMessage);
const isReplying = computed(() => !!messagesStore.replyingMessage);

const NATIVE_PANELS: Record<string, any> = {
  code: CodePanel,
  color: ColorPanel,
  todo: ChecklistPanel,
  link: LinkPanel,
  camera: CameraPanel,
  voice: VoicePanel,
};

const currentPanelComponent = computed(() => {
  if (!activePanel.value) return null;
  if (NATIVE_PANELS[activePanel.value]) {
    return NATIVE_PANELS[activePanel.value];
  }
  return (
    pluginRegistry.get("input-panels", activePanel.value)?.component || null
  );
});

const currentPanelProps = computed(() => {
  switch (activePanel.value) {
    case "code":
      return {
        initialCode: panelInitialCode.value,
        initialLang: panelInitialLang.value,
        initialFileName: panelInitialFileName.value,
      };
    case "color":
      return {
        initialColor: panelInitialColor.value,
        initialTitle: panelInitialColorTitle.value,
      };
    case "todo":
      return {
        initialTitle: panelInitialChecklistTitle.value,
        initialItems: panelInitialChecklistItems.value,
        initialStyle: inputStore.panelPayload.initialStyle,
      };
    case "link":
      return {
        initialUrl: panelInitialLinkUrl.value,
        initialTitle: panelInitialLinkTitle.value,
      };
    default: {
      if (!activePanel.value) return {};
      const pluginDef = pluginRegistry.get("input-panels", activePanel.value);
      return {
        ...(pluginDef?.options?.defaultProps ?? {}),
        ...inputStore.panelPayload,
      };
    }
  }
});

const onPanelConfirm = (payload: any) => {
  switch (activePanel.value) {
    case "code":
      handleConfirmCode(payload);
      break;
    case "color":
      handleConfirmColor(payload);
      break;
    case "todo":
      handleConfirmChecklist(payload);
      break;
    case "link":
      handleConfirmLink(payload);
      break;
    case "camera":
      handleConfirmCameraPhoto(payload);
      break;
    case "voice":
      handleConfirmVoiceRecording(payload);
      break;
    default:
      if (activePanel.value) {
        handleConfirmPlugin(activePanel.value, payload);
      }
  }
};
</script>

<template>
  <div
    :class="compact ? 'quick-input' : 'px-4 pb-6'" class="w-full mx-auto mt-auto shrink-0 flex flex-col justify-end relative"
    @dragover.prevent="isDraggingOver = true"
    @dragleave.prevent="isDraggingOver = false"
    @drop.prevent="onDrop"
  >
    <!-- Объединенный блок Редактирования / Ответа -->
    <Transition name="picker">
      <div
        v-if="isEditing || isReplying"
        class="mb-2.5 px-3.5 py-2 panel-glass flex items-center justify-between gap-3 z-20 relative text-white animate-fadeIn"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <div
            class="size-7 rounded-xl border flex items-center justify-center shrink-0"
            :class="
              isEditing
                ? 'bg-sky-500/20 text-sky-400 border-sky-500/30'
                : 'bg-violet-500/20 text-violet-400 border-violet-500/30'
            "
          >
            <Edit3 class="w-3.5 h-3.5" v-if="isEditing" />
            <CornerUpLeft class="w-3.5 h-3.5" v-else />
          </div>
          <div class="flex flex-col min-w-0 text-xs">
            <span
              class="font-semibold flex items-center gap-1.5"
              :class="isEditing ? 'text-sky-300' : 'text-violet-300'"
            >
              <span>{{
                isEditing ? "Редактирование сообщения" : "Ответ на сообщение"
              }}</span>
              <span
                v-if="isEditing"
                class="text-[10px] text-white/40 font-mono font-normal"
                >(Esc для отмены)</span
              >
            </span>
            <span class="text-white/60 text-[11px] truncate">
              {{ isEditing ? editingMessagePreview : replyingMessagePreview }}
            </span>
          </div>
        </div>

        <button
          type="button"
          @click="
            isEditing ? cancelEditing() : messagesStore.cancelReplyMessage()
          "
          class="size-7 flex items-center justify-center rounded-lg text-white/40 hover:text-white hover:bg-white/10 transition-colors"
          title="Отменить"
        >
          <XIcon class="w-3.5 h-3.5" />
        </button>
      </div>
    </Transition>

    <!-- 1. БЛОК ОПРЕДЕЛЕНИЯ КОДА -->
    <Transition name="picker">
      <div
        v-if="inlineCodeState.isCode && !activePanel && attachments.length < 5"
        class="mb-2.5 px-3.5 py-2 panel-glass flex items-center justify-between gap-3 z-20 relative text-white animate-fadeIn"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <div
            class="size-7 rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30 flex items-center justify-center shrink-0"
          >
            <Code class="w-3.5 h-3.5" />
          </div>
          <div class="flex items-center gap-1.5 text-xs truncate">
            <span class="text-white/70 font-medium">Обнаружен код:</span>
            <span
              class="font-mono font-bold text-sky-300 uppercase bg-sky-500/15 px-2 py-0.5 rounded border border-sky-500/25"
            >
              {{ inlineCodeState.language }}
            </span>
            <span
              v-if="inlineCodeState.hasBackticks"
              class="text-white/40 text-[11px]"
              >(markdown)</span
            >
            <span
              v-else-if="inlineCodeState.prefixFound"
              class="text-white/40 text-[11px]"
              >(команда)</span
            >
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            @click="convertInlineCodeToSnippet"
            class="text-xs px-3 py-1 rounded-lg bg-sky-500/20 text-sky-300 hover:bg-sky-500 hover:text-white border border-sky-500/30 transition-all font-medium flex items-center gap-1.5 shadow-sm"
          >
            <FileCode2 class="w-3.5 h-3.5" /><span>В сниппет</span>
          </button>
          <button
            type="button"
            @click="openInlineCodeInPanel"
            class="text-xs px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/10 transition-all font-medium"
          >
            <span>В панель</span>
          </button>
        </div>
      </div>
    </Transition>

    <!-- 1.1 ПЛАШКА ОБНАРУЖЕННОГО ЦВЕТА -->
    <Transition name="picker">
      <div
        v-if="inlineColorState.isColor && activePanel !== 'color'"
        class="mb-2.5 p-2 px-3 panel-glass flex items-center justify-between gap-3 text-white z-20 relative animate-scaleIn"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <div
            class="size-6 rounded-lg border border-white/25 shrink-0 flex items-center justify-center p-0.5 shadow-sm"
          >
            <div
              class="w-full h-full rounded-md border border-white/30 shadow-inner"
              :style="{ backgroundColor: inlineColorState.hex }"
            ></div>
          </div>
          <div class="flex items-center gap-2 text-xs truncate">
            <span class="text-white/70 font-medium">Обнаружен цвет:</span>
            <span
              class="font-mono font-bold text-sky-300 bg-sky-500/15 px-2 py-0.5 rounded border border-sky-500/25"
              >{{ inlineColorState.hex }}</span
            >
            <span
              v-if="
                inlineColorState.title &&
                inlineColorState.title !== inlineColorState.hex
              "
              class="text-white/60 text-[11px] truncate"
            >
              «{{ inlineColorState.title }}»
            </span>
            <span class="text-white/40 text-[10px] hidden sm:inline"
              >Нажмите
              <kbd
                class="px-1 py-0.5 rounded bg-white/10 text-white/80 font-mono"
                >Tab</kbd
              >
              чтобы прикрепить</span
            >
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            @click="convertInlineColorToChip"
            class="text-xs px-3 py-1 rounded-lg bg-sky-500/20 text-sky-300 hover:bg-sky-500 hover:text-white border border-sky-500/30 transition-all font-medium flex items-center gap-1.5 shadow-sm"
          >
            <Palette class="w-3.5 h-3.5" /><span>Прикрепить</span>
          </button>
          <button
            type="button"
            @click="openInlineColorInPanel"
            class="text-xs px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/10 transition-all font-medium"
          >
            <span>В палитру</span>
          </button>
        </div>
      </div>
    </Transition>

    <!-- 2. КОМПАКТНЫЕ ПАНЕЛИ НАД ИНПУТОМ -->
    <Transition name="picker">
      <component
        v-if="currentPanelComponent"
        :is="currentPanelComponent"
        v-bind="currentPanelProps"
        @close="inputStore.closePanel()"
        @confirm="onPanelConfirm"
      />
    </Transition>

    <div v-if="tagSuggestions.length" class="mb-2 flex flex-wrap gap-1" aria-label="Подсказки тегов">
      <button v-for="tag in tagSuggestions" :key="tag" type="button" class="rounded-lg bg-(--menu-bg) px-2 py-1 text-xs text-accent" @mousedown.prevent @click="completeTag(tag)">#{{ tag }}</button>
    </div>
    <!-- 3. ТРЕЙ ВЫБРАННЫХ ВЛОЖЕНИЙ -->
    <Transition name="picker">
      <div
        v-if="attachments.length > 0"
        class="flex gap-2 mb-3 px-1 overflow-x-auto custom-scrollbar z-20 relative"
      >
        <div
          v-for="item in attachments"
          :key="item.id"
          @click="editAttachment(item)"
          class="group/att flex items-center gap-3 pl-3 pr-2 py-2 rounded-full border backdrop-blur-md transition-all cursor-pointer hover:border-sky-400/50 hover:bg-white/10 shrink-0 shadow-lg select-none"
          :class="{
            'ring-2 ring-sky-400 border-sky-400 bg-sky-500/15':
              editingAttachmentId === item.id,
          }"
          style="
            background: var(--input-bg, rgba(15, 23, 42, 0.6));
            border-color: var(--input-border, rgba(255, 255, 255, 0.1));
            color: var(--input-text, #fff);
          "
        >
          <div
            class="size-8 rounded-full flex items-center justify-center bg-white/5 shrink-0 overflow-hidden"
          >
            <img
              v-if="item.previewUrl"
              :src="item.previewUrl"
              class="w-full h-full object-cover"
            />
            <span
              v-else-if="item.kind === 'color'"
              class="w-full h-full rounded-full border border-white/20"
              :style="{
                backgroundColor: item.color?.split(' ')[0] || item.color,
              }"
            />
            <component
              v-else
              :is="resolveAttachmentIcon(item)"
              class="w-4 h-4 opacity-70"
            />
          </div>
          <div class="flex flex-col min-w-0 max-w-[160px]">
            <span
              class="text-sm font-medium truncate leading-tight group-hover/att:text-sky-300 transition-colors"
              >{{ item.title }}</span
            >
            <span class="text-xs opacity-50 uppercase leading-tight truncate">{{
              item.subtitle
            }}</span>
          </div>
          <button
            type="button"
            @click.stop="removeAttachment(item.id)"
            class="size-6 flex items-center justify-center rounded-full hover:bg-white/15 hover:text-rose-400 transition-colors ml-1"
          >
            <XIcon class="w-3.5 h-3.5" />
          </button>
        </div>
        <button
          v-if="attachments.length > 1"
          type="button"
          @click="clearAllAttachments"
          class="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs text-white/60 hover:text-rose-300 hover:border-rose-500/30 hover:bg-rose-500/10 backdrop-blur-md transition-all shrink-0 self-center"
          style="
            background: var(--input-bg, rgba(15, 23, 42, 0.6));
            border-color: var(--input-border, rgba(255, 255, 255, 0.1));
          "
        >
          <Trash2 class="w-3.5 h-3.5" /><span>Очистить всё</span>
        </button>
      </div>
    </Transition>

    <!-- 4. ОСНОВНОЕ ПОЛЕ ВВОДА -->
    <div class="ci-root relative group"
      :class="{ 'ci-menu-open': isMenuOpen || showBigPicker || activePanel, 'ci-modal-open': modal.activeId }">
      <div
        class="ci-glass absolute inset-0 transition-all"
        :class="{
          'ring-2 ring-sky-400 shadow-[0_0_15px_rgba(56,189,248,0.3)]':
            isDraggingOver,
        }"
      ></div>
      <div
        class="ci-glow-wrap absolute inset-0 pointer-events-none overflow-hidden opacity-0 group-focus-within:opacity-100 transition-opacity duration-700 z-0"
      >
        <div class="ci-glow-spin absolute -inset-[150%]"></div>
      </div>

      <div class="relative z-10 flex items-end" :class="compact ? 'gap-1 p-1.5' : 'gap-2.5 px-3 py-3'">
        <button
          ref="plusBtnRef"
          type="button"
          @mousedown.stop
          @click="handlePlusAction"
          class="mb-0.5 flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-full transition-all duration-300"
          :class="
            isPlusActive
              ? 'bg-sky-400 text-white shadow-[0_0_15px_rgba(56,189,248,0.5)] rotate-0'
              : 'bg-white/5 text-white/50 hover:bg-white/10 hover:text-white'
          "
        >
          <Transition mode="out-in" name="icon-fade">
            <XIcon class="w-5 h-5" key="x" v-if="isPlusActive" />
            <Plus
              :class="{ 'rotate-45': isMenuOpen && !isPlusActive }"
              class="w-5 h-5 transform transition-transform duration-300"
              key="plus"
              v-else
            />
          </Transition>
        </button>

        <input
          ref="fileInputRef"
          type="file"
          multiple
          :accept="acceptTypes"
          class="hidden"
          @change="onFilesSelected"
        />

        <div class="flex-1 min-w-0 pb-1">
          <textarea
            ref="textareaRef"
            data-chat-composer
            :value="inputStore.text"
            @input="onDraftInput"
            @blur="emit('typing', false)"
            @paste="onPaste"
            @keydown="handleKeydown"
            @click="updateSuggestions"
            @keyup="updateSuggestions"
            :placeholder="
              isEditing
                ? 'Редактируйте сообщение...'
                : placeholder || 'Напишите сообщение...'
            "
            :spellcheck="!inlineCodeState.isCode"
            :autocorrect="inlineCodeState.isCode ? 'off' : 'on'"
            :autocapitalize="inlineCodeState.isCode ? 'off' : 'sentences'"
            rows="1"
            class="ci-textarea w-full bg-transparent focus:outline-none leading-relaxed resize-none overflow-y-auto break-words whitespace-pre-wrap"
          ></textarea>
          <span v-if="inputStore.text.trim().length > chatTextFileThreshold" class="text-xs text-on-surface-variant">
            Длинный обычный текст сохранится в message.txt
          </span>
        </div>

        <button
          type="button"
          v-if="!compact && modal.hasModal('Editor')"
          title="Развернуть в редактор заметок"
          class="mb-0.5 flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-full bg-white/5 text-white/50 hover:bg-white/10 hover:text-white transition-all duration-200"
          @click="modal.toggle('Editor')"
        >
          <Maximize2 class="w-4 h-4" />
        </button>

        <button
          type="button"
          @click="handleSend"
          :disabled="!canSend"
          :title="isEditing ? 'Сохранить изменения' : 'Отправить'"
          class="ci-send flex-shrink-0 w-10 h-10 mb-0.5 flex items-center justify-center rounded-full transition-all duration-300"
          :class="
            canSend
              ? 'ci-send-active hover:scale-110 active:scale-95'
              : 'bg-white/5 text-white/30 cursor-not-allowed'
          "
        >
          <Check class="w-4 h-4" v-if="isEditing" />
          <Send
            :class="{ 'translate-x-[1px] rotate-12': canSend }"
            class="w-4 h-4 transform transition-transform duration-200"
            v-else
          />
        </button>
      </div>

      <Transition name="picker">
        <SuggestionsMenu
          v-if="showSuggestions && suggestions.length > 0"
          :suggestions="suggestions"
          :selected-index="selectedSuggestionIndex"
          :prefix="currentWordPrefix"
          @select="applySuggestion"
          @close="showSuggestions = false"
        />
      </Transition>

      <Transition name="picker">
        <AttachmentPicker
          :items="fullAttachmentItems"
          @close="showBigPicker = false"
          class="absolute bottom-full left-0 mb-3 z-30"
          v-if="showBigPicker"
        />
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.ci-root,
.ci-glass,
.ci-glow-wrap {
  border-radius: var(--input-radius, 32px);
}
.panel-glass {
  background-color: var(--input-bg, rgba(15, 23, 42, 0.65));
  border: 1px solid var(--input-border, rgba(255, 255, 255, 0.1));
  backdrop-filter: blur(var(--input-blur, 24px));
  -webkit-backdrop-filter: blur(var(--input-blur, 24px));
  box-shadow:
    var(--input-shadow, 0 8px 32px rgba(0, 0, 0, 0.3)),
    inset 0 2px 4px rgba(255, 255, 255, 0.05),
    inset 0 -1px 2px rgba(0, 0, 0, 0.2);
  border-radius: 20px;
}
.ci-root {
  --ci-base: var(--input-bg, rgba(15, 23, 42, 0.45));
  --ci-surface: var(--color-surface-container, #172536);
  --ci-solid: 0%;
  --ci-state-blur: var(--input-blur, 24px);
}
.ci-root:focus-within { --ci-solid: 20%; }
.ci-root.ci-menu-open {
  --ci-solid: 65%;
  --ci-state-blur: 30px;
}
.ci-root.ci-modal-open {
  --ci-solid: 82%;
  --ci-state-blur: 32px;
}
@media (max-width: 767px) {
  .ci-root { --ci-solid: 30%; --ci-state-blur: 13px; }
  .ci-root .ci-glass {
    background-image: linear-gradient(155deg, rgb(255 255 255 / 14%), transparent 50%);
    backdrop-filter: blur(var(--ci-state-blur)) saturate(135%);
    -webkit-backdrop-filter: blur(var(--ci-state-blur)) saturate(135%);
  }
  .ci-root:focus-within { --ci-solid: 62%; }
  .ci-root.ci-menu-open { --ci-solid: 82%; --ci-state-blur: 18px; }
  .ci-root.ci-modal-open { --ci-solid: 94%; }
}
.ci-glass {
  background-color: var(--ci-base);
  background-color: color-mix(in srgb, var(--ci-base), var(--ci-surface) var(--ci-solid));
  border: 1px solid var(--input-border, rgba(255, 255, 255, 0.1));
  backdrop-filter: blur(var(--ci-state-blur));
  -webkit-backdrop-filter: blur(var(--ci-state-blur));
  box-shadow:
    var(--input-shadow, 0 8px 32px rgba(0, 0, 0, 0.3)),
    inset 0 2px 4px rgba(255, 255, 255, 0.05),
    inset 0 -1px 2px rgba(0, 0, 0, 0.2);
}
.ci-glow-wrap {
  padding: var(--input-glow-width, 1.5px);
  -webkit-mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  mask-composite: exclude;
}
.ci-glow-spin {
  opacity: var(--input-glow-opacity, 1);
  background: conic-gradient(
    from 0deg,
    transparent 0%,
    var(--input-glow, #fff) 20%,
    transparent 40%,
    transparent 50%,
    var(--input-glow-2, #fff) 70%,
    transparent 90%,
    transparent 100%
  );
  animation: ci-spin var(--input-glow-speed, 4s) linear infinite;
}
@keyframes ci-spin {
  to {
    transform: rotate(360deg);
  }
}
.ci-textarea {
  color: var(--input-text, #fff);
  font-size: var(--input-font-size, 15px);
  max-height: var(--input-max-height, 150px);
  scrollbar-width: none;
}
.ci-textarea::-webkit-scrollbar {
  display: none;
}
.ci-textarea::placeholder {
  color: var(--input-placeholder, rgba(255, 255, 255, 0.4));
}
.ci-send-active {
  background: var(--input-send-bg, #38bdf8);
  color: var(--input-send-text, #fff);
  box-shadow: 0 0 15px var(--input-send-glow, #38bdf8);
}
.ci-send-active:hover {
  background: var(--input-send-bg-hover, #7dd3fc);
}
.icon-fade-enter-active,
.icon-fade-leave-active {
  transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.icon-fade-enter-from {
  opacity: 0;
  transform: scale(0.5) rotate(-90deg);
}
.icon-fade-leave-to {
  opacity: 0;
  transform: scale(0.5) rotate(90deg);
}
.picker-enter-active,
.picker-leave-active {
  transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.picker-enter-from,
.picker-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.95);
}
.custom-scrollbar::-webkit-scrollbar {
  height: 4px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.15);
  border-radius: 4px;
}
.quick-input .ci-root > .flex > button {
  width: 28px;
  height: 28px;
  margin: 0;
  background: transparent;
  color: var(--color-accent);
  box-shadow: none;
}
.quick-input .ci-root > .flex > button svg { width: 16px; height: 16px; }
.quick-input .ci-glass {
  border-radius: 14px;
  border: 1px solid var(--menu-border);
  background: var(--color-surface-container-high);
}
.quick-input .ci-glow-wrap { display: none; }
.quick-input .ci-root textarea.ci-textarea {
  display: block;
  font-size: 12px;
  max-height: 84px;
  color: var(--color-on-surface);
}
.quick-input .ci-textarea::placeholder { color: var(--color-on-surface-variant); }
</style>
