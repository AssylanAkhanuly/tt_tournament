import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach } from 'vitest';

import { closeDatabase, db, useDatabase } from '../db/client';

/* Тестовая база ✳ (29.11.2026): `tt_test` локального кластера (npm run db:start). Перед каждым тестом
   названные таблицы очищаются целиком — тест видит только то, что завёл сам. */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://tt@127.0.0.1:5434/tt_test';

export function withTestDatabase(tables: string[]) {
  beforeAll(() => { useDatabase(TEST_DATABASE_URL); });
  beforeEach(async () => {
    await db().execute(sql.raw(`TRUNCATE ${tables.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`));
  });
  afterAll(async () => { await closeDatabase(); });
}
