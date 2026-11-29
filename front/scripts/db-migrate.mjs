/* Миграции схемы сервера Next ✳ (29.11.2026, MIGRATION.md).

   Файлы `src/server/db/migrations/NNNN_*.sql` применяются по порядку имени, каждый в своей
   транзакции, и записываются в таблицу `next_migrations` — второй раз не применяются. Пока Django жив,
   таблицы создают его миграции, а здесь только то, чего у Django нет (правила удаления ключей и т. п.);
   после переключения сюда переедет и вся схема.

   Запуск: `npm run db:migrate` (DATABASE_URL — из окружения или .env.local). */

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '..', 'src', 'server', 'db', 'migrations');

function envUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try {
    const line = readFileSync(path.join(here, '..', '.env.local'), 'utf8').split(/\r?\n/).find((l) => l.startsWith('DATABASE_URL='));
    return line?.slice('DATABASE_URL='.length).trim();
  } catch {
    return undefined;
  }
}

const url = envUrl();
if (!url) {
  console.error('DATABASE_URL не задан');
  process.exit(1);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query('CREATE TABLE IF NOT EXISTS next_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const done = new Set((await client.query('SELECT name FROM next_migrations')).rows.map((r) => r.name));
  // Снимок схемы (0000_baseline.sql) нужен только пустой базе. Где таблицы уже есть — их создал Django
  // (дев-база, прод до переключения), — снимок не выполняется, а отмечается применённым.
  const baseline = '0000_baseline.sql';
  if (!done.has(baseline)) {
    const exists = (await client.query("SELECT to_regclass('public.users_user') IS NOT NULL AS ok")).rows[0].ok;
    if (exists) {
      await client.query('INSERT INTO next_migrations (name) VALUES ($1)', [baseline]);
      done.add(baseline);
      console.log('отмечена (таблицы уже есть)', baseline);
    }
  }
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue;
    await client.query('BEGIN');
    try {
      await client.query(readFileSync(path.join(dir, file), 'utf8'));
      await client.query('INSERT INTO next_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log('применена', file);
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    }
  }
} finally {
  await client.end();
}
