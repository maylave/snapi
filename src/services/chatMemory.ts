import { profileStorageKey } from "@/utils/profileSession";
import { learnChat, type ChatMemory } from "./chatRouting";
import { useSettingsStore } from "@/stores/settings";

export function readChatMemory(): ChatMemory {
  try { return JSON.parse(localStorage.getItem(profileStorageKey("routing.words")) ?? "{}"); }
  catch { return {}; }
}

export function rememberChat(chatId: string, text: string) {
  const { values } = useSettingsStore();
  if (!values.ai_enabled || !values.ai_learning || !text.trim()) return;
  const memory = readChatMemory();
  learnChat(memory, chatId, text);
  try { localStorage.setItem(profileStorageKey("routing.words"), JSON.stringify(memory)); }
  catch { /* Storage can be full while messaging remains available. */ }
}
