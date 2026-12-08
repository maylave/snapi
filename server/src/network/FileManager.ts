// FileManager.ts
import { notificationService } from "../services/NotificationService.js";
import { appServer } from "../api/AppServer.js";
import { logDiagnostic } from "../services/diagnostics.js";
import * as fs from "fs";
import * as path from "path";
import { keepAttachment } from "../services/localRetention.js";
import { FILES_DIR, LEGACY_UPLOADS_DIR, rememberLiveFile } from "../api/fileRoutes.js";
import { recordPeerTraffic } from "./NetworkManager.js";
import { WebSocket } from "ws";
import { getDeviceTransferConfig } from "../api/deviceHandlers.js";

export interface FileMeta {
  filePath: string;
  fileName: string;
  fileSize?: number;
  fileId?: string;
  chatId?: string;
  deviceId?: string;
  mime?: string;
  quiet?: boolean;
}

const incomingFiles = new WeakMap<WebSocket, FileMeta>();
const watchedSockets = new WeakSet<WebSocket>();

function reportReception(meta: FileMeta, status: "started" | "completed" | "error") {
  if (meta.fileId) {
    appServer.notifyFileTransfer(meta.fileId, meta.fileName, status === "completed" ? 100 : 0, "download", status, {
      ...(meta.chatId ? { chatId: meta.chatId } : {}),
      ...(meta.deviceId ? { deviceId: meta.deviceId } : {}),
    });
    if (meta.chatId && !meta.quiet) {
      void notificationService.send({
        id: "file:" + meta.fileId,
        title: status === "started" ? "Получаем файл" : status === "completed" ? "Файл получен" : "Не удалось получить файл",
        body: meta.fileName.slice(0, 150),
        type: "file",
        state: status === "started" ? "receiving" : status,
      }).catch(() => {});
    }
  }
}

export function isFileSizeAllowed(fileSizeBytes: number): {
  allowed: boolean;
  maxBytes: number;
} {
  const cfg = getDeviceTransferConfig();
  if (!cfg.fileLimitEnabled) {
    return { allowed: true, maxBytes: Infinity };
  }
  const maxBytes = cfg.maxFileSizeMb * 1024 * 1024;
  return {
    allowed: fileSizeBytes <= maxBytes,
    maxBytes,
  };
}

export class FileManager {
  static expectFile(ws: WebSocket, meta: FileMeta): boolean {
    if (typeof meta.fileName !== "string" || (meta.fileId ? typeof meta.fileId !== "string" || !/^[0-9a-f-]{36}$/i.test(meta.fileId) : typeof meta.filePath !== "string" || /[\\/:]/.test(meta.filePath) || [".","..",""].includes(meta.filePath))) return false;
    const size = Number(meta.fileSize ?? 0);
    const check = isFileSizeAllowed(size);

    if (!check.allowed) {
      logDiagnostic("attachment.rejected", String(size));
      console.warn(
        `[FileManager] Приём файла ${meta.fileName} (${size} Б) отклонён: лимит ${check.maxBytes} Б`,
      );
      return false;
    }

    const previous = incomingFiles.get(ws);
    if (previous) reportReception(previous, "error");
    incomingFiles.set(ws, meta);
    if (!watchedSockets.has(ws)) {
      watchedSockets.add(ws);
      ws.once("close", () => {
        const pending = incomingFiles.get(ws);
        incomingFiles.delete(ws);
        if (pending) reportReception(pending, "error");
      });
    }
    reportReception(meta, "started");
    console.log(`[FileManager] Ожидаем прием файла: ${meta.fileName}`);
    return true;
  }

  static receiveBinary(ws: WebSocket, data: Buffer, allowed: (meta: FileMeta) => boolean): FileMeta | null {
    const meta = incomingFiles.get(ws);
    if (!meta) {
      console.warn(
        "[FileManager] Получен бинарник, но метаданные не ожидались",
      );
      return null;
    }

    const check = isFileSizeAllowed(data.byteLength);
    incomingFiles.delete(ws);

    if (!allowed(meta)) {
      reportReception(meta, "error");
      return null;
    }
    if (!check.allowed) {
      reportReception(meta, "error");
      console.warn(
        `[FileManager] Бинарник ${meta.fileName} (${data.byteLength} Б) отклонён: лимит ${check.maxBytes} Б`,
      );
      return null;
    }

    const mime = typeof meta.mime === "string" && /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(meta.mime)
      ? meta.mime : "application/octet-stream";
    const image = mime.startsWith("image/") ||
      (mime === "application/octet-stream" && /\.(avif|gif|jpe?g|png|svg|webp)$/i.test(meta.fileName));
    if (!keepAttachment(image)) {
      const saved = !!meta.fileId && rememberLiveFile(meta.fileId, data, meta.fileName, mime);
      reportReception(meta, saved ? "completed" : "error");
      return saved ? meta : null;
    }
    if (meta.fileId) {
      try {
        fs.mkdirSync(FILES_DIR, {recursive:true});
        fs.writeFileSync(path.join(FILES_DIR, meta.fileId), data);
        fs.writeFileSync(path.join(FILES_DIR, meta.fileId + ".json"), JSON.stringify({name:meta.fileName,mime,size:data.byteLength}));
        logDiagnostic("attachment.saved", String(data.byteLength));
        reportReception(meta, "completed");
        return meta;
      } catch (error) {
        reportReception(meta, "error");
        throw error;
      }
    }
    const fullPath = path.resolve(LEGACY_UPLOADS_DIR, meta.filePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, data);

    console.log(`[FileManager] Файл ${meta.fileName} успешно сохранен!`);
    return meta;
  }

  static sendMessageFiles(ws:WebSocket, content:unknown, chatId?: string, quiet = false) {
    while (typeof content === "string") {
      try { content = JSON.parse(content); }
      catch { return; }
    }
    const blocks = Array.isArray(content) ? content :
      (content as { blocks?: unknown } | null)?.blocks ?? [content];
    if (!Array.isArray(blocks)) return;
    for (const fileId of new Set(blocks.map(block=>block?.fileId))) {
      if (!fileId || !/^[0-9a-f-]{36}$/i.test(fileId) || ws.readyState!==WebSocket.OPEN) continue;
      try {
        const file = path.join(FILES_DIR, fileId);
        const size = fs.statSync(file).size;
        if (!isFileSizeAllowed(size).allowed || size > 100 * 1024 * 1024) {
          logDiagnostic("attachment.skipped.limit", String(size));
          continue;
        }
        const {name,mime} = JSON.parse(fs.readFileSync(file + ".json","utf8"));
        const data = fs.readFileSync(file);
        recordPeerTraffic(ws);
        ws.send(JSON.stringify({type:"FILE_INCOMING",meta:{fileId,chatId,fileName:name,mime,fileSize:size,quiet}}));
        appServer.notifyFileTransfer(fileId, name, 0, "upload", "started");
        ws.send(data, (error?: Error) => {
          appServer.notifyFileTransfer(fileId, name, error ? 0 : 100, "upload", error ? "error" : "completed");
        });
        logDiagnostic("attachment.queued", String(size));
      } catch (error) { logDiagnostic("attachment.unavailable", (error as NodeJS.ErrnoException).code ?? "read failed"); console.warn("[P2P] Не удалось передать вложение:", error); }
    }
  }
}
