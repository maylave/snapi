// drizzle.config.ts
import type { Config } from 'drizzle-kit'

export default {
  schema: './electron/db/schema.ts',
  out: './drizzle',
  dialect: 'sqlite',
  dbCredentials: {
    url: './electron/db/app.db', // или любой другой локальный путь для dev
  },
} satisfies Config
