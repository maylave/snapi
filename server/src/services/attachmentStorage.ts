import fs from "node:fs";
import path from "node:path";
import { profileDataDir } from "../db/profileSession.js";

const journal = path.join(profileDataDir, "attachment-failures.json");
const preference = path.join(profileDataDir, "attachment-folder.json");
export type TransferFailure = {
  fileId?: string; fileName: string; deviceId?: string; chatId?: string;
  direction: "upload" | "download"; reason: string; at: number;
};

function read<T>(file: string, fallback: T): T {
  try { return JSON.parse(fs.readFileSync(file, "utf8")) as T; } catch { return fallback; }
}
function write(file: string, data: unknown) {
  fs.writeFileSync(file + ".tmp", JSON.stringify(data));
  fs.renameSync(file + ".tmp", file);
}

export function transferFailures() { return read<TransferFailure[]>(journal, []); }
export function recordTransferFailure(failure: Omit<TransferFailure, "at">) {
  try {
    const previous = transferFailures().filter(row => row.fileId !== failure.fileId || row.fileName !== failure.fileName ||
      row.deviceId !== failure.deviceId || row.chatId !== failure.chatId || row.direction !== failure.direction || row.reason !== failure.reason);
    write(journal, [{ ...failure, at: Date.now() }, ...previous].slice(0, 100));
  } catch (error) { console.warn("[Attachments] Could not update transfer history:", error); }
}

export function attachmentFolder() { return read(preference, { directory: "" }).directory; }
export function setAttachmentFolder(directory: unknown) {
  if (typeof directory !== "string" || directory.length > 1024) throw new Error("Укажите путь к папке.");
  const value = directory.trim();
  if (value && (!path.isAbsolute(value) || !fs.statSync(value, { throwIfNoEntry: false })?.isDirectory())) {
    throw new Error("Укажите полный путь к существующей папке.");
  }
  if (value) fs.accessSync(value, fs.constants.W_OK);
  write(preference, { directory: value });
  return value;
}

export function exportReceivedAttachment(name: string, data: Buffer) {
  const directory = attachmentFolder();
  if (!directory) return;
  const normalized = name.split(/[\\/]/).pop()?.replace(/[<>:"|?*\x00-\x1f]/g, "_").replace(/[. ]+$/, "").trim();
  const valid = normalized && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(normalized) ? normalized : "вложение";
  const originalExtension = path.extname(valid);
  const ext = Buffer.byteLength(originalExtension) <= 32 ? originalExtension : "";
  let stem = ext ? valid.slice(0, -ext.length) : valid;
  while (Buffer.byteLength(stem + ext) > 243) stem = Array.from(stem).slice(0, -1).join("");
  for (let index = 0; index < 1000; index++) {
    try {
      fs.writeFileSync(path.join(directory, stem + (index ? " (" + index + ")" : "") + ext), data, { flag: "wx" });
      return;
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
  }
  throw new Error("Закончились свободные имена файлов.");
}
