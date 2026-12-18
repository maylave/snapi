import { assertStorageCapacity, StorageLimitError } from "../services/profileStorage.js";
// FileManager.ts
import { notificationService } from "../services/NotificationService.js";
import { appServer } from "../api/AppServer.js";
import { logDiagnostic } from "../services/diagnostics.js";
import * as fs from "fs";
import * as path from "path";
import { exportReceivedAttachment, recordTransferFailure } from "../services/attachmentStorage.js";
import { keepAttachment } from "../services/localRetention.js";
import { FILES_DIR, LEGACY_UPLOADS_DIR, hasLiveFile, rememberLiveFile } from "../api/fileRoutes.js";
import { activeDeviceSockets, recordPeerTraffic } from "./NetworkManager.js";
import { WebSocket } from "ws";
import { getDeviceTransferConfig, isChatAllowedForSync } from "../api/deviceHandlers.js";

export interface FileMeta {
  filePath: string;
  fileName: string;
  fileSize?: number;
  fileId?: string;
  chatId?: string;
  deviceId?: string;
  mime?: string;
  quiet?: boolean;
  negotiated?: boolean;
}

const incomingFiles = new WeakMap<WebSocket, FileMeta>();
const watchedSockets = new WeakSet<WebSocket>();
export const attachmentNegotiation = new WeakSet<WebSocket>();
type Outbound = { id: string; name: string; mime: string; size: number; chatId?: string; quiet: boolean; deviceId?: string };
type Outbox = { queue: Map<string, Outbound>; sent: Set<string>; current?: Outbound; timer?: ReturnType<typeof setTimeout>; sending: boolean };
const outboxes = new WeakMap<WebSocket, Outbox>();
const legacySent = new WeakMap<WebSocket, Set<string>>();
const keyOf = (item: Outbound) => (item.chatId ?? "") + "/" + item.id;

function reportUpload(item: Outbound, status: "started" | "completed" | "error", reason?: string) {
  appServer.notifyFileTransfer(item.id, item.name, status === "completed" ? 100 : 0, "upload", status, {
    ...(item.chatId ? { chatId: item.chatId } : {}), ...(item.deviceId ? { deviceId: item.deviceId } : {}),
  });
  if (reason) recordTransferFailure({ fileId: item.id, fileName: item.name, direction: "upload", reason,
    ...(item.chatId ? { chatId: item.chatId } : {}), ...(item.deviceId ? { deviceId: item.deviceId } : {}) });
}

function startOffer(ws: WebSocket, box: Outbox) {
  if (box.current || !box.queue.size || ws.readyState !== WebSocket.OPEN) return;
  const item = box.queue.values().next().value as Outbound;
  box.queue.delete(keyOf(item));
  box.current = item;
  box.sending = false;
  ws.send(JSON.stringify({ type: "FILE_OFFER", meta: { fileId: item.id, fileName: item.name, mime: item.mime,
    fileSize: item.size, chatId: item.chatId, quiet: item.quiet } }));
  box.timer = setTimeout(() => finishOffer(ws, box, "Устройство не ответило на предложение файла."), 15000);
}

function finishOffer(ws: WebSocket, box: Outbox, reason?: string, cached = false) {
  const item = box.current;
  if (!item) return;
  clearTimeout(box.timer);
  delete box.current;
  if (!reason) box.sent.add(keyOf(item));
  if (!cached) reportUpload(item, reason ? "error" : "completed", reason);
  startOffer(ws, box);
}

function reportReception(meta: FileMeta, status: "started" | "completed" | "error", reason = "Передача прервана или файл не удалось записать.") {
  if (status === "error") recordTransferFailure({ fileName: meta.fileName, direction: "download", reason,
    ...(meta.fileId ? { fileId: meta.fileId } : {}), ...(meta.deviceId ? { deviceId: meta.deviceId } : {}),
    ...(meta.chatId ? { chatId: meta.chatId } : {}) });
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
  static hasFile(fileId: string, size: number) {
    if (!/^[0-9a-f-]{36}$/i.test(fileId)) return false;
    if (hasLiveFile(fileId, size)) return true;
    const file = path.join(FILES_DIR, fileId);
    try {
      return fs.statSync(file).size === size &&
        JSON.parse(fs.readFileSync(file + ".json", "utf8")).size === size;
    } catch { return false; }
  }

  static handleDecision(ws: WebSocket, packet: {fileId?: string; chatId?: string; type: string; decision?: string}, canSend: (chatId?: string) => boolean) {
    const box = outboxes.get(ws);
    const item = box?.current;
    if (!box || !item || item.id !== packet.fileId || item.chatId !== packet.chatId) return;
    if (packet.type === "FILE_RECEIPT") {
      if (box.sending) finishOffer(ws, box, packet.decision === "saved" ? undefined : "Получатель не смог сохранить файл.");
      return;
    }
    if (box.sending) return;
    if (packet.decision === "cached") { finishOffer(ws, box, undefined, true); return; }
    if (packet.decision !== "want" || !canSend(item.chatId)) {
      finishOffer(ws, box, packet.decision === "size" ? "Файл превышает лимит получателя." : "Получатель ограничил доступ к файлу.");
      return;
    }
    box.sending = true;
    clearTimeout(box.timer);
    box.timer = setTimeout(() => {
      finishOffer(ws, box, "Получатель не подтвердил сохранение файла.");
    }, 120000);
    try {
      const data = fs.readFileSync(path.join(FILES_DIR, item.id));
      recordPeerTraffic(ws);
      reportUpload(item, "started");
      ws.send(JSON.stringify({ type: "FILE_INCOMING", meta: { fileId: item.id, fileName: item.name,
        mime: item.mime, fileSize: item.size, chatId: item.chatId, quiet: item.quiet, negotiated: true } }));
      ws.send(data, error => { if (error && box.current === item) finishOffer(ws, box, "Соединение прервалось."); });
    } catch { finishOffer(ws, box, "Локальная копия файла недоступна."); }
  }

  static legacyRejected(fileName: unknown, peerId: string, reason: unknown) {
    if (typeof fileName !== "string") return;
    recordTransferFailure({ fileName: fileName.slice(0, 240), direction: "upload", reason: reason === "ACCESS_DENIED" ? "Получатель ограничил доступ к файлу." : "Файл превышает лимит получателя.", deviceId: peerId });
  }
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

    const receipt = (success: boolean) => {
      if (meta.negotiated && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({
        type: "FILE_RECEIPT", fileId: meta.fileId, chatId: meta.chatId, decision: success ? "saved" : "error",
      }));
    };
    const check = isFileSizeAllowed(data.byteLength);
    incomingFiles.delete(ws);

    if (!allowed(meta)) {
      receipt(false);
      reportReception(meta, "error");
      return null;
    }
    if (!check.allowed || (meta.negotiated && data.byteLength !== meta.fileSize)) {
      receipt(false);
      reportReception(meta, "error", "Превышен лимит приёма или данные повреждены.");
      console.warn(
        `[FileManager] Бинарник ${meta.fileName} (${data.byteLength} Б) отклонён: лимит ${check.maxBytes} Б`,
      );
      return null;
    }

    const mime = typeof meta.mime === "string" && /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(meta.mime)
      ? meta.mime : "application/octet-stream";
    const image = mime.startsWith("image/") ||
      (mime === "application/octet-stream" && /\.(avif|gif|jpe?g|png|svg|webp)$/i.test(meta.fileName));
    if (meta.fileId && FileManager.hasFile(meta.fileId, data.byteLength)) {
      receipt(true);
      reportReception(meta, "completed");
      return meta;
    }
    if (!keepAttachment(image)) {
      const saved = !!meta.fileId && rememberLiveFile(meta.fileId, data, meta.fileName, mime);
      receipt(saved);
      reportReception(meta, saved ? "completed" : "error");
      return saved ? meta : null;
    }
    try {
      assertStorageCapacity(data.byteLength);
    } catch (error) {
      if (!(error instanceof StorageLimitError)) throw error;
      receipt(false);
      reportReception(meta, "error", error.message);
      return null;
    }
    if (meta.fileId) {
      try {
        fs.mkdirSync(FILES_DIR, {recursive:true});
        fs.writeFileSync(path.join(FILES_DIR, meta.fileId), data, { flush: true });
        fs.writeFileSync(path.join(FILES_DIR, meta.fileId + ".json"), JSON.stringify({name:meta.fileName,mime,size:data.byteLength}), { flush: true });
        try { exportReceivedAttachment(meta.fileName, data); }
        catch {
          recordTransferFailure({ fileId: meta.fileId, fileName: meta.fileName, direction: "download",
            reason: "Файл в чате сохранён, но копию не удалось записать в выбранную папку.",
            ...(meta.chatId ? { chatId: meta.chatId } : {}), ...(meta.deviceId ? { deviceId: meta.deviceId } : {}) });
        }
        receipt(true);
        logDiagnostic("attachment.saved", String(data.byteLength));
        reportReception(meta, "completed");
        return meta;
      } catch (error) {
        receipt(false);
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
    if (chatId && !isChatAllowedForSync(chatId)) return;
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
        const { name, mime } = JSON.parse(fs.readFileSync(file + ".json", "utf8"));
        const deviceId = [...activeDeviceSockets].find(([, socket]) => socket === ws)?.[0];
        const item: Outbound = { id: fileId, name, mime, size, quiet, ...(chatId ? { chatId } : {}),
          ...(deviceId ? { deviceId } : {}) };
        if (size > 100 * 1024 * 1024) {
          if (!quiet) reportUpload(item, "error", "Файл превышает предел передачи 100 МБ.");
          continue;
        }
        if (attachmentNegotiation.has(ws)) {
          let box = outboxes.get(ws);
          if (!box) {
            box = { queue: new Map(), sent: new Set(), sending: false };
            outboxes.set(ws, box);
            const state = box;
            ws.once("close", () => {
              clearTimeout(state.timer);
              if (state.current && (!state.current.quiet || state.sending)) {
                reportUpload(state.current, "error", "Устройство отключилось до завершения передачи.");
              }
            });
          }
          const key = keyOf(item);
          if ((quiet && box.sent.has(key)) || (box.current && keyOf(box.current) === key) || box.queue.has(key)) continue;
          box.queue.set(key, item);
          startOffer(ws, box);
          continue;
        }
        const previous = legacySent.get(ws) ?? new Set<string>();
        legacySent.set(ws, previous);
        if (quiet && previous.has(keyOf(item))) continue;
        const data = fs.readFileSync(file);
        previous.add(keyOf(item));
        recordPeerTraffic(ws);
        ws.send(JSON.stringify({type:"FILE_INCOMING",meta:{fileId,chatId,fileName:name,mime,fileSize:size,quiet}}));
        appServer.notifyFileTransfer(fileId, name, 0, "upload", "started");
        ws.send(data, (error?: Error) => {
          if (error) previous.delete(keyOf(item));
          reportUpload(item, error ? "error" : "completed", error ? "Соединение прервалось." : undefined);
        });
        logDiagnostic("attachment.queued", String(size));
      } catch (error) { logDiagnostic("attachment.unavailable", (error as NodeJS.ErrnoException).code ?? "read failed"); console.warn("[P2P] Не удалось передать вложение:", error); }
    }
  }
}
