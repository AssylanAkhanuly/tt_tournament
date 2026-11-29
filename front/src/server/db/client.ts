import 'server-only';

import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import * as schema from './schema';

/* Подключение к базе ✳ (29.11.2026). Один пул на процесс: в `next dev` модуль пересобирается при каждой
   правке, поэтому пул держим на globalThis, иначе соединения копились бы до отказа сервера. */

export type Db = NodePgDatabase<typeof schema>;

/** База или открытая транзакция: правила пишутся один раз и работают внутри чужой транзакции
 *  (как вложенный `transaction.atomic` Django — точкой сохранения). */
export type Exec = Omit<Db, '$client'>;

const g = globalThis as unknown as { ttPool?: Pool; ttDb?: Db };

/** Есть ли у серверной части Next своя база. Нет — перенесённые ручки отдают запрос Django
 *  (`forward`), и выкладка кода ничего не ломает, пока база не подключена. */
export const hasDatabase = () => Boolean(process.env.DATABASE_URL);

export function db(): Db {
  if (!g.ttDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    g.ttPool = new Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX ?? 10) });
    g.ttDb = drizzle(g.ttPool, { schema });
  }
  return g.ttDb;
}

/** Для тестов: своя база и закрытие пула после прогона. */
export function useDatabase(url: string): Db {
  process.env.DATABASE_URL = url;
  return db();
}

export async function closeDatabase() {
  await g.ttPool?.end();
  g.ttPool = undefined;
  g.ttDb = undefined;
}
