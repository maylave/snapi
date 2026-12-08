import { api } from "@/api/client";

export const profileKey = "snapi.activeProfile";
export const profileNameKey = "snapi_user_name";
let verified = false;
let cacheProfile = localStorage.getItem(profileKey);

export function verifyProfile() {
  cacheProfile = localStorage.getItem(profileKey);
  verified = true;
}

export function hasVerifiedProfile() {
  return verified;
}

export function profileStorageKey(key: string) {
  return cacheProfile === "legacy" ? key : key + "." + (cacheProfile ?? "signed-out");
}

export async function readProfiles(timeout = 8000) {
  const deadline = Date.now() + timeout;
  do {
    if (api.status.value === "open") return await api.request("profile:list");
    await new Promise(resolve => setTimeout(resolve, 200));
  } while (Date.now() < deadline);
  throw new Error("Сервер Snapi пока недоступен.");
}

export async function switchProfile(selection: { id: string | null } | { name: string }) {
  const result = await api.request("profile:switch", selection);
  localStorage.removeItem(profileKey);
  localStorage.removeItem(profileNameKey);
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 250));
    if (api.status.value !== "open") continue;
    const state = await api.request("profile:list").catch(() => undefined);
    if (!state || state.activeId !== result.activeId) continue;
    const active = state.profiles.find(profile => profile.id === state.activeId);
    if (active) {
      localStorage.setItem(profileKey, active.id);
      localStorage.setItem(profileNameKey, active.name);
    }
    window.location.replace(window.location.href.split("#")[0] + "#/");
    window.location.reload();
    return;
  }
  throw new Error("Сервер не подтвердил переключение. Откройте Snapi заново.");
}
