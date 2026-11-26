// src/services/plugins/api/input.ts
import { markRaw, type Component } from "vue";
import { useInputStore } from "@/stores/input";
import { pluginRegistry } from "@/services/plugins/ComponentRegistry";
import type { ChatAttachment } from "@/config/chatInput";

export interface InputFeatureDefinition {
  /** Уникальный ID типа/панели (например: 'calculator', 'medical-card') */
  id: string;
  /** Название кнопки в меню «Плюс» */
  label: string;
  /** Иконка для меню и для чипса вложения */
  icon: Component;
  /** Vue-компонент панели над инпутом */
  panelComponent: Component;
  /** Стартовые пропсы по умолчанию */
  defaultProps?: Record<string, any>;
  /** Функция трансформации данных панели в объект ChatAttachment */
  formatAttachment?: (payload: any) => Omit<ChatAttachment, "id">;
}

export const inputAPI = {
  getText: (): string => useInputStore().text,
  setText: (text: string) => useInputStore().setText(text),
  insertText: (text: string) => useInputStore().insertText(text),

  addAttachment: (attachment: ChatAttachment) => {
    useInputStore().addAttachment(attachment);
  },
  removeAttachment: (attachmentId: string) => {
    useInputStore().removeAttachment(attachmentId);
  },
  clearAttachments: () => {
    useInputStore().clearAttachments();
  },

  openPanel: (panelId: string, payload?: any) => {
    useInputStore().openPanel(panelId, payload);
  },
  closePanel: () => {
    useInputStore().closePanel();
  },
  getActivePanel: (): string | null => useInputStore().activePanel,

  /**
   * Регистрация новой фичи/плагина для строки ввода
   */
  registerInputFeature: (feature: InputFeatureDefinition) => {
    // 1. Регистрируем панель для динамического рендера
    pluginRegistry.register("input-panels", {
      id: feature.id,
      component: markRaw(feature.panelComponent),
      options: {
        label: feature.label,
        icon: markRaw(feature.icon),
        defaultProps: feature.defaultProps ?? {},
        formatAttachment: feature.formatAttachment,
      },
    });

    // 2. Регистрируем кнопку в меню «Плюс» (AttachmentPicker)
    pluginRegistry.register("input-actions", {
      id: feature.id,
      component: markRaw(feature.icon),
      options: {
        label: feature.label,
        action: () => {
          useInputStore().openPanel(feature.id, feature.defaultProps);
        },
      },
    });
  },

  unregisterInputFeature: (featureId: string) => {
    pluginRegistry.unregister("input-panels", featureId);
    pluginRegistry.unregister("input-actions", featureId);
  },
};
