import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../db/db.js";
import { groupChats, nodes } from "../db/sqema.js";
import { appServer } from "../api/AppServer.js";
import { sendTextToDevice } from "./NetworkManager.js";

const deviceIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function isGroupChat(chatId: unknown): chatId is string {
  return typeof chatId === "string" && chatId.startsWith("group-");
}

export function groupFor(chatId: string) {
  return db.select().from(groupChats).where(eq(groupChats.chatId, chatId)).get();
}

export function groupAllowsPeer(chatId: string, deviceId: string) {
  const group = groupFor(chatId);
  return !!group && group.peers.includes(deviceId);
}

function insertGroup(chatId: string, name: string, owner: string, peers: string[]) {
  const node = db.transaction(tx => {
    const node = tx.insert(nodes).values({ id: chatId, name, type: "chat", parentId: null }).returning().get();
    tx.insert(groupChats).values({ chatId, owner, peers }).run();
    return node;
  });
  appServer.notifyChatCreated(node);
  return node;
}

export function createGroup(name: string, owner: string, peers: string[]) {
  const chatId = "group-" + randomUUID();
  const node = insertGroup(chatId, name, owner, peers);
  for (const id of peers) sendTextToDevice(id, { type: "GROUP_INVITE", chatId, name });
  return node;
}

export function acceptGroup(peerId: string, chatId: unknown, value: unknown) {
  if (!isGroupChat(chatId) || !deviceIdPattern.test(chatId.slice(6)) || typeof value !== "string") return;
  const name = value.trim();
  if (!name || name.length > 100) return;
  const group = groupFor(chatId);
  if (group && group.owner !== peerId) return;
  if (!group) insertGroup(chatId, name, peerId, [peerId]);
  sendTextToDevice(peerId, { type: "SYNC_REQUEST", syncAllMessages: false, chatIds: [chatId] });
}

export function invitePeerToGroups(myDeviceId: string, peerId: string) {
  const owned = db.select({ group: groupChats, name: nodes.name }).from(groupChats)
    .innerJoin(nodes, eq(nodes.id, groupChats.chatId)).where(eq(groupChats.owner, myDeviceId)).all();
  for (const { group, name } of owned) {
    if (group.peers.includes(peerId)) sendTextToDevice(peerId, { type: "GROUP_INVITE", chatId: group.chatId, name });
  }
}
