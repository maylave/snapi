import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { lstat, readdir } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import type { WsServerManager } from "./wsServer.js";

const hashes = new Map<string, { stamp: string; value: Promise<string> }>();

async function digest(file: string) {
  const stat = await lstat(file);
  if (!stat.isFile()) throw new Error("Недоступный файл");
  const stamp = [stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join(":");
  const cached = hashes.get(file);
  if (cached?.stamp === stamp) return cached.value;
  if (hashes.size >= 128) hashes.delete(hashes.keys().next().value!);
  const value = hashFile(file);
  hashes.set(file, { stamp, value });
  try {
    return await value;
  } catch (error) {
    hashes.delete(file);
    throw error;
  }
}

async function hashFile(file: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

export async function findDownload(directory: string, name: string, source: string, size: number) {
  if (!name || /[\\/:*?"<>|\x00-\x1f]/.test(name) || name === "." || name === "..") return;
  const { name: stem, ext } = path.parse(name);
  const names = await readdir(directory);
  const matches = names.filter(item => item === name || (
    item.startsWith(stem + " (") && item.endsWith(")" + ext) &&
    /^\d+$/.test(item.slice(stem.length + 2, item.length - ext.length - 1))
  ));
  const candidates = [];
  for (const item of matches) {
    const file = path.join(directory, item);
    const info = await lstat(file).catch(() => undefined);
    if (info?.isFile() && info.size === size) candidates.push({ file, time: info.mtimeMs });
  }
  if (!candidates.length) return;
  const expected = await digest(source);
  for (const { file } of candidates.sort((a, b) => b.time - a.time)) {
    if (await digest(file) === expected) return file;
  }
}

function reveal(file: string) {
  const command = process.platform === "win32" ? path.join(process.env.SystemRoot || "C:\\Windows", "explorer.exe")
    : process.platform === "darwin" ? "open" : "xdg-open";
  const args = process.platform === "win32" ? ["/select,", file]
    : process.platform === "darwin" ? ["-R", file] : [path.dirname(file)];
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { stdio: "ignore" });
    child.once("error", reject);
    child.once("spawn", () => { child.unref(); resolve(); });
  });
}

export function registerDownloadLookup(server: WsServerManager) {
  const directory = path.join(homedir(), "Downloads");
  server.register("attachment:download", async (data, _ws, origin, address) => {
    if (!origin || !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address ?? "")) return false;
    const id = data?.fileId;
    if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return false;
    const { attachments, FILES_DIR } = await import("./fileRoutes.js");
    const { attachmentFolder } = await import("../services/attachmentStorage.js");
    const meta = await attachments.get(id).catch(() => undefined);
    if (!meta) return false;
    const source = path.join(FILES_DIR, id);
    const folders = new Set([directory, attachmentFolder()].filter(Boolean));
    let file;
    for (const folder of folders) {
      file = await findDownload(folder, meta.name, source, meta.size).catch(() => undefined);
      if (file) break;
    }
    if (!file) return false;
    if (data.reveal === true) await reveal(file);
    return true;
  });
}
