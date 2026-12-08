import { shallowRef } from "vue";
import { useNodeStore } from "@/stores/node";
import { useMessagesStore } from "@/stores/messages";
import { chooseView } from "@/services/plugins/packs";
import { workspaceNavigation } from "@/components/ChatHome/layout/workspaceNavigation";
import type { ChatLink } from "@/utils/chatLinks";

export const pendingMessageJump = shallowRef<ChatLink>();
let navigation = 0;

export async function openChatLink(target: ChatLink) {
  const request = ++navigation;
  const nodes = useNodeStore();
  const messages = useMessagesStore();
  pendingMessageJump.value = undefined;
  if (!nodes.nodes.some(node => node.type === "chat" && node.id === target.chatId)) {
    await nodes.fetchNodes();
  }
  if (request !== navigation) return;
  if (!nodes.nodes.some(node => node.type === "chat" && node.id === target.chatId)) {
    throw new Error("Этот чат недоступен в текущем профиле.");
  }
  if (target.messageId && !await messages.loadLinkedMessage(target.chatId, target.messageId)) {
    throw new Error("Сообщение удалено или недоступно в текущем профиле.");
  }
  if (request !== navigation) return;
  if (target.messageId) pendingMessageJump.value = target;
  chooseView(target.chatId, "");
  workspaceNavigation.value = { chatId: target.chatId, action: "messages" };
  if (nodes.activeChatId !== target.chatId) await nodes.selectChat(target.chatId);
}
