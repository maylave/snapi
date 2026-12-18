import { assertStorageCapacity } from "../services/profileStorage.js";
import { db } from "../db/db.js";
import { messages } from "../db/sqema.js";
import { and, eq, max, sql } from "drizzle-orm";

function mapMessageV2(row: any) {
  if (!row) return null;

  // Распаковываем content, если SQLite вернул его в виде строки
  const content =
    typeof row.content === "string" ? JSON.parse(row.content) : row.content;

  return {
    id: `${row.deviceId}-${row.mid}`,
    chatId: row.nodeId,
    senderId: row.deviceId,
    content: row.content,
    createdAt: content?.createdAt || Date.now(),
  };
}

// Умный парсер, который ищет только последний дефис
function parseMessageId(fullId: string) {
  const idStr = String(fullId);
  const lastDashIndex = idStr.lastIndexOf("-");

  if (lastDashIndex === -1) {
    throw new Error(`Неверный формат ID сообщения: ${fullId}`);
  }

  return {
    deviceId: idStr.substring(0, lastDashIndex),
    midNum: Number(idStr.substring(lastDashIndex + 1)),
  };
}

export interface ChecklistChange {
  chatId: string;
  messageId: string;
  itemId: string;
  checked: boolean;
}

export interface ChecklistVersion { counter: number; actor: string }

export function validVersion(version: ChecklistVersion | undefined) {
  return !!version && Number.isSafeInteger(version.counter) && version.counter > 0 &&
    typeof version.actor === "string" && version.actor.length > 0 && version.actor.length <= 160;
}

function checklistItems(content: any) {
  return (Array.isArray(content?.blocks) ? content.blocks : []).flatMap((block: any) =>
    block?.type === "checklist" && (!block.style || block.style === "task") && Array.isArray(block.items) ? block.items : []);
}

function newer(version: ChecklistVersion, previous?: ChecklistVersion) {
  return !validVersion(previous) || version.counter > previous!.counter ||
    (version.counter === previous!.counter && version.actor > previous!.actor);
}

export function chatsReferencingFile(fileId: string): string[] {
  return db.selectDistinct({ chatId: messages.nodeId }).from(messages)
    .where(sql`exists (
      select 1 from json_each(
        case when json_type(${messages.content}) = 'text'
          then json_extract(${messages.content}, '$') else ${messages.content} end,
        '$.blocks'
      ) as block
      where block.type = 'object'
        and json_extract(case when block.type = 'object' then block.value end, '$.fileId') = ${fileId}
    )`).all().map(row => row.chatId);
}

export class MessageDbService {
  async createMessage(data: { chatId: string; senderId: string; content: {} }) {
    const latest = db.select({ maxMid: max(messages.mid) })
      .from(messages).where(eq(messages.deviceId, data.senderId)).get();
    const floor = db.get<{ mid: number }>(sql`SELECT mid FROM message_id_floor WHERE device_id = ${data.senderId}`);
    const nextMid = Math.max(latest?.maxMid ?? 0, floor?.mid ?? 0) + 1;
    assertStorageCapacity(Buffer.byteLength(JSON.stringify(data.content)));
    const [newMessage] = await db
      .insert(messages)
      .values({
        mid: nextMid,
        deviceId: data.senderId,
        nodeId: data.chatId,
        content: data.content,
      })
      .returning();

    if (!newMessage) throw new Error("Не удалось создать сообщение");
    return mapMessageV2(newMessage);
  }

  async deleteMessage(messageId: string) {
    const { deviceId, midNum } = parseMessageId(messageId);

    await db
      .delete(messages)
      .where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)));
  }

  async updateMessage(messageId: string, newContent: any) {
    const { deviceId, midNum } = parseMessageId(messageId);

    const [currentMsgRow] = await db
      .select()
      .from(messages)
      .where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)));

    if (!currentMsgRow) throw new Error("Сообщение не найдено");

    const updatedContent = {
      ...(typeof currentMsgRow.content === "string"
        ? JSON.parse(currentMsgRow.content)
        : (currentMsgRow.content as object)),
      ...newContent,
    };

    assertStorageCapacity(Buffer.byteLength(JSON.stringify(updatedContent)) -
      Buffer.byteLength(JSON.stringify(currentMsgRow.content)));
    const [updatedMessage] = await db
      .update(messages)
      .set({ content: updatedContent })
      .where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)))
      .returning();

    if (!updatedMessage) throw new Error("Ошибка обновления сообщения");

    return mapMessageV2(updatedMessage);
  }

  async getMessagesByChatId(chatId: string, limit: number, offset: number) {
    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.nodeId, chatId as string))
      .limit(limit)
      .offset(offset);

    // Возвращаем данные через mapMessageV2, сохраняя поле content с блоками
    return msgs.map(mapMessageV2);
  }

  async getMessageById(messageId: string) {
    const { deviceId, midNum } = parseMessageId(messageId);

    const [msg] = await db
      .select()
      .from(messages)
      .where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)));

    return mapMessageV2(msg);
  }

  changeChecklist(change: ChecklistChange, actor: string, remoteVersion?: ChecklistVersion) {
    const { deviceId, midNum } = parseMessageId(change.messageId);
    const where = and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId), eq(messages.nodeId, change.chatId));
    return db.transaction(tx => {
      const row = tx.select().from(messages).where(where).get();
      const content = typeof row?.content === "string" ? JSON.parse(row.content) : row?.content;
      const item = checklistItems(content).find((entry: any) => entry?.id === change.itemId);
      if (!item) return null;
      const version = remoteVersion ?? { counter: (item.version?.counter ?? 0) + 1, actor };
      if (!validVersion(version) || !newer(version, item.version)) return null;
      item.isChecked = change.checked;
      item.version = version;
      tx.update(messages).set({ content }).where(where).run();
      return { content, version };
    });
  }

  mergeChecklistHistory(message: any, incoming: any) {
    let result;
    for (const item of checklistItems(incoming)) {
      if (!validVersion(item?.version) || typeof item.isChecked !== "boolean" || typeof item.id !== "string") continue;
      const saved = this.changeChecklist({ chatId: message.chatId, messageId: message.id,
        itemId: item.id, checked: item.isChecked }, item.version.actor, item.version);
      if (saved) result = saved.content;
    }
    return result;
  }

  async saveRawMessage(messageObj: any) {
    const { deviceId, midNum } = parseMessageId(messageObj.id);

    if (db.select({ mid: messages.mid }).from(messages)
      .where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId))).get()) return false;
    assertStorageCapacity(Buffer.byteLength(JSON.stringify(messageObj.content)));
    const inserted = await db.insert(messages).values({
      mid: midNum,
      deviceId: deviceId,
      nodeId: messageObj.chatId as string,
      content: messageObj.content,
    }).onConflictDoNothing().returning({mid: messages.mid});
    return inserted.length > 0;
  }

  async markAsRead(messageIds: string[]) {
    if (!messageIds || !Array.isArray(messageIds)) return;

    for (const messageId of messageIds) {
      const { deviceId, midNum } = parseMessageId(messageId);

      const [currentMsgRow] = await db
        .select()
        .from(messages)
        .where(and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)));

      if (currentMsgRow) {
        const currentContent =
          typeof currentMsgRow.content === "string"
            ? JSON.parse(currentMsgRow.content)
            : (currentMsgRow.content as object);

        const updatedContent = {
          ...currentContent,
          status: "read",
        };

        await db
          .update(messages)
          .set({ content: updatedContent })
          .where(
            and(eq(messages.mid, midNum), eq(messages.deviceId, deviceId)),
          );
      }
    }
  }
}
