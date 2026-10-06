// electron/db/db.ts
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { app } from 'electron'
import fs from 'fs' // Добавлен импорт fs
import path from 'path'
import * as schema from './schema'

// 1. ГАРАНТИРУЕМ СУЩЕСТВОВАНИЕ ПАПКИ
const dbDir = app.getPath('userData')
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true })
  console.log('[DB] Создана директория для базы данных:', dbDir)
}

const dbPath = path.join(dbDir, 'app.db')
console.log('[DB] Путь к базе данных:', dbPath)

// better-sqlite3 автоматически создаст файл app.db, если его нет
const sqlite = new Database(dbPath)
sqlite.pragma('journal_mode = WAL')

// 2. ПРИНУДИТЕЛЬНОЕ СОЗДАНИЕ ВСЕХ БАЗОВЫХ ТАБЛИЦ ИЗ schema.ts
// Это сработает как надежный фоллбэк, если папка с миграциями Drizzle
// не попадет в production-сборку Electron или будет удалена.
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS chats (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    avatar_url TEXT
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uid TEXT NOT NULL UNIQUE,
    chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL,
    origin_device_id TEXT,
    text_content TEXT,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    updated_at INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS message_labels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    label_type TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS message_blocks (
    id TEXT PRIMARY KEY,
    message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    type TEXT NOT NULL,
    file_name TEXT,
    file_url TEXT,
    file_size TEXT,
    meta TEXT
  );

  CREATE TABLE IF NOT EXISTS chat_folders (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    parent_id TEXT,
    icon TEXT,
    color TEXT,
    expanded INTEGER DEFAULT 1,
    position INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS folder_chats (
    folder_id TEXT NOT NULL REFERENCES chat_folders(id) ON DELETE CASCADE,
    chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (folder_id, chat_id)
  );

  CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    http_port INTEGER NOT NULL DEFAULT 45454,
    type TEXT NOT NULL DEFAULT 'other',
    user_id TEXT NOT NULL,
    send_status TEXT NOT NULL DEFAULT 'pending',
    receive_status TEXT NOT NULL DEFAULT 'pending',
    sync_mode TEXT NOT NULL DEFAULT 'restricted',
    max_file_size INTEGER NOT NULL DEFAULT 20,
    sync_all_chats INTEGER NOT NULL DEFAULT 0,
    allowed_chats TEXT NOT NULL DEFAULT '',
    last_seen_at INTEGER,
    last_sync_at INTEGER,
    created_at INTEGER NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at INTEGER NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`)

export const db = drizzle(sqlite, { schema })

// 🛡️ БЕЗОПАСНОЕ ДОБАВЛЕНИЕ КОЛОНОК БЕЗ УДАЛЕНИЯ БД
const ensureColumns = () => {
  const columnsToAdd = [
    "ALTER TABLE devices ADD COLUMN sync_mode TEXT NOT NULL DEFAULT 'restricted';",
    'ALTER TABLE devices ADD COLUMN max_file_size INTEGER NOT NULL DEFAULT 20;',
    'ALTER TABLE devices ADD COLUMN sync_all_chats INTEGER NOT NULL DEFAULT 0;',
    "ALTER TABLE devices ADD COLUMN allowed_chats TEXT NOT NULL DEFAULT '';",
  ]

  for (const sql of columnsToAdd) {
    try {
      sqlite.exec(sql)
    } catch (e) {
      // Ошибка игнорируется, так как колонка уже существует
    }
  }
  console.log('[DB] Проверка и обновление полей устройств завершены')
}

export function runMigrations() {
  const migrationsFolder = path.join(app.getAppPath(), 'drizzle')
  console.log('[DB] Папка миграций:', migrationsFolder)

  try {
    // Сначала гарантируем наличие колонок на случай рассинхрона миграций
    ensureColumns()

    // Если папка миграций существует — накатываем их. Если нет (например, в проде),
    // приложение всё равно будет работать благодаря sqlite.exec выше.
    if (fs.existsSync(migrationsFolder)) {
      migrate(db, { migrationsFolder })
      console.log('[DB] Миграции применены успешно')
    } else {
      console.log('[DB] Папка миграций не найдена, используются базовые таблицы')
    }
  } catch (error) {
    console.error('[DB] ОШИБКА миграции:', error)
    throw error
  }
}

// 🚀 ВЫЗЫВАЕМ МИГРАЦИИ СРАЗУ ПРИ ИМПОРТЕ ФАЙЛА БД
try {
  runMigrations()
} catch (e) {
  console.error('[DB] Не удалось применить миграции при старте:', e)
}
