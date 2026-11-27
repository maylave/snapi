export interface ChatTable {
  columns: string[];
  rows: string[][];
}

export type WorkspaceBlock = (
  | { id: string; title: string; kind: "plugin"; pluginType: string; data: unknown }
  | { id: string; title: string; kind: "messages" }
  | { id: string; title: string; kind: "code"; text: string }
  | { id: string; title: string; kind: "palette"; colors: { value: string; name: string }[] }
  | { id: string; title: string; kind: "note"; text: string }
  | { id: string; title: string; kind: "checklist"; items: { id: string; text: string; done: boolean }[] }
  | { id: string; title: string; kind: "table"; table: ChatTable }) & { half?: boolean };

export function createChatTable(): ChatTable {
  return { columns: ["Название"], rows: [] };
}
