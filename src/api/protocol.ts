export type StorageCategory = "images" | "videos" | "audio" | "files" | "messages";
export type StorageEntry = { id: string; label: string; bytes: number; at?: number; chat?: string };
export type StorageSnapshot = {
  totalBytes: number;
  limitBytes: number | null;
  categories: Record<StorageCategory, { count: number; bytes: number }>;
};

// src/api/protocol.ts
import type { AnyMessageContent } from "@/types/message";

export interface ChatNode {
  id: string;
  [key: string]: unknown; // уточни под схему nodes
}

export type DeviceType = "pc" | "laptop" | "mobile" | "server";

export interface DeviceInfo {
  deviceId: string;
  status: "trusted" | "pending" | "blocked";
  access?: { mode: "none" | "all" | "chat"; chatId?: string; expiresAt?: number };
  deviceType?: DeviceType;
  hostname?: string;
  ip?: string;
  port?: number;
  [key: string]: unknown;
}

export interface DeviceTransferConfig {
  deviceType: DeviceType;
  deviceName: string;
  syncAllMessages: boolean;
  syncChatIds: string[];
  fileLimitEnabled: boolean;
  maxFileSizeMb: number;
}

/** То, что лежит в поле content сообщения на беке */
export interface MessageContent {
  blocks: AnyMessageContent[];
  createdAt?: number; // бек проставляет сам, если не передать
}

/** Сообщение в том виде, в каком его отдаёт бек. Сверь поля со схемой таблицы messages */
export interface AttachmentFailure {
  fileId?: string;
  fileName: string;
  chatId?: string;
  deviceId?: string;
  direction: "upload" | "download";
  reason: string;
  at: number;
}

export interface LocalRetention {
  enabled: boolean;
  messages: boolean;
  images: boolean;
  files: boolean;
}

export interface ServerMessage {
  transient?: boolean;
  id: string | number;
  chatId: string;
  senderId: string;
  content: MessageContent | string; // строка, если в БД это text-колонка
  createdAt?: number | string;
}

export interface HistorySearchHit {
  id: string;
  chatId: string;
  chatName: string;
  kind: string;
  preview: string;
  at?: number;
  deviceId?: string;
}

export interface McpStatus {
  enabled: boolean;
  hasToken: boolean;
  url: string;
}

export interface ApiActions {
  "mcp:status": { req: void; res: McpStatus };
  "mcp:configure": { req: { enabled: boolean; rotate?: boolean }; res: McpStatus & { token?: string } };
  "history:search": {
    req: {
      term: string; kind: string; scope: "local" | "network" | "both";
      chatId?: string; deviceId?: string; after?: number; before?: number;
    };
    res: HistorySearchHit[];
  };
  "app:stop-backend": { req: void; res: { success: boolean } };
  "profile:list": { req: void; res: { activeId: string | null; profiles: { id: string; name: string }[] } };
  "profile:switch": { req: { id: string | null } | { name: string }; res: { activeId: string | null } };
  "chat:group:create": { req: { name: string; deviceIds: string[] }; res: ChatNode };
  "app:restart-backend": { req: void; res: { success: boolean } };
  "app:me": {
    req: { name?: string } | void;
    res: { deviceId: string; accountId: string; name: string; username?: string };
  };

  "chat:load": { req: void; res: ChatNode[] };
  "chat:create": {
    req: {
      parentId: string;
      type: "folder" | "chat";
      name: string;
      metadata?: Record<string, unknown> | null;
    };
    res: ChatNode;
  };
  "chat:update": {
    req: {
      id: string;
      updates: Partial<{ name: string; metadata: Record<string, unknown> }>;
    };
    res: { success: boolean };
  };
  "chat:move": {
    req: { id: string; newParentId: string | null };
    res: { success: boolean };
  };
  "chat:delete": { req: { id: string }; res: { success: boolean } };

  "message:load": {
    req: { chatId: string; limit?: number; offset?: number };
    res: ServerMessage[];
  };
  "message:get": { req: { chatId: string; messageId: string }; res: ServerMessage | null };
  "message:typing": { req: { chatId: string; typing: boolean }; res: { success: boolean } };
  "message:send": {
    req: { chatId: string; content: MessageContent };
    res: ServerMessage;
  };
  "message:check": { req: { chatId: string; messageId: string; itemId: string; checked: boolean }; res: { success: boolean } };
  "message:edit": {
    req: { messageId: string; newContent: MessageContent };
    res: unknown;
  };
  "message:delete": {
    req: { messageId: string; chatId: string };
    res: { success: boolean };
  };

  "device:approve": { req: { deviceId: string }; res: { success: boolean } };
  "device:forget": { req: { deviceId: string }; res: { success: boolean } };
  "device:block": { req: { deviceId: string }; res: { success: boolean } };
  "file:recover": {req:{fileId:string};res:{requested:number}};
  "device:relationship:set": { req: { deviceId: string; kind: "personal" | "contact"; reply?: boolean }; res: { chatId?: string } };
  "device:nearby": { req: void; res: {deviceId:string; hostname:string; username?:string; ip:string; port:number}[] };
  "device:logs": { req: void; res: { at: string; event: string; detail: string }[] };
  "device:diagnostics": { req: void; res: {deviceId?:string; hostname?:string; peerPort?:number; addresses:string[]} };
  "device:access:set": { req: { deviceId: string; mode: "none" | "all" | "chat"; chatId?: string; minutes: number }; res: { success: boolean } };
  "storage:list": { req: { category: StorageCategory; offset: number }; res: { items: StorageEntry[]; hasMore: boolean } };
  "storage:delete": { req: { category: StorageCategory; ids: string[] }; res: { deleted: number; failed: number } };
  "storage:stats": { req: void; res: StorageSnapshot };
  "storage:limit": { req: { limitBytes: number | null }; res: StorageSnapshot };
  "storage:clear": { req: { category: StorageCategory }; res: StorageSnapshot };
  "attachment:download": { req: { fileId: string; reveal: boolean }; res: boolean };
  "attachment:folder:get": { req: void; res: { directory: string } };
  "attachment:folder:set": { req: { directory: string }; res: { directory: string } };
  "attachment:failures": { req: void; res: AttachmentFailure[] };
  "device:retention:get": { req: void; res: LocalRetention };
  "device:retention:set": { req: Partial<LocalRetention>; res: LocalRetention };
  "device:list": { req: void; res: DeviceInfo[] };
  "device:discover": { req: void; res: { success: boolean } };
  "device:syncNow": { req: void; res: { success: boolean } };
  "device:connect": {
    req: { ip?: string; port?: number; name?: string; deviceId?: string; addresses?: string[]; tailscaleHost?: string };
    res: { success: boolean; device?: DeviceInfo; endpoint?: string };
  };
  "device:config:get": {
    req: void;
    res: DeviceTransferConfig;
  };
  "device:config:update": {
    req: Partial<DeviceTransferConfig>;
    res: { success: boolean; config: DeviceTransferConfig };
  };

  "notification:send": { req: AppNotification & { sound?: boolean }; res: { success: boolean } };
  "notification:subscribe-window": { req: void; res: { success: boolean } };
  "notification:test": { req: void; res: { success: boolean } };
  "settings:notifications:get": { req: void; res: NotificationPreferences };
  "settings:notifications:update": { req: Partial<NotificationPreferences>; res: { success: boolean } };
}

export interface NotificationPreferences {
  enabled: boolean;
  sound: boolean;
  startup: boolean;
  messages: boolean;
  devices: boolean;
  files: boolean;
  plugins: Record<string, boolean>;
}

export interface AppNotification {
  title: string;
  body: string;
  type: string;
  id?: string;
  state?: "receiving" | "completed" | "error";
  variant?: "info" | "success" | "warning" | "error";
}

export interface ServerEvents {
  "notification:custom": AppNotification;
  "settings:notifications:changed": NotificationPreferences;
  "app:error": { message: string; details?: unknown; timestamp: number };
  "app:success": { action: string; message: string };
  "app:loading": {
    processName: string;
    progress: number;
    status: "started" | "in_progress" | "completed" | "failed";
  };
  "file:transfer": {
    fileId: string;
    fileName: string;
    chatId?: string;
    deviceId?: string;
    progress: number;
    type: "upload" | "download";
    status: "started" | "transferring" | "completed" | "error";
  };
  "file:rejected": {
    fileName: string;
    reason: "FILE_SIZE_LIMIT_EXCEEDED";
    maxBytes: number;
  };
  "app:sync": {
    entity: "device" | "chat" | "messages" | "database";
    status: "syncing" | "synced" | "failed";
    meta?: unknown;
  };

  "chat:created": { node: ChatNode };
  "chat:updated": { id: string; updates: Record<string, unknown> };
  "chat:moved": { id: string; newParentId: string | null };
  "chat:deleted": { id: string };

  "message:typing": { chatId: string; deviceId: string; hostname?: string; typing: boolean };
  "message:receiving": { chatId: string; messageId: string; deviceId: string; receiving: boolean };
  "message:new": { chatId: string; message: ServerMessage };
  "message:edited": { messageId: string; newContent: MessageContent };
  "storage:messages-cleared": Record<string, never>;
  "message:deleted": { messageId: string; chatId: string };
  "message:read": { messageIds: string[] };

  "device:invitation": { device: DeviceInfo; contact: boolean };
  "device:permission-request": { device: DeviceInfo };
  "device:online": { device: DeviceInfo };
  "device:discovered": { device: DeviceInfo };
  "device:status-changed": { deviceId: string; status: DeviceInfo["status"] };
}
