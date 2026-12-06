import { logDiagnostic } from "../services/diagnostics.js";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import type { ServerResponse } from "node:http";
import type { HttpRoute } from "./wsServer.js";

export const FILES_DIR = path.resolve("data/files");
const liveFiles = new Map<string, { data: Buffer; name: string; mime: string; size: number }>();
const liveFileBudget = 128 * 1024 * 1024;
let liveBytes = 0;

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

const sendJson = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

export const fileRoutes: HttpRoute = async (req, res, url) => {
  // Загрузка: POST /files?name=photo.png  (тело запроса — сам файл)
  if (req.method === "POST" && url.pathname === "/files") {
    await mkdir(FILES_DIR, { recursive: true });
    const id = randomUUID();
    const name = url.searchParams.get("name") ?? "file";
    const mime = req.headers["content-type"] ?? "application/octet-stream";

    await pipeline(req, createWriteStream(path.join(FILES_DIR, id)));
    const { size } = await stat(path.join(FILES_DIR, id));
    await writeFile(
      path.join(FILES_DIR, `${id}.json`),
      JSON.stringify({ name, mime, size }),
    );

    sendJson(res, 201, { id, name, mime, size });
    return true;
  }

  // Скачивание / превью: GET /files/<uuid>  (regex не пропускает ../)
  const match = url.pathname.match(/^\/files\/([0-9a-f-]{36})$/);
  if (req.method === "GET" && match) {
    const id = match[1];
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
      const inline = !url.searchParams.has("download") && INLINE_TYPES.test(meta.mime);
      res.writeHead(200, {
        "Content-Type": meta.mime,
        ...(live ? { "Cache-Control": "no-store" } : {}),
        "Content-Length": meta.size,
        "X-Content-Type-Options": "nosniff",
        // Всё, кроме медиа, только скачивается — загруженный HTML не исполнится
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(meta.name)}`,
      });
      if (live) res.end(live.data);
      else await pipeline(createReadStream(file), res);
    } catch {
      logDiagnostic("attachment.http.unavailable");
      if (!res.headersSent && !res.destroyed) sendJson(res, 404, { error: "Файл не найден" });
    }
    return true;
  }

  return false;
};
