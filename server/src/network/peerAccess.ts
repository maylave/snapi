import { readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { databasePath } from "../db/db.js";

import { groupAllowsPeer, isGroupChat } from "./groupChats.js";

export type PeerAccess = { mode: "none" | "all" | "chat"; chatId?: string; expiresAt?: number };
const file = path.join(path.dirname(databasePath), "peer-access.json");
const policies = new Map<string, PeerAccess>();
try {
  const entries = JSON.parse(readFileSync(file, "utf8")) as Record<string, PeerAccess>;
  for (const [id, policy] of Object.entries(entries)) {
    if (policy?.mode === "all" || (policy?.mode === "chat" && typeof policy.chatId === "string")) {
      policies.set(id, policy);
    }
  }
} catch {}

export function peerAccess(deviceId: string): PeerAccess {
  const policy = policies.get(deviceId);
  return policy && (!policy.expiresAt || policy.expiresAt > Date.now()) ? policy : { mode: "none" };
}

export function setPeerAccess(deviceId: string, policy: PeerAccess) {
  const next = new Map(policies);
  if (policy.mode === "none") next.delete(deviceId);
  else next.set(deviceId, policy);
  writeFileSync(file + ".tmp", JSON.stringify(Object.fromEntries(next)));
  renameSync(file + ".tmp", file);
  policies.clear();
  for (const [id, value] of next) policies.set(id, value);
}

export function peerCanAccessChat(deviceId: string, chatId: unknown) {
  if (isGroupChat(chatId)) return groupAllowsPeer(chatId, deviceId);
  const policy = peerAccess(deviceId);
  return typeof chatId === "string" && (policy.mode === "all" || (policy.mode === "chat" && policy.chatId === chatId));
}
