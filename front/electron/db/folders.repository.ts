import { and, eq } from 'drizzle-orm'
import { db } from './db'
import { chatFolders, folderChats } from './schema'

class FoldersRepository {
  getAll() {
    return db.select().from(chatFolders).all()
  }

  getById(id: string) {
    return db.select().from(chatFolders).where(eq(chatFolders.id, id)).get()
  }

  create(input: { id: string; name: string; parentId?: string; icon?: string; color?: string }) {
    const [folder] = db
      .insert(chatFolders)
      .values({
        id: input.id,
        name: input.name,
        parentId: input.parentId ?? null,
        icon: input.icon ?? null,
        color: input.color ?? null,
      })
      .returning()
      .all()

    return folder
  }

  rename(id: string, name: string) {
    const [folder] = db
      .update(chatFolders)
      .set({
        name,
      })
      .where(eq(chatFolders.id, id))
      .returning()
      .all()

    return folder
  }

  delete(id: string) {
    // Сначала получаем все подпапки для рекурсивного удаления
    const allSubfolders = this.getAllSubfolderIds(id)
    const foldersToDelete = [id, ...allSubfolders]

    db.transaction((tx) => {
      // 1. Удаляем связи чатов со всеми папками (основной и подпапками)
      for (const folderId of foldersToDelete) {
        tx.delete(folderChats).where(eq(folderChats.folderId, folderId)).run()
      }

      // 2. Удаляем все папки (основную и подпапки)
      for (const folderId of foldersToDelete) {
        tx.delete(chatFolders).where(eq(chatFolders.id, folderId)).run()
      }
    })

    return true
  }

  // Вспомогательный метод для получения всех ID подпапок рекурсивно
  private getAllSubfolderIds(parentId: string): string[] {
    const directChildren = db
      .select({ id: chatFolders.id })
      .from(chatFolders)
      .where(eq(chatFolders.parentId, parentId))
      .all()

    let allIds: string[] = directChildren.map((child) => child.id)

    // Рекурсивно получаем подпапки для каждого ребенка
    for (const child of directChildren) {
      const subIds = this.getAllSubfolderIds(child.id)
      allIds = [...allIds, ...subIds]
    }

    return allIds
  }

  toggleExpanded(id: string) {
    const folder = this.getById(id)

    if (!folder) return

    db.update(chatFolders)
      .set({
        expanded: !folder.expanded,
      })
      .where(eq(chatFolders.id, id))
      .run()
  }

  addChat(folderId: string, chatId: string, position = 0) {
    db.insert(folderChats)
      .values({
        folderId,
        chatId,
        position,
      })
      .onConflictDoNothing({
        target: [folderChats.folderId, folderChats.chatId],
      })
      .run()
  }

  removeChat(folderId: string, chatId: string) {
    db.delete(folderChats)
      .where(and(eq(folderChats.folderId, folderId), eq(folderChats.chatId, chatId)))
      .run()
  }

  getChats(folderId: string) {
    return db.select().from(folderChats).where(eq(folderChats.folderId, folderId)).all()
  }
}

export const foldersRepository = new FoldersRepository()
