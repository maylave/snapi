import { api } from "@/api/client";
import type { AppNotification } from "@/api/protocol";
import type { Pack } from "./packs";

const lastSent = new Map<string, number>();
const variants = new Set(["info", "success", "warning", "error"]);

export const packNotificationType = (packId: string, channel: string) => "plugin:" + packId + "/" + channel;

export async function sendPackNotification(pack: Pack, channel: unknown, value: unknown) {
  if (!pack.notifications?.some(item => item.id === channel)) {
    throw new Error("Пакет не объявил этот тип уведомлений.");
  }

  const payload = value as Partial<AppNotification> | null;
  if (typeof payload?.title !== "string" || !payload.title.trim() || typeof payload.body !== "string") {
    throw new Error("Уведомлению нужны заголовок и текст.");
  }

  const now = Date.now();
  if (now - (lastSent.get(pack.id) ?? -Infinity) < 2000) return false;
  lastSent.set(pack.id, now);

  const { success } = await api.request("notification:send", {
    type: packNotificationType(pack.id, String(channel)),
    title: pack.name.slice(0, 40) + " · " + payload.title.trim().slice(0, 57),
    body: payload.body.slice(0, 300),
    variant: payload.variant && variants.has(payload.variant) ? payload.variant : "info",
  });
  return success;
}
