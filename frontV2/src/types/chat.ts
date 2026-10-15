export type TypeNode = "folder" | "chat";
export interface BaseMeta {
  createdAt?: number;
  updatedAt?: number;
  isPinned?: boolean;
  customIcon?: string;
}

export interface FolderMeta {
  color?: string;
  icon?: string;
  collapsed?: boolean;
  sortOrder?: "date" | "name" | "manual";
}
export interface ChatMeta {
  avatarUrl: string;
  backgroundUrl?: string;
  unreadCount?: number;
  lastMessagePreview?: string;
  colorTheme?: string;
}
export interface NodeMetadata {
  chat?: ChatMeta;
  folder?: FolderMeta;
  [key: string]: any;
}
export interface AppNode {
  id: string;
  label: string;
  type: TypeNode;
  metaDate: NodeMetadata;
  parentId?: string | null;
}
