import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { db } from "../db/db.js";
import { profileDataDir } from "../db/profileSession.js";

export const FILES_DIR = path.join(profileDataDir, "data", "files");
const preferences = path.join(profileDataDir, "storage-limit.json");
export const attachmentCategories = ["images", "videos", "audio", "files"] as const;
type AttachmentCategory = typeof attachmentCategories[number];
export type StorageCategory = AttachmentCategory | "messages";

const attachmentId = /^[a-f0-9-]{36}$/i;
let limitBytes: number | null = null;
let reserved = 0;
try {
  const saved = JSON.parse(fs.readFileSync(preferences, "utf8"));
  if (Number.isSafeInteger(saved.limitBytes) && saved.limitBytes > 0) limitBytes = saved.limitBytes;
} catch {}

export function setStorageLimit(limit: unknown) {
  if (limit !== null && (typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 1024 * 1024)) {
    throw new Error("Укажите лимит от 1 МиБ или отключите его.");
  }
  fs.writeFileSync(preferences + ".tmp", JSON.stringify({ limitBytes: limit }));
  fs.renameSync(preferences + ".tmp", preferences);
  limitBytes = limit;
}

function categoryFor(mime: unknown, name: unknown): AttachmentCategory {
  const type = typeof mime === "string" ? mime.toLowerCase() : "";
  const file = typeof name === "string" ? name : "";
  if (type.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|avif|heic)$/i.test(file)) return "images";
  if (type.startsWith("video/") || /\.(mp4|mov|mkv|avi)$/i.test(file)) return "videos";
  if (type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|flac)$/i.test(file)) return "audio";
  return "files";
}

function attachments() {
  let names: string[];
  try { names = fs.readdirSync(FILES_DIR); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  return names.filter(name => attachmentId.test(name)).flatMap(id => {
    const file = path.join(FILES_DIR, id);
    try {
      const stat = fs.lstatSync(file);
      if (!stat.isFile()) return [];
      let category: AttachmentCategory = "files";
      let label = id;
      try {
        const metadata = JSON.parse(fs.readFileSync(file + ".json", "utf8"));
        category = categoryFor(metadata.mime, metadata.name);
        if (typeof metadata.name === "string" && metadata.name) label = metadata.name;
      } catch {}
      return [{ id, file, category, label, bytes: stat.size, at: stat.mtimeMs }];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  });
}

export function storageSnapshot() {
  const categories: Record<StorageCategory, { count: number; bytes: number }> = {
    images: { count: 0, bytes: 0 }, videos: { count: 0, bytes: 0 },
    audio: { count: 0, bytes: 0 }, files: { count: 0, bytes: 0 },
    messages: db.get<{count: number; bytes: number}>(sql`SELECT count(*) AS count,
      coalesce(sum(length(cast(content AS blob))), 0) AS bytes FROM messages`)!,
  };
  for (const file of attachments()) {
    categories[file.category].count++;
    categories[file.category].bytes += file.bytes;
  }
  return { categories, limitBytes, totalBytes: Object.values(categories).reduce((sum, item) => sum + item.bytes, 0) };
}

export class StorageLimitError extends Error {
  constructor() { super("Лимит хранилища Snapi исчерпан. Освободите место или увеличьте лимит."); }
}

export function assertStorageCapacity(bytes: number) {
  if (limitBytes !== null && bytes > 0 && storageSnapshot().totalBytes + reserved + bytes > limitBytes) {
    throw new StorageLimitError();
  }
}

export function reserveUpload(length?: number) {
  const amount = length ?? (limitBytes === null ? 0 : Math.max(0, limitBytes - storageSnapshot().totalBytes - reserved));
  assertStorageCapacity(amount);
  reserved += amount;
  const maxBytes = length ?? (limitBytes === null ? Infinity : amount);
  return { maxBytes, release: () => { reserved -= amount; } };
}

function isStorageCategory(value: unknown): value is StorageCategory {
  return value === "messages" || attachmentCategories.some(category => category === value);
}

function messagePreview(content: string): string {
  try {
    let value = JSON.parse(content);
    if (typeof value === "string") value = JSON.parse(value);
    const blocks: unknown[] = Array.isArray(value) ? value : Array.isArray(value?.blocks) ? value.blocks : [value];
    for (const block of blocks) {
      if (!block || typeof block !== "object") continue;
      for (const key of ["text", "title", "name", "fileName"] as const) {
        const text = (block as Record<string, unknown>)[key];
        if (typeof text === "string" && text.trim()) return text.trim().slice(0, 160);
      }
    }
  } catch {}
  return "Сообщение";
}

const PAGE_SIZE = 30;

export function listStorage(category: unknown, offset: unknown) {
  if (!isStorageCategory(category) || typeof offset !== "number" || !Number.isSafeInteger(offset) || offset < 0) {
    throw new Error("Не удалось открыть список хранилища.");
  }
  if (category === "messages") {
    const rows = db.all<{id: string; bytes: number; content: string; chat: string; at: number | null}>(sql`
      SELECT m.device_id || '-' || m.mid AS id, length(cast(m.content AS blob)) AS bytes,
        m.content, coalesce(n.name, 'Чат') AS chat,
        CASE WHEN json_valid(m.content) THEN json_extract(m.content, '$.createdAt') ELSE NULL END AS at
      FROM messages m LEFT JOIN nodes n ON n.id = m.node_id
      ORDER BY m.rowid DESC LIMIT ${PAGE_SIZE + 1} OFFSET ${offset}
    `);
    return { items: rows.slice(0, PAGE_SIZE).map(({ content, ...item }) => ({
      ...item, bytes: item.bytes ?? 0, label: messagePreview(content),
      at: typeof item.at === "number" ? item.at : undefined,
    })), hasMore: rows.length > PAGE_SIZE };
  }

  const rows = attachments().filter(item => item.category === category)
    .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
    .slice(offset, offset + PAGE_SIZE + 1);
  return {
    items: rows.slice(0, PAGE_SIZE).map(({ id, label, bytes, at }) => ({ id, label, bytes, at })),
    hasMore: rows.length > PAGE_SIZE,
  };
}

export function deleteStorageItems(category: unknown, ids: unknown) {
  if (!isStorageCategory(category) || !Array.isArray(ids) || !ids.length || ids.length > 100 ||
      ids.some(id => typeof id !== "string" || id.length > 200)) {
    throw new Error("Выберите от 1 до 100 элементов.");
  }
  const selected = new Set<string>(ids);
  if (category === "messages") {
    const deletedMessages = db.transaction(tx => {
      const deleted: {messageId: string; chatId: string}[] = [];
      for (const messageId of selected) {
        const separator = messageId.lastIndexOf("-");
        const device = messageId.slice(0, separator);
        const mid = Number(messageId.slice(separator + 1));
        if (separator <= 0 || !Number.isSafeInteger(mid) || mid < 1 || messageId !== device + "-" + mid) continue;
        const row = tx.get<{chatId: string}>(sql`
          DELETE FROM messages WHERE device_id = ${device} AND mid = ${mid} RETURNING node_id AS chatId
        `);
        if (!row) continue;
        tx.run(sql`INSERT INTO message_id_floor (device_id, mid) VALUES (${device}, ${mid})
          ON CONFLICT(device_id) DO UPDATE SET mid = max(mid, excluded.mid)`);
        deleted.push({ messageId, chatId: row.chatId });
      }
      return deleted;
    });
    try { db.run(sql`VACUUM`); } catch { /* SQLite can reuse the freed pages. */ }
    return { deletedMessages, deleted: deletedMessages.length, failed: 0 };
  }

  let deleted = 0;
  let failed = 0;
  for (const item of attachments()) {
    if (item.category !== category || !selected.has(item.id)) continue;
    try {
      fs.rmSync(item.file, { force: true });
      deleted++;
      fs.rmSync(item.file + ".json", { force: true });
    } catch { failed++; }
  }
  return { deletedMessages: [], deleted, failed };
}

export function clearStorage(category: unknown) {
  if (category === "messages") {
    db.transaction(tx => {
      // Preserve IDs so new messages cannot collide with copies already held by peers.
      tx.run(sql`INSERT INTO message_id_floor (device_id, mid)
        SELECT device_id, max(mid) FROM messages GROUP BY device_id
        ON CONFLICT(device_id) DO UPDATE SET mid = max(mid, excluded.mid)`);
      tx.run(sql`DELETE FROM messages`);
    });
    try { db.run(sql`VACUUM`); } catch { /* SQLite can reuse the freed pages. */ }
  } else {
    if (!attachmentCategories.some(value => value === category)) throw new Error("Неизвестный раздел хранилища.");
    for (const item of attachments()) {
      if (item.category !== category) continue;
      fs.rmSync(item.file, { force: true });
      fs.rmSync(item.file + ".json", { force: true });
    }
  }
  return storageSnapshot();
}
