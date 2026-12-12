// src/config/chatInput.ts
import type { MenuActionItem } from "@/types/menu";
import {
  Image,
  FileText,
  Video,
  Camera,
  Mic,
  Link,
  Code,
  Palette,
  ListTodo,
} from "lucide-vue-next";
import type { AudioContent, FileContent, ImageContent, VideoContent } from "@/types/message";
import type { Component } from "vue";
import { pluginRegistry } from "@/services/plugins/ComponentRegistry";

// --- Единый тип для любых вложений (нативные + любые типы из плагинов) ---
export type NativeAttachmentKind =
  | "file"
  | "code"
  | "color"
  | "todo"
  | "link"
  | "voice"
  | "camera";

// Конструкция (string & {}) сохраняет автокомплит для базовых типов,
// но позволяет плагинам передавать любые свои ID (например, 'medical-card', 'design-system')
export type AttachmentKind = NativeAttachmentKind | (string & {});

export interface TodoItem {
  text: string;
  done: boolean;
}

export interface ChatAttachment {
  id: string;
  kind: AttachmentKind;
  title: string;
  subtitle?: string;
  // Специфичные поля для базовых типов:
  file?: File;
  size?: number;
  mimeType?: string;
  previewUrl?: string;
  savedMedia?: AudioContent | FileContent | ImageContent | VideoContent;
  code?: { language: string; content: string };
  color?: string; // Например, "#8b5cf6"
  listStyle?: "task" | "bullet" | "number";
  todoList?: TodoItem[];
  url?: string;
  // 🌟 Универсальное хранилище данных для кастомных типов из плагинов
  meta?: Record<string, any>;
}

// --- Колбэки для меню ---
export interface AttachmentHandlers {
  onPickPhoto: () => void;
  onPickVideo: () => void;
  onPickFile: () => void;
  onAddCode: () => void;
  onAddColor: () => void;
  onAddTodo: () => void;
  onAddLink: () => void;
  onCamera?: () => void;
  onVoice?: () => void;
  // 🌟 Универсальный колбэк для открытия любой панели плагина по её ID
  onOpenPluginPanel?: (
    panelId: string,
    defaultProps?: Record<string, any>,
  ) => void;
}

export interface PickerActionItem {
  id: string;
  label: string;
  icon: Component;
  action: () => void;
  isPlugin?: boolean;
}

/** Компактное меню (обычный список) + динамические элементы плагинов */
export const getCompactAttachmentItems = (
  handlers: AttachmentHandlers,
): MenuActionItem[] => {
  const nativeItems: MenuActionItem[] = [
    {
      id: "image",
      label: "Фото или видео",
      icon: Image as unknown as string,
      action: handlers.onPickPhoto,
      variant: "compact" as const,
    },
    {
      id: "file",
      label: "Файл",
      icon: FileText as unknown as string,
      action: handlers.onPickFile,
      variant: "compact" as const,
    },
    {
      id: "code",
      label: "Сниппет кода",
      icon: Code as unknown as string,
      action: handlers.onAddCode,
      variant: "compact" as const,
    },
    {
      id: "color",
      label: "Палитра / Цвет",
      icon: Palette as unknown as string,
      action: handlers.onAddColor,
      variant: "compact" as const,
    },
    {
      id: "todo",
      label: "Чек-лист",
      icon: ListTodo as unknown as string,
      action: handlers.onAddTodo,
      variant: "compact" as const,
    },
  ];

  // Подтягиваем действия, зарегистрированные плагинами через inputAPI.registerInputFeature
  const pluginItems: MenuActionItem[] = pluginRegistry
    .getAll("input-actions")
    .map((entry) => ({
      id: entry.id,
      label: entry.options?.label || entry.id,
      icon: entry.component as unknown as string,
      action: () => {
        if (handlers.onOpenPluginPanel) {
          handlers.onOpenPluginPanel(entry.id, entry.options?.defaultProps);
        } else {
          entry.options?.action?.();
        }
      },
      variant: "compact" as const,
    }));

  return [...nativeItems, ...pluginItems];
};

/** Полное квадратное меню (сетка иконок) + динамические элементы плагинов */
export const getFullAttachmentItems = (
  handlers: AttachmentHandlers,
): PickerActionItem[] => {
  const nativeItems: PickerActionItem[] = [
    { id: "photo", label: "Фото", icon: Image, action: handlers.onPickPhoto },
    { id: "video", label: "Видео", icon: Video, action: handlers.onPickVideo },
    { id: "file", label: "Файл", icon: FileText, action: handlers.onPickFile },
    { id: "code", label: "Код", icon: Code, action: handlers.onAddCode },
    { id: "color", label: "Цвет", icon: Palette, action: handlers.onAddColor },
    { id: "todo", label: "Список", icon: ListTodo, action: handlers.onAddTodo },
    { id: "link", label: "Ссылка", icon: Link, action: handlers.onAddLink },
    {
      id: "camera",
      label: "Камера",
      icon: Camera,
      action: handlers.onCamera ?? handlers.onPickPhoto,
    },
    {
      id: "voice",
      label: "Голосовое",
      icon: Mic,
      action: handlers.onVoice ?? (() => {}),
    },
  ];

  // Автоматически добавляем все кнопки из зарегистрированных плагинов в сетку AttachmentPicker
  const pluginItems: PickerActionItem[] = pluginRegistry
    .getAll("input-actions")
    .map((entry) => ({
      id: entry.id,
      label: entry.options?.label || entry.id,
      icon: entry.component,
      isPlugin: true,
      action: () => {
        if (handlers.onOpenPluginPanel) {
          handlers.onOpenPluginPanel(entry.id, entry.options?.defaultProps);
        } else {
          entry.options?.action?.();
        }
      },
    }));

  return [...nativeItems, ...pluginItems];
};

export const DEFAULT_USE_BIG_PICKER = true;
