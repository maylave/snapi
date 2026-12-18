import { profileStorageKey } from "./profileSession";

export function readHistoryCache<T>(kind: "nodes" | "messages" | "unread"): T[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(profileStorageKey("snapi.history." + kind)) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function writeHistoryCache<T>(kind: "nodes" | "messages" | "unread", value: T[]) {
  try {
    const key = profileStorageKey("snapi.history." + kind);
    const serialized = JSON.stringify(value);
    if (serialized.length <= 1_000_000) localStorage.setItem(key, serialized);
  } catch {
    // SQLite remains the source of truth if browser storage is unavailable or full.
  }
}
