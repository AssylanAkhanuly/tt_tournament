import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, desc, eq, inArray, max } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { clubsClubadmin, tournamentsPublication as publications, tournamentsTournamenttemplate as templates, usersRole, usersUser } from '../db/schema';
import type { User } from '../auth/session';
import { isoDateTime, nowMicro } from '../http/drf';
import type { Tournament } from './admission';
import { isSheetFormat } from './doubleElimPlan';

/* Публикация турнира ✳ (30.11.2026, решение владельца продукта: «турнир после заведения публикуется, у
   каждой публикации видны изменения»; выбраны «зрители видят последнюю опубликованную версию» и «в версии —
   сведения турнира»). TZ.md §4.3, ENGINE.md не затронут.

   - Турнир без публикаций — **черновик**: его видят только те, кто правит сведения (администратор и
     председатель ГСК, администратор клуба-организатора, главный судья турнира), и судьи — по ТЗ они подают
     заявки на судейство до публикации. Остальным (спортсмены, тренеры, гости, главная сайта) его нет.
   - «Опубликовать» снимает **снимок сведений** — поля ниже — и кладёт его версией N+1. Правка после
     публикации живёт в самом турнире, но зрители видят снимок последней версии, пока не опубликуют снова.
   - Заявки спортсменов и тренеров принимаются только у опубликованного турнира и проверяются по
     опубликованным условиям допуска, а не по черновику правки.
   - Состав, судьи, приём заявок, расписание и счёт в версию не входят: у них свой ход (приём — переключателем,
     расписание — «Отправить»). Возрастные категории протокола (отдельная таблица) — тоже нет. */

/** Поле ответа турнира → поле строки. Порядок — порядок строк в «Изменениях». Меняется состав — меняется и
 *  снимок миграции `0003_tournament_publication.sql` (версии, снятые раньше, читаются как есть). */
export const FIELDS = [
  ['name', 'name'], ['description', 'description'], ['starts_at', 'startsAt'], ['ends_at', 'endsAt'], ['region', 'region'], ['city', 'city'],
  ['venue', 'venue'], ['format', 'format'], ['group_size', 'groupSize'], ['pool_count', 'poolCount'], ['pool_advance', 'poolAdvance'],
  ['final_format', 'finalFormat'], ['lower_final', 'lowerFinal'], ['play_places', 'playPlaces'], ['no_third_place_match', 'noThirdPlaceMatch'], ['games_to_win', 'gamesToWin'], ['level', 'level'], ['division', 'division'],
  ['discipline', 'discipline'], ['is_rating', 'isRating'], ['template_id', 'templateId'], ['category', 'category'], ['sex', 'sex'], ['age_min', 'ageMin'],
  ['age_max', 'ageMax'], ['rating_min', 'ratingMin'], ['rating_max', 'ratingMax'], ['applicant_kinds', 'applicantKinds'],
  ['participant_limit', 'participantLimit'], ['region_quota', 'regionQuota'], ['annual_fee_required', 'annualFeeRequired'], ['documents_required', 'documentsRequired'],
] as const satisfies readonly (readonly [string, keyof Tournament])[];

export type Snapshot = Record<string, unknown>;
export type Change = { field: string; before: unknown; after: unknown };
export class PublicationError extends Error {}

/** Время начала — ISO в UTC: строка из базы и строка из снимка должны совпадать посимвольно. */
const startIso = (v: string | null) => (v === null ? null : new Date(isoDateTime(v)!).toISOString());

/** Что значило отсутствие поля в снимке: до ✳ 30.12.2026 все турниры были одиночными. */
const DEFAULTS: Snapshot = { discipline: 'singles', pool_count: 4, pool_advance: 4, final_format: 'double_elimination', play_places: true };

/** Настройки, которых у этой системы нет ✳ (30.12.2026), в «Изменениях» не показываются. */
const idle = (key: string, format: unknown) =>
  (['pool_count', 'pool_advance', 'final_format', 'lower_final'].includes(key) && format !== 'pools' && format !== 'group_playoff')
  || (['play_places', 'no_third_place_match'].includes(key) && !isSheetFormat(format as string) && format !== 'group_playoff');

export function snapshotOf(t: Tournament): Snapshot {
  const out: Snapshot = {};
  for (const [key, col] of FIELDS) out[key] = col === 'startsAt' ? startIso(t.startsAt) : (t[col] ?? null);
  return out;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Что поменялось от `before` к `after`; у первой публикации `before` нет — в списке всё непустое. */
export function changesBetween(before: Snapshot | null, after: Snapshot): Change[] {
  const empty = (v: unknown) => v === null || v === '' || (Array.isArray(v) && !v.length);
  return FIELDS.map(([key]) => key).filter((k) => !idle(k, after.format))
    // Поля, которых в старом снимке нет (`annual_fee_required` ✳ 08.12.2026, `documents_required` ✳ 09.12.2026), не меняются, пока пусты: иначе каждый
    // опубликованный турнир разом стал бы «изменённым».
    .filter((k) => (before ? (k in before ? !same(before[k], after[k]) : !empty(after[k] ?? null) && after[k] !== false && after[k] !== DEFAULTS[k]) : !empty(after[k])))
    .map((k) => ({ field: k, before: before ? (before[k] ?? null) : null, after: after[k] ?? null }));
}

/** Строка турнира с полями опубликованного снимка (поля, которых в снимке нет, — живые). */
export function overlay(t: Tournament, snap: Snapshot): Tournament {
  const out = { ...t } as Record<string, unknown>;
  for (const [key, col] of FIELDS) if (key in snap) out[col] = snap[key];
  return out as Tournament;
}

export type Publication = typeof publications.$inferSelect;

/** Последняя публикация каждого турнира из списка. */
export async function latestOf(x: Exec, ids: string[]): Promise<Map<string, Publication>> {
  if (!ids.length) return new Map();
  const top = x.select({ id: publications.tournamentId, n: max(publications.number).as('n') }).from(publications)
    .where(inArray(publications.tournamentId, ids)).groupBy(publications.tournamentId).as('top');
  const rows = await x.select({ p: publications }).from(publications)
    .innerJoin(top, and(eq(top.id, publications.tournamentId), eq(top.n, publications.number)));
  return new Map(rows.map(({ p }) => [p.tournamentId, p]));
}

/** Кто что видит: федерация (председатель ГСК, администратор) — черновики; правящие — живые сведения опубликованного;
 *  остальные — последнюю публикацию. */
export async function accessOf(x: Exec, user: User | null) {
  if (!user) return { edits: () => false, seesDrafts: () => false, federation: false };
  const roles = await x.select({ kind: usersRole.kind, scope: usersRole.scope, scopeId: usersRole.scopeId }).from(usersRole).where(eq(usersRole.userId, user.id));
  const clubs = new Set((await x.select({ c: clubsClubadmin.clubId }).from(clubsClubadmin).where(eq(clubsClubadmin.userId, user.id))).map((r) => r.c));
  const federation = user.isStaff || roles.some((r) => r.kind === 'gsk_chairman' || r.kind === 'federation_admin');
  const chiefOf = new Set(roles.filter((r) => r.kind === 'chief_referee' && r.scope === 'tournament').map((r) => r.scopeId));
  const edits = (t: Tournament) => federation || (!!t.clubId && clubs.has(t.clubId)) || chiefOf.has(t.eventId ?? t.id);
  // `federation` — может отменить и перенести турнир (TZ.md §4.3, `cancellation.ts`).
  // Черновик — только федерации ✳ (09.12.2026, решение владельца продукта: «никто, кроме ГСК и администратора, не видит
  // черновиков»; до того — всем правящим, 08.12.2026): администратор клуба и главный судья видят свой турнир с первой
  // публикации, судьи и наблюдатели (роли 3–4) — тоже.
  const seesDrafts = (t: Tournament) => federation && !!t;
  return { edits, seesDrafts, federation };
}

/** Чьими глазами отвечать ✳ (27.12.2026, просьба владельца продукта: «судьи не видят неопубликованного»): `?published=1`
 *  просит опубликованную версию — как зрителю, даже если учётка умеет править (главный судья, администратор в кабинете
 *  судьи): без черновиков, без отметки «есть изменения» и с последней публикацией вместо живых сведений. */
export const viewerOf = (request: Request, user: User | null) => (new URL(request.url).searchParams.get('published') === '1' ? null : user);

/** Турниры, которые человек видит: черновики — только федерации. */
export async function visible(x: Exec, user: User | null, rows: Tournament[]) {
  const [access, latest] = await Promise.all([accessOf(x, user), latestOf(x, rows.map((t) => t.id))]);
  return rows.filter((t) => latest.has(t.id) || access.seesDrafts(t));
}

/** Опубликованная версия турнира для проверки заявок; черновик — ошибка. */
export async function publishedRow(x: Exec, t: Tournament): Promise<Tournament> {
  const p = (await latestOf(x, [t.id])).get(t.id);
  if (!p) throw new PublicationError('Турнир ещё не опубликован — заявки не принимаются.');
  return overlay(t, p.data as Snapshot);
}

/** «Опубликовать»: снимок сведений версией N+1. Без изменений после прошлой публикации — отказ. */
export async function publish(x: Exec, t: Tournament, by: User, noteIn: unknown): Promise<Publication> {
  const note = String(noteIn ?? '').trim().slice(0, 500);
  return x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const last = (await tx.select().from(publications).where(eq(publications.tournamentId, t.id)).orderBy(desc(publications.number)).limit(1).for('update'))[0];
    const snap = snapshotOf(t);
    if (last && !changesBetween(last.data as Snapshot, snap).length) throw new PublicationError('После прошлой публикации сведения не менялись.');
    const [p] = await tx.insert(publications).values({
      id: randomUUID(), tournamentId: t.id, number: (last?.number ?? 0) + 1, data: snap, note, publishedById: by.id, publishedAt: nowMicro(),
    }).returning();
    return p;
  });
}

/** Версия N+1 из прошлой с заменой только полей `keys` на живые ✳ (30.11.2026): перенос турнира меняет даты
 *  сразу и для зрителей, а прочая неопубликованная правка остаётся неопубликованной. Черновику — `null`. */
export async function publishFields(x: Exec, t: Tournament, by: User, keys: string[], note: string): Promise<Publication | null> {
  const last = (await x.select().from(publications).where(eq(publications.tournamentId, t.id)).orderBy(desc(publications.number)).limit(1).for('update'))[0];
  if (!last) return null;
  const live = snapshotOf(t);
  const snap: Snapshot = { ...(last.data as Snapshot) };
  for (const k of keys) snap[k] = live[k];
  const [p] = await x.insert(publications).values({
    id: randomUUID(), tournamentId: t.id, number: last.number + 1, data: snap, note: note.slice(0, 500), publishedById: by.id, publishedAt: nowMicro(),
  }).returning();
  return p;
}

/** Сразу опубликованный турнир — без черновика: сыгранный турнир, внесённый протоколом в рейтинг, и засевы
 *  показа. Версия 1 от имени того, кто завёл (или без автора). */
export async function publishAtOnce(x: Exec, t: Tournament, byId: string | null) {
  await x.insert(publications).values({ id: randomUUID(), tournamentId: t.id, number: 1, data: snapshotOf(t), note: '', publishedById: byId, publishedAt: nowMicro() });
}

/** Шаблон (вид соревнования) в изменениях — названием, а не номером. */
async function namedTemplates(x: Exec, changes: Change[][]) {
  const ids = changes.flat().filter((c) => c.field === 'template_id').flatMap((c) => [c.before, c.after]).filter((v): v is number => typeof v === 'number');
  const rows = ids.length ? await x.select({ id: templates.id, name: templates.name }).from(templates).where(inArray(templates.id, ids)) : [];
  const name = new Map(rows.map((r) => [r.id, r.name]));
  return (list: Change[]) => list.map((c) => (c.field === 'template_id'
    ? { field: 'template', before: c.before === null ? null : name.get(c.before as number) ?? null, after: c.after === null ? null : name.get(c.after as number) ?? null }
    : c));
}

/** Неопубликованное в календаре ✳ (30.11.2026, решение владельца продукта: «публикация — в календаре, а не у
 *  каждого турнира; неопубликованные правки видны цветом»): турниры, которые человек правит, — черновики и
 *  опубликованные с правкой после последней версии; отменённые — нет. Изменения — как в истории турнира. */
export async function pendingFor(x: Exec, user: User, rows: Tournament[]) {
  const [access, latest] = await Promise.all([accessOf(x, user), latestOf(x, rows.map((t) => t.id))]);
  const out: { t: Tournament; draft: boolean; changes: Change[] }[] = [];
  for (const t of rows) {
    if (t.status === 'cancelled' || !access.edits(t)) continue;
    const p = latest.get(t.id);
    const changes = changesBetween(p ? (p.data as Snapshot) : null, snapshotOf(t));
    if (!p || changes.length) out.push({ t, draft: !p, changes });
  }
  const named = await namedTemplates(x, out.map((o) => o.changes));
  return out.map((o) => ({ ...o, changes: named(o.changes) }));
}

/** История публикаций, новые первыми; правящему — ещё неопубликованные изменения (`pending`). */
export async function history(x: Exec, t: Tournament, editor: boolean) {
  const rows = await x.select({ p: publications, by: usersUser.name }).from(publications).leftJoin(usersUser, eq(usersUser.id, publications.publishedById))
    .where(eq(publications.tournamentId, t.id)).orderBy(publications.number);
  const lists = rows.map(({ p }, i) => changesBetween(i ? (rows[i - 1].p.data as Snapshot) : null, p.data as Snapshot));
  const last = rows.length ? (rows[rows.length - 1].p.data as Snapshot) : null;
  const pending = editor ? changesBetween(last, snapshotOf(t)) : null;
  const named = await namedTemplates(x, [...lists, pending ?? []]);
  return {
    draft: !rows.length,
    pending: pending ? named(pending) : null,
    versions: rows.map(({ p, by }, i) => ({
      version: p.number, published_at: isoDateTime(p.publishedAt), published_by: by ?? null, note: p.note, first: i === 0, changes: named(lists[i]),
    })).reverse(),
  };
}
