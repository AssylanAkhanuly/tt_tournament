import { defineConfig } from 'drizzle-kit';

/* Схема базы для серверной части на Next.js ✳ (29.11.2026, перенос с Django — MIGRATION.md).
   Пока Django жив, таблицы создают его миграции: схема здесь снимается с базы (`npm run db:pull`),
   а не наоборот. После переключения источником станет `src/server/db/schema.ts`. */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema.ts',
  out: './src/server/db/pulled',
  dbCredentials: { url: process.env.DATABASE_URL ?? 'postgres://tt@127.0.0.1:5434/tt' },
});
