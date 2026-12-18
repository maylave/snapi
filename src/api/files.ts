// src/api/files.ts
import {api} from "./client";
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, "");

export interface UploadedFile {
  id: string;
  name: string;
  mime: string;
  size: number;
}

const fileBaseUrl = () => configuredApiUrl || "http://127.0.0.1:" + api.currentPort.value;
export function attachmentDownloadUrl(source: string) {
  const url = new URL(source, window.location.href);
  if (url.origin === new URL(fileBaseUrl()).origin && /^\/files\/[0-9a-f-]{36}$/i.test(url.pathname)) {
    url.searchParams.set("download", "1");
    return url.href;
  }
  return source;
}

export function attachmentFileName(response: Response, fallback: string) {
  const name = response.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (!name) return fallback;
  try { return decodeURIComponent(name); } catch { return fallback; }
}

export const fileUrl = (id: string) => `${fileBaseUrl()}/files/${id}`;

export async function uploadFile(file: File): Promise<UploadedFile> {
  const res = await fetch(
    `${fileBaseUrl()}/files?name=${encodeURIComponent(file.name)}`,
    {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    },
  );
  if (res.status === 507) {
    throw new Error("Лимит хранилища Snapi исчерпан. Освободите место или увеличьте лимит.");
  }
  if (!res.ok) throw new Error(`Не удалось загрузить «${file.name}»`);
  return res.json();
}
