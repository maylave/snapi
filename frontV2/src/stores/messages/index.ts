import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { api } from "@/api/client";
import type { ServerMessage } from "@/api/protocol";
import type { Message, AnyMessageContent } from "@/types/message";
import type { EditorBlock } from "@/types/editor.types";
import type { ChatAttachment } from "@/config/chatInput";
import { useNodeStore } from "@/stores/node";

// Импортируем наши вынесенные утилиты
import { parseContent, withUrls } from "./parsers";
import { fileToContent, editorBlockToContent } from "./converters";

const PAGE_SIZE = 30;

export const useMessagesStore = defineStore("messages", () => {
  const messages = ref<Message[]>([]);
  const myDeviceId = ref<string | null>(null);
  const hasMore = ref<Record<string, boolean>>({});

  const sending = ref(0);
  const isSending = computed(() => sending.value > 0);

  // Продвинутый редактор
  const isEditorOpen = ref(false);
  const draftText = ref("");

  const openEditor = (initialText = "") => {
    draftText.value = initialText;
    isEditorOpen.value = true;
  };

  const closeEditor = () => {
    isEditorOpen.value = false;
  };

  /* ---------- Кто я ---------- */
  let mePromise: Promise<void> | null = null;
  const ensureMe = () =>
    (mePromise ??= api
      .request("app:me")
      .then((me) => {
        myDeviceId.value = me.deviceId;
      })
      .catch((e) => {
        mePromise = null;
        throw e;
      }));

  /* ---------- Преобразование данных сервера в сообщение UI ---------- */
  const toMessage = (raw: ServerMessage): Message => {
    const content = parseContent(raw.content);
    const isOwn = raw.senderId === myDeviceId.value;

    return {
      id: String(raw.id),
      chatId: raw.chatId,
      content: withUrls(content.blocks),
      timestamp: new Date(raw.createdAt ?? content.createdAt ?? Date.now()),
      isOwn,
      sender: isOwn ? undefined : raw.senderId,
    };
  };

  /** Добавляет/обновляет сообщения без дубликатов и сортирует по дате */
  const upsert = (list: Message[]) => {
    const byId = new Map(messages.value.map((m) => [m.id, m]));
    for (const m of list) byId.set(m.id, m);
    messages.value = [...byId.values()].sort(
      (a, b) => a.timestamp.getTime() - b.timestamp.getTime(),
    );
  };

  /* ---------- Загрузка истории ---------- */
  const loadedChats = new Set<string>();

  const fetchPage = async (chatId: string, offset: number) => {
    await ensureMe();
    const rows = await api.request("message:load", {
      chatId,
      limit: PAGE_SIZE,
      offset,
    });
    upsert(rows.map(toMessage));
    return rows.length;
  };

  const loadMessages = async (chatId?: string) => {
    const nodeStore = useNodeStore();
    const targetChatId = chatId || nodeStore.activeChatId || "hello";

    loadedChats.add(targetChatId);

    if (api.status.value !== "open") {
      await new Promise<void>((resolve) => {
        const unbind = api.onOpen(() => {
          unbind();
          resolve();
        });
      });
    }

    const count = await fetchPage(targetChatId, 0);
    hasMore.value[targetChatId] = count === PAGE_SIZE;
  };

  const loadOlder = async (chatId?: string) => {
    const nodeStore = useNodeStore();
    const targetChatId = chatId || nodeStore.activeChatId || "hello";

    if (hasMore.value[targetChatId] === false) return;
    const offset = messages.value.filter(
      (m) => m.chatId === targetChatId,
    ).length;
    const count = await fetchPage(targetChatId, offset);
    hasMore.value[targetChatId] = count === PAGE_SIZE;
  };

  /* ---------- Отправка ---------- */
  const withSending = async <T>(fn: () => Promise<T>): Promise<T> => {
    sending.value++;
    try {
      return await fn();
    } finally {
      sending.value--;
    }
  };

  const send = (blocks: AnyMessageContent[], chatId: string) =>
    api.request("message:send", { chatId, content: { blocks } });

  const sendFromEditor = (blocks: EditorBlock[], chatId?: string) =>
    withSending(async () => {
      const nodeStore = useNodeStore();
      const targetChatId = chatId || nodeStore.activeChatId || "hello";

      const parts = await Promise.all(blocks.map(editorBlockToContent));
      const content = parts.filter((p): p is AnyMessageContent => p !== null);
      if (!content.length) return;

      await send(content, targetChatId);
      draftText.value = "";
    });

  const sendFromChatInput = (
    payload: { text: string; attachments: ChatAttachment[] },
    chatId?: string,
  ) =>
    withSending(async () => {
      const nodeStore = useNodeStore();
      const targetChatId = chatId || nodeStore.activeChatId || "hello";
      const text = payload.text.trim();

      const attachments = await Promise.all(
        payload.attachments.map(
          async (att): Promise<AnyMessageContent | null> => {
            if (att.kind === "code" && att.code) {
              return {
                type: "code",
                language: att.code.language || "plaintext",
                fileName: att.title || "snippet.ts",
                code: att.code.content,
              };
            }
            if (att.kind === "todo" && att.todoList) {
              return {
                type: "checklist",
                title: att.title,
                items: att.todoList.map((item, idx) => ({
                  id: `${idx}-${Date.now()}`,
                  text: item.text,
                  isChecked: item.done,
                })),
              };
            }
            if (att.kind === "color" && att.color) {
              return { type: "color", value: att.color, label: att.title };
            }
            if (att.kind === "link" && att.url) {
              return {
                type: "text",
                text: `${att.title ? att.title + ": " : ""}${att.url}`,
              };
            }
            if (att.file) return fileToContent(att.file, att.title);
            return null;
          },
        ),
      );

      const content: AnyMessageContent[] = [
        ...(text ? [{ type: "text", text } as AnyMessageContent] : []),
        ...attachments.filter((a): a is AnyMessageContent => a !== null),
      ];
      if (!content.length) return;

      await send(content, targetChatId);
    });

  /* ---------- Правка и удаление ---------- */
  const editMessage = async (
    messageId: string,
    blocks: AnyMessageContent[],
  ) => {
    const old = messages.value.find((m) => m.id === messageId);
    await api.request("message:edit", {
      messageId,
      newContent: { blocks, createdAt: old?.timestamp.getTime() },
    });
  };

  const deleteMessage = (messageId: string, chatId?: string) => {
    const nodeStore = useNodeStore();
    const targetChatId = chatId || nodeStore.activeChatId || "hello";
    return api.request("message:delete", { messageId, chatId: targetChatId });
  };

  /* ---------- Подписка на сокет ---------- */
  let initialized = false;

  const init = () => {
    if (initialized) return;
    initialized = true;

    loadedChats.add("hello");

    api.on("message:new", async ({ message }) => {
      await ensureMe().catch(() => {});
      upsert([toMessage(message)]);
    });

    api.on("message:edited", ({ messageId, newContent }) => {
      const msg = messages.value.find((m) => m.id === String(messageId));
      if (msg) msg.content = withUrls(parseContent(newContent).blocks);
    });

    api.on("message:deleted", ({ messageId }) => {
      messages.value = messages.value.filter((m) => m.id !== String(messageId));
    });

    const resync = () =>
      Promise.all([...loadedChats].map((id) => fetchPage(id, 0))).catch((e) =>
        console.error("[messages] Не удалось синхронизировать историю:", e),
      );

    api.onOpen(resync);
    if (api.status.value === "open") void resync();
  };

  return {
    messages,
    myDeviceId,
    hasMore,
    isSending,
    isEditorOpen,
    draftText,
    openEditor,
    closeEditor,
    init,
    loadMessages,
    loadOlder,
    sendFromEditor,
    sendFromChatInput,
    editMessage,
    deleteMessage,
  };
});
