// src/config/contextMenu/messageContext.ts
import type { MenuActionItem, MenuVariant } from "@/types/menu";

import type { Message } from "@/types/message";
import { saveMessageMarkdown } from "@/utils/messageMarkdown";
import { Download, MessageSquare, Copy, CheckSquare, Star, Tags, Forward, Edit3, Trash2 } from "lucide-vue-next";

export interface MessageMenuHandlers {
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  selected: boolean;
  favorite: boolean;
  onSelect: () => void;
  onFavorite: () => void;
  onMarks: () => void;
  onForward: (message: Message) => void;
  onDelete: (message: Message) => void;
  onCopyText?: (message: Message) => void;
}

export function getMessageMenuItems(
  message: Message,
  handlers: MessageMenuHandlers,
  variant?: MenuVariant,
): MenuActionItem[] {
  const isAllowedToManage = message.isOwn !== false || !message.sender;

  const baseItems: MenuActionItem[] = [
    {
      id: "reply",
      label: "Ответить",
      quickLabel: "Ответить",
      icon: MessageSquare,
      action: () => handlers.onReply(message),
    },
    {
      id: "copy",
      label: "Копировать текст",
      quickLabel: "Копировать",
      icon: Copy,
      action: () => {
        if (handlers.onCopyText) {
          handlers.onCopyText(message);
        } else {
          const text = message.content
            .map((b) => (b as any).text || (b as any).code || "")
            .filter(Boolean)
            .join("\n");
          navigator.clipboard.writeText(text);
        }
      },
    },
    ...(message.content.some(block => block.type !== "code") ? [{
      id: "save-markdown", label: "Сохранить как Markdown (.md)", icon: Download,
      action: () => saveMessageMarkdown(message).catch(() => window.alert("Не удалось сохранить сообщение.")),
    }] : []),
    {
      id: "forward",
      label: "Переслать",
      quickLabel: "Переслать",
      icon: Forward,
      action: () => handlers.onForward(message),
    },
    { id: "select", label: handlers.selected ? "Снять выделение" : "Выделить", icon: CheckSquare, action: handlers.onSelect },
    { id: "favorite", label: handlers.favorite ? "Убрать из избранного" : "В избранное", icon: Star, action: handlers.onFavorite },
    { id: "marks", label: "Цвет и теги", icon: Tags, action: handlers.onMarks },
    {
      id: "edit",
      label: "Изменить",
      icon: Edit3,
      disabled: !isAllowedToManage,
      action: () => handlers.onEdit(message),
    },
    {
      id: "delete",
      label: "Удалить",
      danger: true,
      icon: Trash2,
      disabled: !isAllowedToManage,
      action: () => handlers.onDelete(message),
    },
  ];

  const managementItems: MenuActionItem[] = [];

  if (variant === "compact") {
    return baseItems;
  }

  return [...baseItems, ...managementItems];
}
