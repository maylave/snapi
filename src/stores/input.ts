// src/stores/input.ts
import { ref } from "vue";
import { defineStore } from "pinia";
import type { ChatAttachment } from "@/config/chatInput";

export const useInputStore = defineStore("input", () => {
  // --- СОСТОЯНИЕ ---
  const text = ref("");
  const attachments = ref<ChatAttachment[]>([]);

  // Управление панелями плагинов и нативными панелями
  const activePanel = ref<string | null>(null);
  const panelPayload = ref<Record<string, any>>({});

  // --- ДЕЙСТВИЯ С ТЕКСТОМ ---
  function setText(newText: string) {
    text.value = newText;
  }

  function insertText(textToInsert: string) {
    text.value = text.value ? `${text.value} ${textToInsert}` : textToInsert;
  }

  // --- ДЕЙСТВИЯ С ВЛОЖЕНИЯМИ ---
  function addAttachment(attachment: ChatAttachment) {
    const existingIndex = attachments.value.findIndex(
      (a) => a.id === attachment.id,
    );

    if (existingIndex !== -1) {
      // Если вложение с таким ID уже есть (например, редактируем) — обновляем его
      attachments.value[existingIndex] = attachment;
    } else if (attachments.value.length < 5) {
      // Иначе добавляем новое (с ограничением до 5 штук)
      attachments.value.push(attachment);
    }
  }

  function removeAttachment(attachmentId: string) {
    attachments.value = attachments.value.filter((a) => a.id !== attachmentId);
  }

  function clearAttachments() {
    attachments.value = [];
  }

  // --- ДЕЙСТВИЯ С ПАНЕЛЯМИ ---
  function openPanel(panelId: string, payload: Record<string, any> = {}) {
    activePanel.value = panelId;
    panelPayload.value = payload;
  }

  function closePanel() {
    activePanel.value = null;
    panelPayload.value = {};
  }

  return {
    // State
    text,
    attachments,
    activePanel,
    panelPayload,

    // Actions
    setText,
    insertText,
    addAttachment,
    removeAttachment,
    clearAttachments,
    openPanel,
    closePanel,
  };
});
