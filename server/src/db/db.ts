import { drizzle } from 'drizzle-orm/better-sqlite3'
import Database from 'better-sqlite3'
import path from 'node:path'
import fs from 'node:fs'

import { activeProfileId, originalDb, profileDataDir } from './profileSession.js'

fs.mkdirSync(profileDataDir, { recursive: true })
export const databasePath = path.join(profileDataDir, 'local.db')
if (activeProfileId === 'legacy' && !fs.existsSync(databasePath) && fs.existsSync(originalDb)) {
  fs.copyFileSync(originalDb, databasePath)
}
const sqlite = new Database(databasePath)

// Автоматическая инициализация таблиц при первом старте
sqlite.exec(`
CREATE TABLE IF NOT EXISTS users_table (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL,
	account_id TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS nodes (
	id TEXT PRIMARY KEY,
	parent_id TEXT,
	type TEXT NOT NULL,
	name TEXT NOT NULL,
	metadata TEXT,
	CONSTRAINT fk_nodes_parent_id_nodes_id_fk FOREIGN KEY (parent_id) REFERENCES nodes(id)
);

CREATE TABLE IF NOT EXISTS group_chats (
  chat_id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  peers TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS message_id_floor (
	device_id TEXT PRIMARY KEY NOT NULL,
	mid INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
	mid INTEGER NOT NULL,
	device_id TEXT NOT NULL,
	node_id TEXT NOT NULL,
	content TEXT,
	CONSTRAINT messages_pk PRIMARY KEY(mid, device_id),
	CONSTRAINT fk_messages_node_id_nodes_id_fk FOREIGN KEY (node_id) REFERENCES nodes(id)
);

CREATE TABLE IF NOT EXISTS device_table (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	device_id TEXT NOT NULL UNIQUE,
	account_id TEXT NOT NULL,
	ip_address TEXT NOT NULL,
	type_device TEXT DEFAULT 'other' NOT NULL,
	status TEXT DEFAULT 'pending' NOT NULL,
	CONSTRAINT fk_device_table_account_id_users_table_account_id_fk FOREIGN KEY (account_id) REFERENCES users_table(account_id)
);

CREATE TABLE IF NOT EXISTS settings_chat_table (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	settings_json TEXT NOT NULL
);
`)

export const db = drizzle({ client: sqlite })
