// FileManager.ts
import { logDiagnostic } from "../services/diagnostics.js";
import * as fs from "fs";
import * as path from "path";
import { FILES_DIR } from "../api/fileRoutes.js";
import { recordPeerTraffic } from "./NetworkManager.js";
import { WebSocket } from "ws";
import { getDeviceTransferConfig } from "../api/deviceHandlers.js";

export interface FileMeta {
  filePath: string;
  fileName: string;
  fileSize?: number;
  fileId?: string;
  mime?: string;
}

const incomingFiles = new Map<WebSocket, FileMeta>();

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

    incomingFiles.set(ws, meta);
    console.log(`[FileManager] Ожидаем прием файла: ${meta.fileName}`);
    return true;
  }

  static receiveBinary(ws: WebSocket, data: Buffer): FileMeta | null {
    const meta = incomingFiles.get(ws);
    if (!meta) {
      console.warn(
        "[FileManager] Получен бинарник, но метаданные не ожидались",
      );
      return null;
    }

    const check = isFileSizeAllowed(data.byteLength);
    incomingFiles.delete(ws);

    if (!check.allowed) {
      console.warn(
        `[FileManager] Бинарник ${meta.fileName} (${data.byteLength} Б) отклонён: лимит ${check.maxBytes} Б`,
      );
      return null;
    }

    if (meta.fileId) {
      fs.mkdirSync(FILES_DIR, {recursive:true});
      fs.writeFileSync(path.join(FILES_DIR, meta.fileId), data);
      const mime = typeof meta.mime==="string" && /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(meta.mime) ? meta.mime : "application/octet-stream";
      fs.writeFileSync(path.join(FILES_DIR, meta.fileId + ".json"), JSON.stringify({name:meta.fileName,mime,size:data.byteLength}));
      logDiagnostic("attachment.saved", String(data.byteLength));
      return meta;
    }
    const fullPath = path.resolve(process.cwd(), "uploads", meta.filePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, data);

    console.log(`[FileManager] Файл ${meta.fileName} успешно сохранен!`);
    return meta;
  }

  static sendMessageFiles(ws:WebSocket, content:unknown) {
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
        ws.send(JSON.stringify({type:"FILE_INCOMING",meta:{fileId,fileName:name,mime,fileSize:size}}));
        ws.send(data);
        logDiagnostic("attachment.queued", String(size));
      } catch (error) { logDiagnostic("attachment.unavailable", (error as NodeJS.ErrnoException).code ?? "read failed"); console.warn("[P2P] Не удалось передать вложение:", error); }
    }
  }

  static broadcastFile(
    localPath: string,
    targetRelativePath: string,
    fileName: string,
    activePeers: Set<WebSocket>,
  ) {
    const stats = fs.statSync(localPath);
    const check = isFileSizeAllowed(stats.size);

    if (!check.allowed) {
      console.warn(
        `[FileManager] Передача файла ${fileName} (${stats.size} Б) отменена: лимит ${check.maxBytes} Б`,
      );
      return;
    }

    const fileBuffer = fs.readFileSync(localPath);
    const metaPacket = JSON.stringify({
      type: "FILE_INCOMING",
      meta: {
        filePath: targetRelativePath,
        fileName,
        fileSize: stats.size,
      },
    });

    activePeers.forEach((peer) => {
      if (peer.readyState === 1) {
        peer.send(metaPacket);
        peer.send(fileBuffer);
      }
    });
  }
}
