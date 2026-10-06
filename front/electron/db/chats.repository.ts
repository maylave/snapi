import { eq, like } from 'drizzle-orm'
import { db } from './db'
import { chats } from './schema'

import type { Chat } from '../../src/types/message'

class ChatsRepository {
  getAll(): Chat[] {
    return db
      .select()
      .from(chats)
      .all()
      .map((row) => this.toChat(row))
  }

  getById(id: string): Chat | undefined {
    const row = db.select().from(chats).where(eq(chats.id, id)).get()

    return row ? this.toChat(row) : undefined
  }

  create(input: { id: string; title: string; avatar?: string }): Chat {
    const [row] = db
      .insert(chats)
      .values({
        id: input.id,
        title: input.title,
        avatarUrl: input.avatar ?? null,
      })
      .returning()
      .all()

    if (!row) {
      throw new Error('Chat creation failed')
    }

    return this.toChat(row)
  }

  rename(id: string, title: string): Chat | undefined {
    const [row] = db
      .update(chats)
      .set({
        title,
      })
      .where(eq(chats.id, id))
      .returning()
      .all()

    return row ? this.toChat(row) : undefined
  }

  delete(id: string) {
    db.delete(chats).where(eq(chats.id, id)).run()
  }

  search(query: string): Chat[] {
    return db
      .select()
      .from(chats)
      .where(like(chats.title, `%${query}%`))
      .all()
      .map((row) => this.toChat(row))
  }

  private toChat(row: typeof chats.$inferSelect): Chat {
    return {
      id: row.id,
      title: row.title,
      avatar: row.avatarUrl ?? undefined,
    }
  }
}

export const chatsRepository = new ChatsRepository()
