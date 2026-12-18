import { FILES_DIR, reserveUpload, StorageLimitError } from "../services/profileStorage.js";
export { FILES_DIR };
import { keepAttachment } from "../services/localRetention.js";
import { logDiagnostic } from "../services/diagnostics.js";
import { constants, copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync, createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import type { ServerResponse } from "node:http";
import type { HttpRoute } from "./wsServer.js";

import { activeProfileId, profileDataDir } from "../db/profileSession.js";

export const LEGACY_UPLOADS_DIR = activeProfileId === "legacy"
  ? path.resolve("uploads")
  : path.join(profileDataDir, "uploads");

const oldFiles = path.resolve("data/files");
const migrationMarker = path.join(profileDataDir, ".legacy-files-migrated");
if (activeProfileId === "legacy" && oldFiles !== FILES_DIR && existsSync(oldFiles) && !existsSync(migrationMarker)) {
  let complete = true;
  mkdirSync(FILES_DIR, { recursive: true });
  for (const name of readdirSync(oldFiles)) {
    if (!/^[a-f0-9-]{36}(?:\.json)?$/i.test(name)) continue;
    try {
      copyFileSync(path.join(oldFiles, name), path.join(FILES_DIR, name), constants.COPYFILE_EXCL);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
        complete = false;
        logDiagnostic("attachment.migration.failed", name);
      }
    }
  }
  if (complete) writeFileSync(migrationMarker, "");
}
const liveFiles = new Map<string, { data: Buffer; name: string; mime: string; size: number }>();
const liveFileBudget = 128 * 1024 * 1024;
let liveBytes = 0;

export function hasLiveFile(id: string, size: number) {
  const item = liveFiles.get(id);
  if (!item || item.size !== size) return false;
  const image = item.mime.startsWith("image/") ||
    (item.mime === "application/octet-stream" && /\.(avif|gif|jpe?g|png|svg|webp)$/i.test(item.name));
  return !keepAttachment(image);
}

export function rememberLiveFile(id: string, data: Buffer, name: string, mime: string) {
  if (data.byteLength > liveFileBudget) return false;
  liveBytes -= liveFiles.get(id)?.size ?? 0;
  liveFiles.delete(id);
  for (const [oldId, old] of liveFiles) {
    if (liveBytes + data.byteLength <= liveFileBudget && liveFiles.size < 256) break;
    liveFiles.delete(oldId);
    liveBytes -= old.size;
  }
  liveFiles.set(id, { data, name, mime, size: data.byteLength });
  liveBytes += data.byteLength;
  return true;
}

const INLINE_TYPES = /^(image|video|audio)\//;

const mediaTypes: Readonly<Record<string, string>> = {
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", mkv: "video/x-matroska",
  avi: "video/x-msvideo", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav",
  ogg: "audio/ogg", m4a: "audio/mp4", flac: "audio/flac", jpeg: "image/jpeg",
  jpg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", avif: "image/avif",
};

function readRange(value: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || !size || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end ? { start, end } : null;
}

const sendJson = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

function resolveMime(name: string, mime: string) {
  const extension = path.extname(name).slice(1).toLowerCase();
  if (mime !== "application/octet-stream" || !Object.hasOwn(mediaTypes, extension)) return mime;
  return mediaTypes[extension] ?? mime;
}

async function saveUpload(input: import("node:stream").Readable, name: string, mime: string, length?: number) {
  await mkdir(FILES_DIR, { recursive: true });
  const id = randomUUID();
  const file = path.join(FILES_DIR, id);
  const temporary = file + ".part";
  let size = 0;
  let reservation: ReturnType<typeof reserveUpload> | undefined;
  try {
    reservation = reserveUpload(length);
    const maxBytes = reservation.maxBytes;
    await pipeline(input, async function* (source) {
      for await (const chunk of source) {
        size += chunk.length;
        if (size > maxBytes) throw new StorageLimitError();
        yield chunk;
      }
    }, createWriteStream(temporary, { flush: true }));
    await writeFile(file + ".json", JSON.stringify({ name, mime, size }), { flush: true });
    await rename(temporary, file);
    return { id, name, mime: resolveMime(name, mime), size };
  } catch (error) {
    await Promise.allSettled([rm(temporary, { force: true }), rm(file + ".json", { force: true })]);
    throw error;
  } finally {
    reservation?.release();
  }
}

export const attachments = {
  save: saveUpload,
  async get(id: string) {
    if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Invalid file ID");
    const file = path.join(FILES_DIR, id);
    const meta = JSON.parse(await readFile(file + ".json", "utf8"));
    const info = await stat(file);
    if (!info.isFile() || info.size !== meta.size) throw new Error("Attachment incomplete");
    return { id, name: String(meta.name), mime: resolveMime(meta.name, meta.mime), size: info.size };
  },
  async discard(id: string) {
    if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Invalid file ID");
    const file = path.join(FILES_DIR, id);
    await Promise.all([rm(file, { force: true }), rm(file + ".json", { force: true })]);
  },
};

export const fileRoutes: HttpRoute = async (req, res, url) => {
  // Загрузка: POST /files?name=photo.png  (тело запроса — сам файл)
  if (req.method === "POST" && url.pathname === "/files") {
    try {
      const length = req.headers["content-length"];
      const file = await saveUpload(req, url.searchParams.get("name") ?? "file",
        req.headers["content-type"] ?? "application/octet-stream", length === undefined ? undefined : Number(length));
      sendJson(res, 201, file);
    } catch (error) {
      if (!(error instanceof StorageLimitError)) throw error;
      if (!res.destroyed) sendJson(res, 507, { error: error.message });
    }
    return true;
  }

  // Скачивание / превью: GET /files/<uuid>  (regex не пропускает ../)
  const id = url.pathname.match(/^\/files\/([0-9a-f-]{36})$/)?.[1];
  if ((req.method === "GET" || req.method === "HEAD") && id) {
    try {
      const live = liveFiles.get(id);
      const meta = live ?? JSON.parse(
        await readFile(path.join(FILES_DIR, `${id}.json`), "utf8"),
      );
      const file = path.join(FILES_DIR, id);
      if (!live) {
        const info = await stat(file);
        if (!info.isFile() || info.size !== meta.size) throw new Error("Attachment incomplete");
      }
      const mime = resolveMime(meta.name, meta.mime);
      const inline = !url.searchParams.has("download") && INLINE_TYPES.test(mime);
      const range = inline && req.headers.range ? readRange(req.headers.range, meta.size) : undefined;
      if (range === null) {
        res.writeHead(416, { "Content-Range": "bytes */" + meta.size }).end();
        return true;
      }
      res.writeHead(range ? 206 : 200, {
        "Content-Type": mime,
        "Cache-Control": "no-store",
        "Content-Length": range ? range.end - range.start + 1 : meta.size,
        ...(inline ? { "Accept-Ranges": "bytes" } : {}),
        ...(range ? { "Content-Range": "bytes " + range.start + "-" + range.end + "/" + meta.size } : {}),
        "Access-Control-Expose-Headers": "Content-Disposition",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": (inline ? "inline" : "attachment") + "; filename*=UTF-8''" + encodeURIComponent(meta.name),
      });
      if (req.method === "HEAD") res.end();
      else if (live) res.end(range ? live.data.subarray(range.start, range.end + 1) : live.data);
      else await pipeline(createReadStream(file, range), res);
    } catch {
      logDiagnostic("attachment.http.unavailable");
      if (!res.headersSent && !res.destroyed) {
        res.setHeader("Cache-Control", "no-store");
        sendJson(res, 404, { error: "Файл не найден" });
      }
    }
    return true;
  }

  return false;
};
