import { db } from "../db/db.js";
import { messages, nodes } from "../db/sqema.js";
import { and, eq, max } from "drizzle-orm";
type NodeUpdate = Partial<typeof nodes.$inferInsert>;
export class ChatDbService {
  async createNode(
    name: string,
    parentId: string,
    type: "folder" | "chat",
    metadata: Record<string, any>,
  ) {
    const [node] = await db
      .insert(nodes)
      .values({
        name,
        parentId,
        type,
        metadata,
      })
      .returning();
    return node;
  }
  async deleteChat(id: string) {
    await db.delete(nodes).where(eq(nodes.id, id));
  }
  async editChat(id: string, updates: NodeUpdate) {
    await db.update(nodes).set(updates).where(eq(nodes.id, id));
  }
  async dragChat(id: string, newParentId: string | null) {
    await db
      .update(nodes)
      .set({ parentId: newParentId })
      .where(eq(nodes.id, id));
  }
  async insertRawNode(nodeData: typeof nodes.$inferSelect) {
    await db.insert(nodes).values(nodeData).onConflictDoNothing();
  }
  async getAllNodes() {
    return await db.select().from(nodes);
  }
}
