import { sql } from 'drizzle-orm'
import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const deviceTypes = ['phone', 'pc', 'laptop', 'tablet', 'other'] as const
export type DeviceType = (typeof deviceTypes)[number]

export const syncStatuses = ['pending', 'allowed', 'blocked'] as const
export type SyncStatus = (typeof syncStatuses)[number]

export const chats = sqliteTable('chats', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  avatarUrl: text('avatar_url'),
})

export const messages = sqliteTable('messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  uid: text('uid')
    .notNull()
    .unique()
    .$defaultFn(() => crypto.randomUUID()),
  chatId: text('chat_id')
    .notNull()
    .references(() => chats.id, { onDelete: 'cascade' }),
  senderId: text('sender_id').notNull(),
  originDeviceId: text('origin_device_id'),
  textContent: text('text_content'),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const messageLabels = sqliteTable('message_labels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  messageId: integer('message_id')
    .notNull()
    .references(() => messages.id, { onDelete: 'cascade' }),
  labelType: text('label_type').notNull(), // 'important', 'favorite', 'idea'
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
})

export const messageBlocks = sqliteTable('message_blocks', {
  id: text('id').primaryKey(),
  messageId: integer('message_id')
    .notNull()
    .references(() => messages.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  type: text('type').notNull(),
  fileName: text('file_name'),
  fileUrl: text('file_url'),
  fileSize: text('file_size'),
  meta: text('meta', { mode: 'json' }).$type<Record<string, unknown>>(),
})

export const chatFolders = sqliteTable('chat_folders', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  parentId: text('parent_id'),
  icon: text('icon'),
  color: text('color'),
  expanded: integer('expanded', { mode: 'boolean' }).default(true),
  position: integer('position').notNull().default(0),
})

export const folderChats = sqliteTable(
  'folder_chats',
  {
    folderId: text('folder_id')
      .notNull()
      .references(() => chatFolders.id, { onDelete: 'cascade' }),
    chatId: text('chat_id')
      .notNull()
      .references(() => chats.id, { onDelete: 'cascade' }),
    position: integer('position').notNull().default(0),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.folderId, table.chatId] }),
  }),
)

export const devices = sqliteTable('devices', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  ipAddress: text('ip_address').notNull(),
  httpPort: integer('http_port').notNull().default(45454),
  type: text('type', { enum: deviceTypes }).notNull().default('other'),
  userId: text('user_id').notNull(),
  sendStatus: text('send_status', { enum: syncStatuses }).notNull().default('pending'),
  receiveStatus: text('receive_status', { enum: syncStatuses }).notNull().default('pending'),

  // --- НОВЫЕ ПОЛЯ ДЛЯ НАСТРОЕК СИНХРОНИЗАЦИИ ---

  // Режим: 'restricted' (с запросом) или 'full' (безлимит)
  syncMode: text('sync_mode').notNull().default('restricted'),

  // Максимальный размер файла в МБ (по умолчанию 20)
  maxFileSize: integer('max_file_size').notNull().default(20),

  // Флаг: разрешены ли ВСЕ чаты (true) или только выборочные (false)
  syncAllChats: integer('sync_all_chats', { mode: 'boolean' }).notNull().default(false),

  // Список разрешенных ID чатов (храним как строку через запятую или JSON, например: "chat_1,chat_2")
  allowedChats: text('allowed_chats').notNull().default(''),

  // Старые поля времени
  lastSeenAt: integer('last_seen_at', { mode: 'timestamp' }),
  lastSyncAt: integer('last_sync_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
})
export type Device = typeof devices.$inferSelect
export type Message = typeof messages.$inferSelect
export type Chat = typeof chats.$inferSelect
