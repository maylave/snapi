import { shallowRef } from "vue";
import type { AnyMessageContent } from "@/types/message";

export const attachmentTypes = [
  ["image", "Фото"], ["video", "Видео"], ["file", "Файлы"], ["audio", "Аудио"],
  ["link", "Ссылки"], ["code", "Код"], ["table", "Таблицы"], ["checklist", "Списки"],
  ["poll", "Опросы"], ["canvas", "Холсты"], ["sticker", "Стикеры"],
] as const;

export type AttachmentKind = (typeof attachmentTypes)[number][0];
export const requestedAttachmentFilter = shallowRef<{ kind: AttachmentKind | "all" }>();
export type AttachmentPreview = {
  key: string;
  chatId: string;
  messageId: string;
  kind: AttachmentKind;
  label: string;
  block: AnyMessageContent;
  url?: string;
};
