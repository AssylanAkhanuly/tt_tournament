import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/* Тесты серверной части на Next ✳ (29.11.2026, MIGRATION.md): Node, а не jsdom, и настоящий Postgres —
   тестовая база `tt_test` локального кластера (TEST_DATABASE_URL). Файлы идут по очереди: база одна,
   и каждый тест чистит свои таблицы перед собой. Схема в ней — из миграций Django, пока он жив. */
export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['src/server/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'server-only': fileURLToPath(new URL('./src/server/testing/server-only.ts', import.meta.url)),
    },
  },
});
