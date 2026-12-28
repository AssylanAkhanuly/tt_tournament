import 'server-only';

import { randomUUID } from 'node:crypto';

import { asc, eq, sql } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';

import type { Exec } from '../db/client';
import type { User } from '../auth/session';
import { actingRole, audit, type ACTIONS, type Change } from '../audit/log';
import { SITE_ROLES } from '../users/admin';

/* Списки контента сайта с картинкой, порядком и публикацией ✳ (03.12.2026, «ТЗ новый сайт» §9 «управлять
   баннерами», «Руководство Федерации», «Раздел Партнёры»; SITE.md «Руководство, партнёры, баннер…»).

   Руководство, партнёры и баннеры устроены одинаково: строка с картинкой, место в порядке показа, черновик или
   опубликована. Правила одни — здесь, а у каждого вида свой модуль с полями (`leaders.ts`, `partners.ts`,
   `banners.ts`): новый такой же список — новый модуль, этот файл не трогается.

   - Новая строка — черновик и встаёт в конец порядка.
   - «Выше / ниже» меняет строку местами с соседом (у партнёров — с соседом той же категории) и перенумеровывает
     весь список подряд: так порядок не держится на совпадении чисел.
   - Опубликовал, снял, удалил — строка журнала действий (ACCESS.md «Журнал») в той же транзакции. */

export class ContentError extends Error {
  constructor(public readonly errors: Record<string, string[]>) {
    super(Object.values(errors)[0]?.[0] ?? 'Ошибка');
  }
}

export type ContentRow = { id: string; isPublished: boolean; updatedAt: string; createdAt: string };

type Action = keyof typeof ACTIONS;

export type Collection<Row extends ContentRow> = {
  /** Тип объекта в журнале (`site_leader`) и подпись ошибки «не найдено». */
  objectType: string;
  table: PgTable;
  columns: { id: PgColumn; order: PgColumn; createdAt: PgColumn };
  /** Поле порядка в строке (`sort` или `position`). */
  orderKey: keyof Row & string;
  /** Поле картинки в строке; значение — имя в хранилище или абсолютный адрес. */
  imageKey: keyof Row & string;
  /** Папка хранилища для загруженных картинок. */
  dir: string;
  /** Поля формы → значения строки; `partial` — правка, проверяется присланное. Ошибки — `ContentError`. */
  clean: (data: Record<string, unknown>, partial: boolean) => Partial<Row>;
  label: (row: Row) => string;
  /** Внутри чего действует порядок («выше / ниже»): у партнёров — категория. */
  group?: (row: Row) => string;
  actions: { published: Action; unpublished: Action; deleted: Action };
};

const now = () => new Date().toISOString();

/** Все строки по порядку показа. */
export async function listRows<Row extends ContentRow>(x: Exec, c: Collection<Row>): Promise<Row[]> {
  return (await x.select().from(c.table as never).orderBy(asc(c.columns.order), asc(c.columns.createdAt), asc(c.columns.id))) as Row[];
}

export async function getRow<Row extends ContentRow>(x: Exec, c: Collection<Row>, id: string): Promise<Row | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (((await x.select().from(c.table as never).where(eq(c.columns.id, id))) as Row[])[0] ?? null);
}

export async function createRow<Row extends ContentRow>(x: Exec, c: Collection<Row>, data: Record<string, unknown>): Promise<Row> {
  const values = c.clean(data, false);
  const [{ last }] = (await x.select({ last: sql<number>`coalesce(max(${c.columns.order}), -1)::int` }).from(c.table as never)) as { last: number }[];
  const [row] = (await x.insert(c.table as never).values({ id: randomUUID(), ...values, [c.orderKey]: last + 1, isPublished: false } as never).returning()) as Row[];
  return row;
}

export async function updateRow<Row extends ContentRow>(x: Exec, c: Collection<Row>, row: Row, data: Record<string, unknown>): Promise<Row> {
  const values = c.clean(data, true);
  if (!Object.keys(values).length) return row;
  const [saved] = (await x.update(c.table as never).set({ ...values, updatedAt: now() } as never).where(eq(c.columns.id, row.id)).returning()) as Row[];
  return saved;
}

const log = async <Row extends ContentRow>(x: Exec, c: Collection<Row>, user: User, action: Action, row: Row, details: Change[] = []) =>
  audit(x, { actor: user, role: await actingRole(x, user, SITE_ROLES), action, object: { type: c.objectType, id: row.id, label: c.label(row) }, details });

/** «Опубликовать» / «Снять». Повтор того же состояния — без изменений и без строки журнала. */
export async function publishRow<Row extends ContentRow>(x: Exec, c: Collection<Row>, user: User, row: Row, on: boolean): Promise<Row> {
  if (row.isPublished === on) return row;
  const [saved] = (await x.update(c.table as never).set({ isPublished: on, updatedAt: now() } as never).where(eq(c.columns.id, row.id)).returning()) as Row[];
  await log(x, c, user, on ? c.actions.published : c.actions.unpublished, saved);
  return saved;
}

export async function deleteRow<Row extends ContentRow>(x: Exec, c: Collection<Row>, user: User, row: Row) {
  await x.delete(c.table as never).where(eq(c.columns.id, row.id));
  await log(x, c, user, c.actions.deleted, row, row.isPublished ? [{ label: 'Состояние', before: 'опубликовано', after: null }] : []);
}

export async function setImage<Row extends ContentRow>(x: Exec, c: Collection<Row>, row: Row, image: string): Promise<Row> {
  const [saved] = (await x.update(c.table as never).set({ [c.imageKey]: image, updatedAt: now() } as never).where(eq(c.columns.id, row.id)).returning()) as Row[];
  return saved;
}

/** Сдвинуть на одно место (`-1` — выше, `1` — ниже) внутри своей группы; крайнюю — без изменений. */
export async function moveRow<Row extends ContentRow>(x: Exec, c: Collection<Row>, row: Row, delta: -1 | 1): Promise<Row[]> {
  const all = await listRows(x, c);
  const group = c.group ?? (() => '');
  const peers = all.filter((r) => group(r) === group(row));
  const i = peers.findIndex((r) => r.id === row.id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= peers.length) return all;
  // Меняем местами в общем списке и перенумеровываем всё подряд.
  const a = all.indexOf(peers[i]);
  const b = all.indexOf(peers[j]);
  [all[a], all[b]] = [all[b], all[a]];
  for (const [n, r] of all.entries()) {
    if ((r as Record<string, unknown>)[c.orderKey] !== n) {
      await x.update(c.table as never).set({ [c.orderKey]: n } as never).where(eq(c.columns.id, r.id));
      (r as Record<string, unknown>)[c.orderKey] = n;
    }
  }
  return all;
}

/** Картинка для страницы: загруженная — из хранилища (`/media/…`), перенесённая без файла — адрес старого сайта. */
/** Файл хранилища, адрес старого сайта или картинка из сборки (`/landing/…`). */
export const imageUrl = (name: string) => (!name ? null : /^(https?:\/)?\//.test(name) ? name : `/media/${name}`);

// ── Проверка полей ───────────────────────────────────────────────────

export type Errors = Record<string, string[]>;

/** Строка поля: обрезанная, не длиннее `max`; `required` — не пустая. Ошибка — в `errors[key]`. */
export function text(data: Record<string, unknown>, key: string, o: { max: number; required?: string; label: string }, errors: Errors): string | undefined {
  const v = String(data[key] ?? '').trim();
  if (o.required && !v) errors[key] = [o.required];
  else if (v.length > o.max) errors[key] = [`${o.label} — не длиннее ${o.max} знаков.`];
  else return v;
  return undefined;
}

/** Адрес ссылки: пусто, `http(s)://…` или (`internal`) путь сайта от корня `/…`. Иное (`javascript:` и т.п.) — ошибка. */
export function link(data: Record<string, unknown>, key: string, o: { internal?: boolean; label: string }, errors: Errors): string | undefined {
  const v = String(data[key] ?? '').trim();
  if (!v) return '';
  if (v.length > 500) errors[key] = [`${o.label} — не длиннее 500 знаков.`];
  else if (/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v) || (o.internal && /^\/(?!\/)\S*$/.test(v))) return v;
  else errors[key] = [o.internal ? 'Ссылка — адрес http(s)://… или раздел сайта /…' : 'Ссылка — адрес http(s)://…'];
  return undefined;
}

/** Собрать присланные поля: `has(k)` — поле пришло (или это заведение). */
export const fieldsOf = (data: Record<string, unknown>, partial: boolean) => (k: string) => !partial || (k in data && data[k] !== undefined);
