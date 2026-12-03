import 'server-only';

import { randomUUID } from 'node:crypto';

import { asc, desc, eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteEvent, siteTournamentCategory, tournamentsTournament as tournaments } from '../db/schema';
import type { User } from '../auth/session';
import { actingRole, audit, type Change } from '../audit/log';
import { localDateOf } from '../http/drf';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import { inferCategory, isSiteCategory, SITE_CATEGORY_LABEL, type SiteCategory } from './calendarModel';

/* «Календарь сайта» администратора федерации ✳ (03.12.2026, «ТЗ новый сайт» §9 «Админ-панель» и «Раздел
   соревнования»; SITE.md). Две вещи:

   - **События сайта** (`site_event`) — старты и сборы, которые платформа не проводит: международные турниры,
     УТС. Название, даты, место, регион (или страна), категория, ссылка, описание. Новое — черновик; гостю —
     только опубликованные.
   - **Категория сайта у турнира платформы** (`site_tournament_category`). Без записи категория выводится из
     названия (`inferCategory`); запись её перебивает, «Авто» — удаляет запись.

   Завёл, изменил, опубликовал, снял, удалил событие и сменил категорию турнира — строка журнала действий в той же
   транзакции (ACCESS.md «Журнал»). */

export type EventRow = typeof siteEvent.$inferSelect;

export class EventError extends Error {
  constructor(public readonly errors: Record<string, string[]>) {
    super(Object.values(errors)[0]?.[0] ?? 'Ошибка');
  }
}

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));
const isUrl = (v: string) => /^https?:\/\/\S+$/i.test(v);

type EventInput = Pick<EventRow, 'title' | 'startsOn' | 'endsOn' | 'place' | 'region' | 'category' | 'url' | 'description'>;

/** Поля формы → значения события; `partial` — правка: проверяется только присланное. */
export function cleanEvent(data: Record<string, unknown>, partial: boolean, current?: EventRow): Partial<EventInput> {
  const errors: Record<string, string[]> = {};
  const out: Partial<EventInput> = {};
  const has = (k: string) => k in data && data[k] !== undefined;
  const str = (k: string) => String(data[k] ?? '').trim();
  if (has('title') || !partial) {
    const title = str('title');
    if (!title) errors.title = ['Укажите название.'];
    else if (title.length > 500) errors.title = ['Название — не длиннее 500 знаков.'];
    else out.title = title;
  }
  if (has('starts_on') || !partial) {
    if (!isDay(data.starts_on)) errors.starts_on = ['Укажите дату начала.'];
    else out.startsOn = data.starts_on;
  }
  if (has('ends_on')) {
    if (data.ends_on === null || data.ends_on === '') out.endsOn = null;
    else if (!isDay(data.ends_on)) errors.ends_on = ['Дата окончания — не дата.'];
    else out.endsOn = data.ends_on;
  }
  const start = out.startsOn ?? current?.startsOn;
  const end = out.endsOn !== undefined ? out.endsOn : current?.endsOn;
  if (start && end && end < start && !errors.ends_on) errors.ends_on = ['Окончание раньше начала.'];
  for (const [key, col, max] of [['place', 'place', 200], ['region', 'region', 100]] as const) {
    if (has(key)) {
      const v = str(key);
      if (v.length > max) errors[key] = [`Не длиннее ${max} знаков.`];
      else out[col] = v;
    }
  }
  if (has('category') || !partial) {
    const c = data.category ?? 'international';
    if (!isSiteCategory(c)) errors.category = ['Неизвестная категория.'];
    else out.category = c;
  }
  if (has('url')) {
    const v = str('url');
    if (v && (!isUrl(v) || v.length > 500)) errors.url = ['Ссылка — адрес http(s).'];
    else out.url = v;
  }
  if (has('description')) out.description = str('description').slice(0, 5000);
  if (Object.keys(errors).length) throw new EventError(errors);
  return out;
}

const ddmmyyyy = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : null);
const object = (e: EventRow) => ({ type: 'site_event', id: e.id, label: e.title });
const role = (x: Exec, user: User) => actingRole(x, user, ['federation_admin']);
const now = () => new Date().toISOString();

export const eventWire = (e: EventRow) => ({
  id: e.id, title: e.title, starts_on: e.startsOn, ends_on: e.endsOn, place: e.place, region: e.region, category: e.category, url: e.url,
  description: e.description, is_published: e.isPublished, updated_at: e.updatedAt,
});

export const eventRow = async (x: Exec, id: string) =>
  /^[0-9a-f-]{36}$/i.test(id) ? ((await x.select().from(siteEvent).where(eq(siteEvent.id, id)))[0] ?? null) : null;

/** Все события, свежие по дате первыми. */
export const adminEvents = (x: Exec) => x.select().from(siteEvent).orderBy(desc(siteEvent.startsOn), asc(siteEvent.title));

export async function createEvent(x: Exec, user: User, data: Record<string, unknown>): Promise<EventRow> {
  const v = cleanEvent(data, false) as EventInput;
  const [row] = await x.insert(siteEvent).values({
    id: randomUUID(), title: v.title, startsOn: v.startsOn, endsOn: v.endsOn ?? null, place: v.place ?? '', region: v.region ?? '',
    category: v.category, url: v.url ?? '', description: v.description ?? '', isPublished: false,
  }).returning();
  await audit(x, { actor: user, role: await role(x, user), action: 'site_event_created', object: object(row), details: [{ label: 'Даты', before: null, after: [ddmmyyyy(row.startsOn), ddmmyyyy(row.endsOn)].filter(Boolean).join(' – ') }] });
  return row;
}

const LABELS: Record<string, string> = {
  title: 'Название', startsOn: 'Начало', endsOn: 'Окончание', place: 'Место', region: 'Регион', category: 'Категория', url: 'Ссылка', description: 'Описание',
};
const shown = (k: string, v: unknown) =>
  v === null || v === '' ? null : k === 'category' ? SITE_CATEGORY_LABEL[v as SiteCategory] ?? String(v) : k === 'startsOn' || k === 'endsOn' ? ddmmyyyy(v as string) : k === 'description' ? 'изменено' : String(v);

export async function updateEvent(x: Exec, user: User, row: EventRow, data: Record<string, unknown>): Promise<EventRow> {
  const v = cleanEvent(data, true, row);
  const changes: Change[] = (Object.keys(v) as (keyof EventInput)[])
    .filter((k) => (v[k] ?? null) !== (row[k] ?? null))
    .map((k) => ({ label: LABELS[k], before: k === 'description' ? null : shown(k, row[k]), after: shown(k, v[k]) }));
  if (!changes.length) return row;
  const [saved] = await x.update(siteEvent).set({ ...v, updatedAt: now() }).where(eq(siteEvent.id, row.id)).returning();
  await audit(x, { actor: user, role: await role(x, user), action: 'site_event_updated', object: object(saved), details: changes });
  return saved;
}

export async function setEventPublished(x: Exec, user: User, row: EventRow, on: boolean): Promise<EventRow> {
  if (row.isPublished === on) return row;
  const [saved] = await x.update(siteEvent).set({ isPublished: on, updatedAt: now() }).where(eq(siteEvent.id, row.id)).returning();
  await audit(x, { actor: user, role: await role(x, user), action: on ? 'site_event_published' : 'site_event_unpublished', object: object(saved) });
  return saved;
}

export async function deleteEvent(x: Exec, user: User, row: EventRow) {
  await x.delete(siteEvent).where(eq(siteEvent.id, row.id));
  await audit(x, { actor: user, role: await role(x, user), action: 'site_event_deleted', object: object(row), details: row.isPublished ? [{ label: 'Состояние', before: 'опубликовано', after: null }] : [] });
}

// ── Категория турнира платформы ─────────────────────────────────────

/** Турниры платформы для таблицы категорий: все, с отметкой «опубликован», свежие первыми. Название и даты —
 *  опубликованные, если публикация есть (как их видит гость). */
export async function adminTournamentCategories(x: Exec) {
  const all = await x.select().from(tournaments).orderBy(desc(tournaments.startsAt), asc(tournaments.name));
  const [published, set] = await Promise.all([latestOf(x, all.map((t) => t.id)), x.select().from(siteTournamentCategory)]);
  const chosen = new Map(set.map((r) => [r.tournamentId, r.category]));
  return all.map((live) => {
    const p = published.get(live.id);
    const t = p ? overlay(live, p.data as Snapshot) : live;
    const explicit = chosen.get(t.id);
    return {
      id: t.id, name: t.name, starts_on: localDateOf(t.startsAt), ends_on: t.endsAt, status: live.status, published: !!p,
      category: isSiteCategory(explicit) ? explicit : null, inferred: inferCategory(t.name, t.ageMax),
    };
  });
}

export class CategoryError extends Error {}

/** Категория турнира для сайта; `null` — «Авто» (запись удаляется). Та же категория — без изменений и журнала. */
export async function setTournamentCategory(x: Exec, user: User, tournamentId: string, category: unknown) {
  if (category !== null && !isSiteCategory(category)) throw new CategoryError('Неизвестная категория.');
  const [t] = /^[0-9a-f-]{36}$/i.test(tournamentId) ? await x.select().from(tournaments).where(eq(tournaments.id, tournamentId)) : [];
  if (!t) return null;
  const [cur] = await x.select().from(siteTournamentCategory).where(eq(siteTournamentCategory.tournamentId, t.id));
  const before = cur && isSiteCategory(cur.category) ? cur.category : null;
  if (before === category) return { tournament: t, category: before };
  if (category === null) await x.delete(siteTournamentCategory).where(eq(siteTournamentCategory.tournamentId, t.id));
  else await x.insert(siteTournamentCategory).values({ tournamentId: t.id, category }).onConflictDoUpdate({ target: siteTournamentCategory.tournamentId, set: { category } });
  const label = (c: SiteCategory | null) => (c ? SITE_CATEGORY_LABEL[c] : `авто (${SITE_CATEGORY_LABEL[inferCategory(t.name, t.ageMax)]})`);
  await audit(x, {
    actor: user, role: await role(x, user), action: 'site_tournament_category_set', object: { type: 'tournament', id: t.id, label: t.name },
    details: [{ label: 'Категория сайта', before: label(before), after: label(category as SiteCategory | null) }],
  });
  return { tournament: t, category: category as SiteCategory | null };
}
