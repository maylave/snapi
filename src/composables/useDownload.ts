import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { api } from "@/api/client";
import { attachmentDownloadUrl, attachmentFileName } from "@/api/files";
import { profileStorageKey } from "@/utils/profileSession";

const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
const desktop = isTauri() && !mobile;
const downloads = new Map<string, string>();

function remember(key: string, value: string) {
  downloads.set(key, value);
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {}
  window.dispatchEvent(new CustomEvent("snapi-download", { detail: key }));
}

function read(key: string) {
  if (downloads.has(key)) return downloads.get(key);
  try { return localStorage.getItem(key); } catch { return null; }
}

export function useDownload(source: () => string) {
  const saved = ref(false);
  const error = ref("");
  const busy = ref(false);
  const label = /Windows/i.test(navigator.userAgent) ? "Показать в Проводнике" : "Показать в папке";
  const fileId = computed(() => /\/files\/([a-f0-9-]{36})(?:[?#]|$)/i.exec(source())?.[1]);
  const key = computed(() => profileStorageKey("snapi.download." + (desktop ? "app." : "web.") + (fileId.value || source())));
  let disposed = false;
  let revision = 0;

  async function check(reveal = false) {
    const current = ++revision;
    const value = read(key.value);
    if (!value || mobile) {
      saved.value = false;
      return;
    }
    try {
      const exists = desktop
        ? await invoke<boolean>("desktop_download_exists", { path: value })
        : !!fileId.value && await api.request("attachment:download", { fileId: fileId.value, reveal });
      if (current !== revision) return;
      saved.value = exists;
      if (exists) error.value = "";
      if (!exists) {
        if (desktop || reveal) remember(key.value, "");
        if (reveal) error.value = "Файл перемещён или удалён. Скачайте его снова.";
      } else if (reveal && desktop) {
        await revealItemInDir(value);
      }
    } catch {
      if (reveal) error.value = "Не удалось показать файл в папке.";
    }
  }

  function refresh(event: Event) {
    if (event instanceof CustomEvent && event.detail !== key.value) return;
    if (event instanceof StorageEvent && event.key !== key.value) return;
    if (event instanceof StorageEvent) downloads.delete(key.value);
    void check();
  }

  watch(key, () => {
    saved.value = false;
    error.value = "";
    void check();
  }, { immediate: true });

  onMounted(() => {
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("snapi-download", refresh);
  });
  onBeforeUnmount(() => {
    disposed = true;
    revision++;
    window.removeEventListener("focus", refresh);
    window.removeEventListener("storage", refresh);
    window.removeEventListener("snapi-download", refresh);
  });

  async function save(blob: Blob, name: string, signal?: AbortSignal) {
    error.value = "";
    const target = key.value;
    if (desktop) {
      const { directory } = await api.request("attachment:folder:get").catch(() => ({ directory: "" }));
      const header = JSON.stringify({ name, directory }) + "\n";
      const payload = await new Blob([header, blob]).arrayBuffer();
      signal?.throwIfAborted();
      const path = await invoke<string>("save_desktop_download", payload);
      remember(target, path);
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    if (!mobile && fileId.value) {
      remember(target, "pending");
      for (const delay of [800, 2500, 8000, 15000, 30000]) {
        setTimeout(() => {
          if (!disposed && key.value === target && !saved.value && read(target)) void check();
        }, delay);
      }
    }
  }

  async function reveal() {
    error.value = "";
    await check(true);
  }

  async function download(name: string) {
    if (busy.value) return;
    if (saved.value) return reveal();
    const url = attachmentDownloadUrl(source());
    const target = key.value;
    error.value = "";
    busy.value = true;
    try {
      const response = await fetch(url, { method: mobile ? "HEAD" : "GET" });
      if (!response.ok) throw new Error();
      const filename = attachmentFileName(response, name);
      if (mobile) {
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
      } else {
        const blob = await response.blob();
        if (key.value === target) await save(blob, filename);
      }
    } catch {
      if (target === key.value) error.value = "Не удалось скачать файл.";
    } finally {
      busy.value = false;
    }
  }

  return { saved, error, busy, label, save, reveal, download };
}
