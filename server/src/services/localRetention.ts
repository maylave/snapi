import { readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { databasePath } from "../db/db.js";

const filename = path.join(path.dirname(databasePath), "local-retention.json");
const defaults = { enabled: true, messages: true, images: true, files: true };
type LocalRetention = typeof defaults;
let settings = defaults;

function validate(value: unknown): LocalRetention {
  const input = value as Partial<LocalRetention> | null;
  if (!input || typeof input.enabled !== "boolean" || typeof input.messages !== "boolean" ||
      typeof input.images !== "boolean" || typeof input.files !== "boolean") {
    throw new Error("Проверьте параметры локального хранения.");
  }
  return { enabled: input.enabled, messages: input.messages, images: input.images,
    files: input.files };
}

try { settings = validate(JSON.parse(readFileSync(filename, "utf8"))); } catch {}

export function getLocalRetention() { return settings; }

export function setLocalRetention(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Проверьте параметры локального хранения.");
  }
  const next = validate({ ...settings, ...value });
  writeFileSync(filename + ".tmp", JSON.stringify(next));
  renameSync(filename + ".tmp", filename);
  settings = next;
  return settings;
}

export function keepAttachment(image: boolean) {
  return settings.enabled && (image ? settings.images : settings.files);
}

export function retainedContent(raw: any) {
  const value = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!settings.enabled) return { content: null, complete: false };
  if (!Array.isArray(value?.blocks)) {
    return { content: settings.messages ? value : null, complete: settings.messages };
  }
  const blocks = value.blocks.filter((block: any) => {
    if (block?.type === "image" || block?.type === "sticker") return settings.images;
    if (["file", "audio", "video"].includes(block?.type)) return keepAttachment(false);
    return settings.messages;
  });
  const complete = blocks.length === value.blocks.length;
  return { content: complete ? value : blocks.length ? { blocks, createdAt: value.createdAt } : null, complete };
}
