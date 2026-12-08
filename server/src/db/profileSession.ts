import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

type Profile = { id: string; name: string };
type Session = { activeId: string | null; profiles: Profile[] };

const base = process.env.APPDATA || (process.platform === "darwin"
  ? path.join(process.env.HOME || "", "Library/Application Support")
  : path.join(process.env.HOME || "", ".config"));
export const dataRoot = path.join(base, "Snapi");
const manifest = path.join(dataRoot, "profiles.json");
const legacyDb = path.join(dataRoot, "local.db");
export const originalDb = path.join(process.cwd(), "local.db");
fs.mkdirSync(dataRoot, { recursive: true });

function load(): Session {
  try {
    return JSON.parse(fs.readFileSync(manifest, "utf8")) as Session;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const legacy = fs.existsSync(legacyDb) || fs.existsSync(originalDb);
    return legacy
      ? { activeId: "legacy", profiles: [{ id: "legacy", name: "" }] }
      : { activeId: null, profiles: [] };
  }
}

const session = load();
export const activeProfileId = session.activeId;
export const profileDataDir = activeProfileId === "legacy" ? dataRoot :
  path.join(dataRoot, "profiles", activeProfileId ?? "signed-out");

export function profileState() {
  return { activeId: activeProfileId, profiles: session.profiles };
}

export function assignLegacyName(name: string) {
  const legacy = session.profiles.find(profile => profile.id === "legacy");
  if (legacy && !legacy.name) {
    const next = { ...session, profiles: session.profiles.map(profile =>
      profile.id === "legacy" ? { ...profile, name } : profile) };
    save(next);
    session.profiles = next.profiles;
  }
}

function save(next: Session) {
  fs.writeFileSync(manifest + ".tmp", JSON.stringify(next));
  fs.renameSync(manifest + ".tmp", manifest);
}

export function prepareProfileSwitch(data: { id?: unknown; name?: unknown }) {
  const name = typeof data.name === "string" ? data.name.trim().normalize("NFC") : "";
  let nextId = data.id;
  const profiles = [...session.profiles];
  if (data.name !== undefined) {
    if (!name || name.length > 120 || profiles.some(profile => profile.name.toLowerCase() === name.toLowerCase())) {
      throw new Error("Укажите уникальное имя профиля или выберите существующий профиль.");
    }
    const profile = { id: randomUUID(), name };
    profiles.push(profile);
    nextId = profile.id;
  }
  if (nextId !== null && (typeof nextId !== "string" || !profiles.some(profile => profile.id === nextId))) {
    throw new Error("Профиль не найден.");
  }
  return { activeId: nextId, commit: () => save({ activeId: nextId, profiles }) };
}
