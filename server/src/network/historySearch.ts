import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import type WebSocket from "ws";
import { db } from "../db/db.js";
import { deviceTable, messages, nodes } from "../db/sqema.js";
import { activeDeviceSockets, sendTextToDevice } from "./NetworkManager.js";
import { peerCanAccessChat } from "./peerAccess.js";
import { isChatAllowedForSync } from "../api/deviceHandlers.js";
import { appServer } from "../api/AppServer.js";
import type { UserController } from "../controllers/UserController.js";

const kinds = ["chat", "text", "image", "video", "audio", "file", "code", "link", "table", "checklist", "poll", "sticker", "canvas"];
const limit = 20;
type SearchFilters = { term: string; kind: string; chatId?: string; after?: number; before?: number };
type HistoryHit = { id: string; chatId: string; chatName: string; kind: string; preview: string; at?: number };
type SearchHit = HistoryHit & { deviceId?: string };

function parseFilters(input: unknown, minLength = 2): SearchFilters | undefined {
  if (!input || typeof input !== "object") return;
  const { term, kind, chatId, after, before } = input as Partial<SearchFilters>;
  if (typeof term !== "string" || term.trim().length < minLength || term.length > 200 ||
      (kind !== "all" && kind !== "message" && !kinds.includes(kind ?? "")) ||
      (chatId !== undefined && (typeof chatId !== "string" || chatId.length > 160))) return;
  return {
    term: term.trim().toLocaleLowerCase(), kind: kind ?? "all",
    ...(chatId ? { chatId } : {}),
    ...(Number.isFinite(after) ? { after: after as number } : {}),
    ...(Number.isFinite(before) ? { before: before as number } : {}),
  };
}

function allowed(peer: string, chatId: string) {
  return peerCanAccessChat(peer, chatId) && isChatAllowedForSync(chatId);
}

function fieldsOf(block: Record<string, unknown>, kind: string): unknown[] {
  const values = [block.text, block.name, block.fileName, block.caption, block.alt,
    block.title, block.question, block.code, block.language];
  if (kind === "table" && Array.isArray(block.rows)) values.push(...block.rows.slice(0, 100).flat(1).slice(0, 1000));
  const options = kind === "checklist" ? block.items : kind === "poll" ? block.options : undefined;
  if (Array.isArray(options)) {
    for (const option of options.slice(0, 100)) values.push(option?.text, option?.label);
  }
  return values;
}

async function search(filters: SearchFilters, canRead: (id: string) => boolean): Promise<HistoryHit[]> {
  const hits: HistoryHit[] = [];
  const matches = (value: string) => value.toLocaleLowerCase().includes(filters.term);
  const chats = db.select({ id: nodes.id, name: nodes.name }).from(nodes).where(eq(nodes.type, "chat")).all();
  for (const chat of chats) {
    if ((filters.chatId && filters.chatId !== chat.id) || !canRead(chat.id)) continue;
    if ((filters.kind === "all" || filters.kind === "chat") && !filters.after && !filters.before && matches(chat.name)) {
      hits.push({ id: chat.id, chatId: chat.id, chatName: chat.name, kind: "chat", preview: chat.name });
      if (hits.length >= limit) break;
    }
    if (filters.kind === "chat") continue;
    for (let offset = 0; hits.length < limit && canRead(chat.id); offset += 128) {
      const rows = db.select().from(messages).where(eq(messages.nodeId, chat.id))
        .orderBy(desc(messages.mid), messages.deviceId).limit(128).offset(offset).all();
      for (const row of rows) {
        let content = row.content as { createdAt?: number; blocks?: unknown[] } | unknown[] | string | null;
        if (typeof content === "string") {
          try { content = JSON.parse(content); } catch { continue; }
        }
        if (!content || typeof content !== "object") continue;
        const blocks = Array.isArray(content) ? content : content.blocks;
        if (!Array.isArray(blocks)) continue;
        const at = Number(Array.isArray(content) ? undefined : content.createdAt);
        if ((filters.after && (!Number.isFinite(at) || at < filters.after)) ||
            (filters.before && (!Number.isFinite(at) || at >= filters.before))) continue;
        for (const value of blocks) {
          if (!value || typeof value !== "object") continue;
          const block = value as Record<string, unknown>;
          let kind = typeof block.type === "string" ? block.type : "";
          if (!kinds.includes(kind)) continue;

          if (kind === "text" && filters.kind === "link" && typeof block.text === "string" &&
              /(?:https?:\/\/|snapi:\/\/chat\/)/i.test(block.text)) kind = "link";
          if (filters.kind !== "all" && filters.kind !== "message" && filters.kind !== kind) continue;
          const field = fieldsOf(block, kind).find((value): value is string => typeof value === "string" && matches(value));
          if (!field) continue;
          const start = Math.max(0, field.toLocaleLowerCase().indexOf(filters.term) - 48);
          hits.push({
            id: row.deviceId + "-" + row.mid, chatId: chat.id, chatName: chat.name, kind,
            preview: field.slice(start, start + 210),
            ...(Number.isFinite(at) ? { at } : {}),
          });
          break;
        }
        if (hits.length >= limit) break;
      }
      if (rows.length < 128) break;
      await new Promise<void>(resolve => setImmediate(resolve));
    }
    if (hits.length >= limit) break;
  }
  return hits;
}

const lastSearch = new WeakMap<WebSocket, number>();
const searching = new WeakSet<WebSocket>();
const pending = new Map<string, { socket: WebSocket; resolve: (hits: HistoryHit[]) => void }>();

function ask(deviceId: string, filters: SearchFilters) {
  const socket = activeDeviceSockets.get(deviceId);
  if (!socket || socket.readyState !== 1) return Promise.resolve([]);
  const requestId = randomUUID();
  return new Promise<SearchHit[]>(resolve => {
    const timer = setTimeout(() => {
      pending.delete(requestId);
      resolve([]);
    }, 3000);
    pending.set(requestId, {
      socket,
      resolve: hits => {
        clearTimeout(timer);
        pending.delete(requestId);
        resolve(hits.map(hit => ({ ...hit, deviceId })));
      },
    });
    sendTextToDevice(deviceId, { type: "HISTORY_SEARCH", requestId, filters });
  });
}

export function handleHistorySearch(ws: WebSocket, peerId: string, packet: Record<string, unknown>) {
  if (packet.type !== "HISTORY_SEARCH" && packet.type !== "HISTORY_SEARCH_RESULT") return false;
  const requestId = packet.requestId;
  if (typeof requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(requestId)) return true;
  if (packet.type === "HISTORY_SEARCH") {
    const now = Date.now();
    if (searching.has(ws) || now - (lastSearch.get(ws) ?? 0) < 280) return true;
    lastSearch.set(ws, now);
    const filters = parseFilters(packet.filters);
    searching.add(ws);
    void (filters ? search(filters, id => ws.readyState === 1 && allowed(peerId, id)) : Promise.resolve([]))
      .catch(() => [])
      .then(hits => {
        const device = db.select({ status: deviceTable.status }).from(deviceTable)
          .where(eq(deviceTable.deviceId, peerId)).get();
        if (ws.readyState === 1 && device?.status === "trusted" && activeDeviceSockets.get(peerId) === ws) ws.send(JSON.stringify({
          type: "HISTORY_SEARCH_RESULT", requestId, hits: hits.filter(hit => allowed(peerId, hit.chatId)),
        }));
      })
      .catch(() => undefined)
      .finally(() => searching.delete(ws));
    return true;
  }
  const request = pending.get(requestId);
  if (!request || request.socket !== ws || !Array.isArray(packet.hits)) return true;
  request.resolve(packet.hits.slice(0, limit).flatMap(hit => {
    if (typeof hit?.chatId !== "string" || typeof hit.id !== "string" || typeof hit.chatName !== "string" ||
        typeof hit.preview !== "string" || !kinds.includes(hit.kind) || !allowed(peerId, hit.chatId)) return [];
    return [{ id: hit.id.slice(0, 160), chatId: hit.chatId.slice(0, 160), chatName: hit.chatName.slice(0, 120),
      kind: hit.kind, preview: hit.preview.slice(0, 210), ...(Number.isFinite(hit.at) ? { at: hit.at } : {}) }];
  }));
  return true;
}

export function registerHistorySearch(devices: UserController) {
  appServer.register("history:search", async data => {
    const singleChat = data?.scope === "local" && typeof data.chatId === "string" && !!data.chatId;
    const filters = parseFilters(data, singleChat ? 1 : 2);
    if (!filters) return [];
    const scope = data.scope === "network" || data.scope === "both" ? data.scope : "local";
    const local = scope === "network" || (scope === "both" && data.deviceId) ? [] : await search(filters, () => true);
    if (scope === "local") return local;
    const chats = db.select({ id: nodes.id }).from(nodes).where(eq(nodes.type, "chat")).all();
    const peers = (await devices.getAllTrustedDevices()).filter(device =>
      activeDeviceSockets.get(device.deviceId)?.readyState === 1 &&
      (!data.deviceId || device.deviceId === data.deviceId) &&
      (filters.chatId ? allowed(device.deviceId, filters.chatId) :
        chats.some(chat => allowed(device.deviceId, chat.id))));
    const remote = await Promise.all(peers.map(peer => ask(peer.deviceId, filters)));
    return [...local, ...remote.flat()].slice(0, 120);
  });
}
