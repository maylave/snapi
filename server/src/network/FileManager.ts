// FileManager.ts
import * as fs from "fs";
import * as path from "path";
import { WebSocket } from "ws";
import { getDeviceTransferConfig } from "../api/deviceHandlers.js";

export interface FileMeta {
  filePath: string;
  fileName: string;
  fileSize?: number;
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
    const size = Number(meta.fileSize ?? 0);
    const check = isFileSizeAllowed(size);

    if (!check.allowed) {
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

    const fullPath = path.resolve(process.cwd(), "uploads", meta.filePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, data);

    console.log(`[FileManager] Файл ${meta.fileName} успешно сохранен!`);
    return meta;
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
