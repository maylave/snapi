import { defineConfig } from 'drizzle-kit'

export default defineConfig({
    schema: './src/db/sqema.ts', // Путь к схеме
    out: './drizzle',
    dialect: 'sqlite',
    dbCredentials: {
        url: 'sqlite.db' // Жестко указываем имя файла
    }
})