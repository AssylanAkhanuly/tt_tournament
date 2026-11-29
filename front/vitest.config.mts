import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Юниты/интеграция (Vitest + React Testing Library). E2E — отдельно, Playwright.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'], // e2e/ (Playwright) сюда не попадает
    // Серверная часть (src/server) — своим конфигом: Node, живой Postgres, файлы по очереди
    // (vitest.server.config.mts, `npm run test:server`).
    exclude: ['src/server/**', 'node_modules/**'],
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // Серверный код (src/server) помечен `server-only`; в тестах эта метка — пустой модуль.
      'server-only': fileURLToPath(new URL('./src/server/testing/server-only.ts', import.meta.url)),
    },
  },
});
