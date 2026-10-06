import { drizzle } from 'drizzle-orm/better-sqlite3'
import Database from 'better-sqlite3'

// Жестко указываем файл local.db
const sqlite = new Database('local.db')

export const db = drizzle({ client: sqlite })
