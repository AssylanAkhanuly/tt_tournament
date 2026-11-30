import 'server-only';

import { and, asc, count, desc, eq, gt, gte, ilike, isNotNull, isNull, notInArray, or, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { db, type Exec } from '../db/client';
import {
  ratingRatingentry as entries, ratingRatingparams, ratingRatingprofile as profiles, tournamentsTournament as tournaments,
  tournamentsTournamentparticipant as participants, usersUser as users,
} from '../db/schema';
import { denied, GSK_MESSAGE, hasRole, isGskChairman, withUser, type User } from '../auth/session';
import { workbook, XLSX_TYPE } from '../files/xlsx';
import { actingRole, audit } from '../audit/log';
import { bool, choice, decimal, fields, int, text } from '../http/fields';
import { isoUtc, isUuid, json, localDateOf, localToday, nowMicro, readData } from '../http/drf';
import { anyCategory, parseDate } from './ages';
import { insights, overrideParams, snake } from './calibration';
import { num } from './decimal';
import * as engine from './engine';
import * as manual from './manual';
import { activeParams, paramsWire, toEngine } from './params';
import { ATHLETE_REGIONS } from './regions';
import * as services from './services';
import { entryWire, profileWire } from './wire';

/* Ручки `/api/rating/` ✳ (перенос back/rating/views.py, 29.11.2026). Рейтинг открыт без входа (ТЗ §3):
   лист и карточка публичны. Править — председатель ГСК (п. 8.3, 22) и администратор федерации. */

const PAGE_SIZE_MAX = 500;
const PAGE_SIZE_DEFAULT = 100;

const bad = (detail: string) => json({ detail }, { status: 400 });
const missing = (detail = 'Турнир не найден') => json({ detail }, { status: 404 });
const intParam = (v: string | null, fallback: number) => (v === null ? fallback : /^\s*[-+]?\d+\s*$/.test(v) ? Number(v) : NaN);

/** Ручка председателя ГСК (или администратора федерации). */
const chairman = <C>(handler: (request: Request, context: C, user: User) => Promise<Response>) =>
  withUser<C>(async (request, context, user) => ((await isGskChairman(user)) ? handler(request, context, user!) : denied(user, GSK_MESSAGE)));

// ── Лист ─────────────────────────────────────────────────────────────

/** Порядок из `sort=колонка` / `sort=-колонка`: вторым всегда имя, последним — id (полный порядок, иначе
 *  у равных строки менялись бы местами между страницами). Чужая колонка — по убыванию значения. */
function order(params: URLSearchParams): SQL[] {
  const raw = (params.get('sort') ?? '').trim();
  const isDesc = raw.startsWith('-');
  const key = isDesc ? raw.slice(1) : raw;
  const first: Record<string, typeof profiles.value | typeof users.name | typeof profiles.birthYear | typeof profiles.region> = {
    value: profiles.value, name: users.name, birth_year: profiles.birthYear, region: profiles.region,
  };
  const col = first[key];
  if (!col) return [desc(profiles.value), asc(users.name), asc(profiles.id)];
  const head = isDesc ? desc(col) : asc(col);
  return key === 'name' ? [head, asc(profiles.id)] : [head, asc(users.name), asc(profiles.id)];
}

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;

/** Пол, регион, статус, поиск, возраст. По умолчанию лист активный (п. 18.2). Удалённых нет. */
function filters(params: URLSearchParams): SQL[] {
  const where: SQL[] = [isNull(profiles.removedAt)];
  const sex = params.get('sex');
  if (sex) where.push(eq(profiles.sex, sex));
  const region = params.get('region');
  if (region) where.push(ilike(profiles.region, like(region)));
  const state = params.get('status');
  if (state) where.push(eq(profiles.status, state));
  else if (params.get('all') !== '1') where.push(notInArray(profiles.status, [engine.STATUS_INACTIVE, engine.STATUS_VOID]));
  const q = params.get('q');
  if (q) where.push(or(ilike(users.name, like(q)), ilike(profiles.region, like(q)))!);
  const age = params.get('age');
  if (age) {
    const year = new Date().getFullYear();
    const step = [['U11', 10], ['U13', 12], ['U15', 14], ['U17', 16], ['U19', 18], ['U21', 20]].find(([n]) => n === age.toUpperCase());
    if (step) where.push(gte(profiles.birthYear, year - (step[1] as number)), isNotNull(profiles.birthYear));
  }
  return where;
}

export const listRoute = async (request: Request) => {
  const params = new URL(request.url).searchParams;
  const where = and(...filters(params));
  let size = intParam(params.get('page_size'), PAGE_SIZE_DEFAULT);
  let page = intParam(params.get('page'), 1);
  if (Number.isNaN(size) || Number.isNaN(page)) [size, page] = [PAGE_SIZE_DEFAULT, 1];
  size = Math.max(1, Math.min(size, PAGE_SIZE_MAX));
  page = Math.max(1, page);
  const x = db();
  const [{ n }] = await x.select({ n: count() }).from(profiles).innerJoin(users, eq(users.id, profiles.userId)).where(where);
  const rows = await x.select({ p: profiles, name: users.name }).from(profiles).innerJoin(users, eq(users.id, profiles.userId))
    .where(where).orderBy(...order(params)).limit(size).offset((page - 1) * size);
  const [latest] = await x.select({ at: profiles.updatedAt }).from(profiles).innerJoin(users, eq(users.id, profiles.userId))
    .where(where).orderBy(desc(profiles.updatedAt)).limit(1);
  return json({ count: n, page, page_size: size, results: rows.map((r) => profileWire(r.p, r.name)), updated_at: isoUtc(latest?.at ?? null) });
};

/** «Фамилия Имя Отчество» → «ФАМИЛИЯ Имя Отчество» (правило экрана `fio()`); служебная метка — как есть. */
export function fio(name: string): string {
  const s = (name ?? '').trim();
  if (!s || !/^\p{L}/u.test(s)) return s;
  const surname = s.split(/\s+/, 1)[0];
  return surname.toLocaleUpperCase('ru') + s.slice(surname.length);
}

/** GET export/ — весь отбор файлом Excel (пять колонок экрана). */
export const exportRoute = async (request: Request) => {
  const params = new URL(request.url).searchParams;
  const rows = await db().select({ value: profiles.value, name: users.name, birthYear: profiles.birthYear, region: profiles.region })
    .from(profiles).innerJoin(users, eq(users.id, profiles.userId)).where(and(...filters(params))).orderBy(...order(params));
  const file = workbook({
    title: 'Рейтинг',
    columns: [
      { header: '№', width: 7 },
      { header: 'Рейтинг', width: 11, numberFormat: '0.00', alignRight: true },
      { header: 'Фамилия Имя Отчество', width: 42 },
      { header: 'Год рождения', width: 15 },
      { header: 'Регион', width: 32 },
    ],
    rows: rows.map((r, i) => [i + 1, num(r.value), fio(r.name), r.birthYear, r.region || null]),
  });
  return new Response(file as BodyInit, {
    headers: {
      'Content-Type': XLSX_TYPE,
      'Content-Disposition': `attachment; filename="rating-${localToday()}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
};

// ── Карточка ─────────────────────────────────────────────────────────

const opponents = alias(users, 'opponent');
const authors = alias(users, 'author');

export const cardRoute = withUser<{ params: Promise<{ userId: string }> }>(async (request, { params }, user) => {
  const { userId } = await params;
  const x = db();
  let row = isUuid(userId)
    ? (await x.select({ p: profiles, name: users.name }).from(profiles).innerJoin(users, eq(users.id, profiles.userId)).where(eq(profiles.userId, userId)))[0]
    : undefined;
  // Удалённого из рейтинга видит только председатель ГСК — чтобы вернуть.
  if (row?.p.removedAt && !(await hasRole(user, 'gsk_chairman'))) row = undefined;
  if (!row) return json({ detail: 'Рейтинговой карточки нет' }, { status: 404 });
  const withReverted = new URL(request.url).searchParams.get('with_reverted') === '1';
  const history = await x.select({ e: entries, tournament: tournaments.name, opponent: opponents.name }).from(entries)
    .leftJoin(tournaments, eq(tournaments.id, entries.tournamentId)).leftJoin(opponents, eq(opponents.id, entries.opponentId))
    .where(and(eq(entries.profileId, row.p.id), withReverted ? undefined : eq(entries.isReverted, false)))
    .orderBy(desc(entries.occurredAt), desc(entries.createdAt), desc(entries.id));
  const [{ better }] = await x.select({ better: count() }).from(profiles).where(and(isNull(profiles.removedAt), gt(profiles.value, row.p.value)));
  const [{ of }] = await x.select({ of: count() }).from(profiles).where(and(isNull(profiles.removedAt), notInArray(profiles.status, [engine.STATUS_VOID])));
  return json({
    profile: profileWire(row.p, row.name),
    history: history.map((h) => entryWire(h.e, h)),
    place: better + 1,
    of,
  });
});

async function userExists(id: unknown): Promise<string | null> {
  const s = String(id ?? '');
  if (!isUuid(s)) return null;
  const [u] = await db().select({ id: users.id }).from(users).where(eq(users.id, s));
  return u?.id ?? null;
}

const entryResponse = async (e: typeof entries.$inferSelect, status = 200) => {
  const [names] = await db().select({ tournament: tournaments.name, opponent: opponents.name }).from(entries)
    .leftJoin(tournaments, eq(tournaments.id, entries.tournamentId)).leftJoin(opponents, eq(opponents.id, entries.opponentId))
    .where(eq(entries.id, e.id));
  return json(entryWire(e, names ?? {}), { status });
};

/** POST no-show/ — подтверждённая неявка (п. 15), только с основанием. */
export const noShowRoute = chairman(async (request, _ctx, user) => {
  const data = await readData(request);
  const reason = String(data.reason ?? '').trim();
  if (!data.user_id) return bad('Не указан спортсмен');
  if (!reason) return bad('Основание обязательно (п. 15.7)');
  const userId = await userExists(data.user_id);
  if (!userId) return json({ detail: 'Спортсмен не найден' }, { status: 404 });
  const t = data.tournament_id ? await services.tournamentById(db(), data.tournament_id) : null;
  const e = await db().transaction((tx) => services.registerNoShow(tx as unknown as Exec, userId, { tournamentId: t?.id ?? null, reason, actorId: user.id }));
  return entryResponse(e, 201);
});

/** POST correction/ — исправление значения (п. 21.5–21.6), только с основанием. */
export const correctionRoute = chairman(async (request, _ctx, user) => {
  const data = await readData(request);
  const reason = String(data.reason ?? '').trim();
  if (!data.user_id) return bad('Не указан спортсмен');
  if (!reason) return bad('Основание обязательно (п. 21.6)');
  const value = typeof data.value === 'number' ? data.value : typeof data.value === 'string' && data.value.trim() !== '' ? Number(data.value) : NaN;
  if (!Number.isFinite(value)) return bad('Нужно исправленное значение рейтинга');
  const userId = await userExists(data.user_id);
  if (!userId) return json({ detail: 'Спортсмен не найден' }, { status: 404 });
  const e = await db().transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const entry = await services.registerCorrection(tx, userId, value, reason, user.id);
    // Журнал действий ✳ (30.11.2026, ACCESS.md): исправление — «было → стало» и основание.
    const [athlete] = await tx.select({ name: users.name }).from(users).where(eq(users.id, userId));
    await audit(tx, {
      actor: user, role: await actingRole(tx, user, ['gsk_chairman', 'federation_admin']), action: 'rating_corrected',
      object: { type: 'athlete', id: userId, label: athlete?.name ?? '' }, subjectId: userId,
      details: [
        { label: 'Рейтинг', before: String(entry.before).replace('.', ','), after: String(entry.after).replace('.', ',') },
        { label: 'Основание', before: null, after: reason },
      ],
    });
    return entry;
  });
  return entryResponse(e, 201);
});

const profileResponse = async (userId: string, status = 200) => {
  const [r] = await db().select({ p: profiles, name: users.name }).from(profiles).innerJoin(users, eq(users.id, profiles.userId)).where(eq(profiles.userId, userId));
  return json(profileWire(r.p, r.name), { status });
};

/** POST merge/ — объединить дубли (п. 5.3), основание обязательно. */
export const mergeRoute = chairman(async (request, _ctx, user) => {
  const data = await readData(request);
  const keep = await userExists(data.keep_user_id);
  const drop = await userExists(data.drop_user_id);
  if (!keep || !drop) return json({ detail: 'Спортсмен не найден' }, { status: 404 });
  try {
    await db().transaction((tx) => services.mergeProfiles(tx as unknown as Exec, keep, drop, String(data.reason ?? ''), user.id));
  } catch (e) {
    if (e instanceof services.MergeError) return bad(e.message);
    throw e;
  }
  return profileResponse(keep);
});

type UserCtx = { params: Promise<{ userId: string }> };

/** POST|DELETE <user_id>/remove/ — убрать из рейтинга / вернуть. */
const removeOrRestore = (restore: boolean) => chairman<UserCtx>(async (request, { params }, user) => {
  const userId = await userExists((await params).userId);
  if (!userId) return json({ detail: 'Спортсмен не найден' }, { status: 404 });
  const reason = String((await readData(request)).reason ?? '');
  try {
    const e = await db().transaction((tx) => (restore ? services.restoreProfile : services.removeProfile)(tx as unknown as Exec, userId, reason, user.id));
    return entryResponse(e, restore ? 200 : 201);
  } catch (e) {
    if (e instanceof services.RemoveError) return bad(e.message);
    throw e;
  }
});
export const removeRoute = removeOrRestore(false);
export const restoreRoute = removeOrRestore(true);

// ── Спортсмены, регионы ─────────────────────────────────────────────

/** POST athletes/ — завести спортсмена (старт считает сервер). */
export const athletesRoute = chairman(async (request) => {
  const data = await readData(request);
  try {
    const userId = await db().transaction((tx) => services.createAthlete(tx as unknown as Exec, {
      name: String(data.name ?? ''), region: data.region || '', sex: String(data.sex || ''), birthYear: data.birth_year,
      birthDate: data.birth_date, origin: String(data.origin || engine.ORIGIN_NEW), legacy: data.legacy, ittfPosition: data.ittf_position,
    }));
    return profileResponse(userId, 201);
  } catch (e) {
    if (e instanceof services.AthleteError) return bad(e.message);
    throw e;
  }
});

/** GET regions/ — регионы Казахстана, затем страны СНГ. */
export const regionsRoute = () => json(ATHLETE_REGIONS);

// ── Протоколы ────────────────────────────────────────────────────────

async function protocolRow(x: Exec, t: typeof tournaments.$inferSelect) {
  const applied = (await x.select({ id: entries.id }).from(entries).where(and(eq(entries.tournamentId, t.id), eq(entries.isReverted, false))).limit(1)).length > 0;
  const manualFormat = t.format === 'manual';
  const parts = await x.select({ part: participants, name: users.name }).from(participants).innerJoin(users, eq(users.id, participants.userId))
    .where(eq(participants.tournamentId, t.id)).orderBy(asc(participants.place), asc(users.name), asc(participants.id));
  return {
    id: t.id, name: t.name, date: localDateOf(t.startsAt ?? t.createdAt), level: t.level, level_label: engine.LEVEL_LABELS[t.level] ?? t.level,
    no_third_place_match: t.noThirdPlaceMatch, applied, editable: manualFormat && !applied, manual: manualFormat, status: t.status,
    participants: parts.map(({ part, name }) => ({ user_id: part.userId, name, place: part.place, rating_change: part.ratingChange })),
  };
}

export const protocolsRoute = chairman(async () => {
  const x = db();
  const list = await x.select().from(tournaments)
    .where(and(eq(tournaments.isRating, true), or(eq(tournaments.status, 'finished'), eq(tournaments.format, 'manual'))))
    .orderBy(desc(tournaments.startsAt), desc(tournaments.createdAt), desc(tournaments.id));
  const out = [];
  for (const t of list) out.push(await protocolRow(x, t));
  return json(out);
});

const detail = async (id: string) => {
  const t = (await services.tournamentById(db(), id))!;
  return json(await services.protocolDetail(db(), t));
};

export const protocolCreateRoute = chairman(async (request, _ctx, user) => {
  const data = await readData(request);
  const raw = data.date;
  try {
    const t = await manual.createManualTournament(db(), {
      name: String(data.name ?? ''), date: raw ? parseDate(raw) : null, level: String(data.level || 'republic'),
      gamesToWin: data.games_to_win ?? 3, ageCategories: data.age_categories, actorId: user.id,
    });
    return json(await services.protocolDetail(db(), t), { status: 201 });
  } catch (e) {
    if (e instanceof manual.ManualError) return bad(e.message);
    throw e;
  }
});

type PkCtx = { params: Promise<{ pk: string }> };

function placesFrom(data: Record<string, unknown>): Record<string, number> | null {
  const out: Record<string, number> = {};
  for (const [uid, place] of Object.entries((data.places as Record<string, unknown>) ?? {})) {
    if (place === null || place === undefined || place === '') continue;
    const n = typeof place === 'number' ? place : /^\s*-?\d+\s*$/.test(String(place)) ? Number(place) : NaN;
    if (!Number.isInteger(n)) return null;
    out[uid] = n;
  }
  return out;
}

export const protocolRoute = chairman<PkCtx>(async (_request, { params }) => {
  const t = await services.tournamentById(db(), (await params).pk);
  return t ? json(await services.protocolDetail(db(), t)) : missing();
});

/** POST protocols/<pk>/ — утвердить: уровень, места, пересчёт (у турнира вручную — ещё и завершить). */
export const approveRoute = chairman<PkCtx>(async (request, { params }, user) => {
  const t = await services.tournamentById(db(), (await params).pk);
  if (!t) return missing();
  const data = await readData(request);
  const places = placesFrom(data);
  if (!places) return bad('Место — целое число');
  try {
    await manual.approve(db(), t, { level: String(data.level || t.level), places, noThirdPlaceMatch: Boolean(data.no_third_place_match), actorId: user.id });
  } catch (e) {
    if (e instanceof services.RatingError) return bad(e.message);
    throw e;
  }
  return detail(t.id);
});

export const protocolPreviewRoute = chairman<PkCtx>(async (request, { params }) => {
  const t = await services.tournamentById(db(), (await params).pk);
  if (!t) return missing();
  const data = await readData(request);
  const places = placesFrom(data);
  if (!places) return bad('Место — целое число');
  return json(await manual.preview(db(), t, { level: String(data.level || t.level), places, noThirdPlaceMatch: Boolean(data.no_third_place_match) }));
});

export const reworkRoute = chairman<PkCtx>(async (_request, { params }, user) => {
  const t = await services.tournamentById(db(), (await params).pk);
  if (!t) return missing();
  try {
    await manual.returnForRework(db(), t, user.id);
  } catch (e) {
    if (e instanceof services.RatingError) return bad(e.message);
    throw e;
  }
  return detail(t.id);
});

/** GET protocols/<pk>/candidates/ — кандидаты из листа: по категориям, полу и поиску, по убыванию рейтинга. */
export const candidatesRoute = chairman<PkCtx>(async (request, { params }) => {
  const x = db();
  const t = await services.tournamentById(x, (await params).pk);
  if (!t) return missing();
  const q = new URL(request.url).searchParams;
  let categories = await services.ageCategoriesOf(x, t.id);
  const chosen = q.get('category');
  if (chosen) {
    categories = categories.filter((c) => String(c.id) === chosen);
    if (!categories.length) return bad('У турнира нет такой возрастной категории');
  }
  const taken = (await x.select({ u: participants.userId }).from(participants).where(eq(participants.tournamentId, t.id))).map((r) => r.u);
  const where: SQL[] = [isNull(profiles.removedAt)];
  if (taken.length) where.push(notInArray(profiles.userId, taken));
  if (categories.length) where.push(anyCategory(categories));
  const sex = q.get('sex');
  if (sex) where.push(eq(profiles.sex, sex));
  const search = q.get('q');
  if (search) where.push(or(ilike(users.name, like(search)), ilike(profiles.region, like(search)))!);
  let size = intParam(q.get('page_size'), 30);
  if (Number.isNaN(size)) size = 30;
  size = Math.max(1, Math.min(size, PAGE_SIZE_MAX));
  const rows = await x.select({ p: profiles, name: users.name }).from(profiles).innerJoin(users, eq(users.id, profiles.userId))
    .where(and(...where)).orderBy(desc(profiles.value), asc(users.name), asc(profiles.id)).limit(size);
  return json(rows.map((r) => profileWire(r.p, r.name)));
});

/** POST protocols/<pk>/participants/ — существующий (`user_id`) или новый (`new`). */
export const participantAddRoute = chairman<PkCtx>(async (request, { params }) => {
  const x = db();
  const t = await services.tournamentById(x, (await params).pk);
  if (!t) return missing();
  const data = await readData(request);
  try {
    const n = data.new as Record<string, unknown> | undefined;
    if (n && typeof n === 'object' && Object.keys(n).length) {
      const origin = String(n.origin || (n.legacy !== null && n.legacy !== undefined && n.legacy !== '' ? engine.ORIGIN_LEGACY : engine.ORIGIN_NEW));
      await manual.addNewAthlete(x, t, {
        name: String(n.name ?? ''), region: n.region || '', sex: String(n.sex || ''), birthYear: n.birth_year, birthDate: n.birth_date,
        origin, legacy: n.legacy, ittfPosition: n.ittf_position,
      });
    } else {
      const userId = await userExists(data.user_id);
      if (!userId) return missing('Спортсмен не найден');
      await manual.addParticipant(x, t, userId);
    }
  } catch (e) {
    if (e instanceof services.RatingError) return bad(e.message);
    throw e;
  }
  return detail(t.id);
});

export const participantRemoveRoute = chairman<{ params: Promise<{ pk: string; userId: string }> }>(async (_request, { params }) => {
  const { pk, userId } = await params;
  const t = await services.tournamentById(db(), pk);
  const uid = await userExists(userId);
  if (!t || !uid) return missing();
  try {
    await manual.removeParticipant(db(), t, uid);
  } catch (e) {
    if (e instanceof services.RatingError) return bad(e.message);
    throw e;
  }
  return detail(t.id);
});

export const matchAddRoute = chairman<PkCtx>(async (request, { params }) => {
  const t = await services.tournamentById(db(), (await params).pk);
  const data = await readData(request);
  const a = await userExists(data.a);
  const b = await userExists(data.b);
  if (!t) return missing();
  if (!a || !b) return missing('Спортсмен не найден');
  try {
    await manual.addMatch(db(), t, a, b, data.score_a, data.score_b);
  } catch (e) {
    if (e instanceof services.RatingError) return bad(e.message);
    throw e;
  }
  return detail(t.id);
});

export const matchRemoveRoute = chairman<{ params: Promise<{ pk: string; mid: string }> }>(async (_request, { params }) => {
  const { pk, mid } = await params;
  const t = await services.tournamentById(db(), pk);
  if (!t) return missing();
  const raw = mid.startsWith('b') || mid.startsWith('g') ? mid.slice(1) : mid;
  if (!/^-?\d+$/.test(raw)) return missing('Матч не найден');
  try {
    await manual.removeMatch(db(), t, Number(raw));
  } catch (e) {
    if (e instanceof services.RatingError) return bad(e.message);
    throw e;
  }
  return detail(t.id);
});

// ── Коэффициенты, калибровка, журнал ────────────────────────────────

export const paramsRoute = async () => json(paramsWire(await activeParams(db())));

const PARAM_SPEC = {
  name: text(120), is_active: bool, d: decimal(6, 2), k_standard: decimal(6, 3), k_transition: decimal(6, 3),
  transition_matches: int(0, 2147483647), max_delta: decimal(6, 2), cap_in_transition: bool,
  c_top: decimal(4, 2), c_republic: decimal(4, 2), c_region: decimal(4, 2), c_amateur: decimal(4, 2),
  p_first: decimal(4, 2), p_second: decimal(4, 2), p_third: decimal(4, 2),
  prize_mode: choice([engine.PRIZE_MATCH, engine.PRIZE_TOURNAMENT, engine.PRIZE_NONE]),
  baseline: choice([engine.BASELINE_SEQUENTIAL, engine.BASELINE_PRE_TOURNAMENT]), min_rating: decimal(6, 2),
  ittf_r_max: decimal(6, 2), ittf_k: decimal(6, 2),
} as const;

/** PATCH params/ — председатель ГСК правит действующий набор (частично). */
export const paramsPatchRoute = chairman(async (request, _ctx, user) => {
  const data = await readData(request);
  const spec = Object.fromEntries(Object.entries(PARAM_SPEC).filter(([k]) => k in data));
  const v = fields<Record<string, unknown>>(data, spec);
  if (!v.ok) return json(v.errors, { status: 400 });
  if (v.value.name === '') return json({ name: ['Это поле не может быть пустым.'] }, { status: 400 });
  const set = Object.fromEntries(Object.entries(v.value).map(([k, val]) => [k.replace(/_(\w)/g, (_, c: string) => c.toUpperCase()), val]));
  const current = await activeParams(db());
  const [saved] = await db().update(ratingRatingparams).set({ ...set, updatedById: user.id, updatedAt: nowMicro() })
    .where(eq(ratingRatingparams.id, current.id)).returning();
  return json(paramsWire(saved));
});

/** Проверка входа предпросчёта — как `PreviewRequestSerializer`. */
function previewInput(data: Record<string, unknown>) {
  const errors: Record<string, unknown> = {};
  const list = (key: string) => {
    const v = data[key];
    if (v === undefined) { errors[key] = ['Обязательное поле.']; return []; }
    if (!Array.isArray(v)) { errors[key] = ['Ожидался list со значениями, но был получен "' + typeof v + '".']; return []; }
    return v as Record<string, unknown>[];
  };
  const players = list('players');
  const tournamentsIn = list('tournaments');
  const matchesIn = list('matches');
  const req = (o: Record<string, unknown>, k: string) => o && o[k] !== undefined && o[k] !== null && String(o[k]) !== '';
  const itemErrors = (items: Record<string, unknown>[], keys: string[]) =>
    items.map((o) => Object.fromEntries(keys.filter((k) => !req(o, k)).map((k) => [k, ['Обязательное поле.']])));
  for (const [key, items, keys] of [['players', players, ['id']], ['tournaments', tournamentsIn, ['id']], ['matches', matchesIn, ['id', 'tournament', 'a', 'b', 'games']]] as const) {
    const e = itemErrors(items, [...keys]);
    if (e.some((x) => Object.keys(x).length)) errors[key] = e;
  }
  matchesIn.forEach((m, i) => {
    const g = m.games;
    if (Array.isArray(g) && (g.length !== 2 || g.some((n) => !Number.isInteger(Number(n)) || Number(n) < 0))) {
      const e = (errors.matches as Record<string, unknown>[] | undefined) ?? matchesIn.map(() => ({}));
      e[i] = { ...(e[i] as object), games: ['Счёт — два неотрицательных целых'] };
      errors.matches = e;
    }
  });
  if (data.params !== undefined && (typeof data.params !== 'object' || data.params === null || Array.isArray(data.params))) {
    errors.params = ['Ожидался словарь со значениями, но был получен "' + typeof data.params + '".'];
  }
  return { errors, players, tournaments: tournamentsIn, matches: matchesIn };
}

/** POST preview/ — предпросчёт калибровки: считает присланный набор и ничего не сохраняет. */
export const calibrationPreviewRoute = async (request: Request) => {
  const data = await readData(request);
  const v = previewInput(data);
  if (Object.keys(v.errors).length) return json(v.errors, { status: 400 });
  const used = overrideParams(toEngine(await activeParams(db())), data.params as Record<string, unknown> | undefined);
  const players = v.players.map((p) => {
    const player: engine.LabPlayer = {
      id: String(p.id), name: String(p.name || p.id), origin: String(p.origin || engine.ORIGIN_LEGACY),
      start: Number(p.start ?? 1) || 1, played: Number(p.played ?? 0) || 0, ittfPosition: (p.ittf_position as number | null) ?? null,
    };
    // Стартовое значение выводится на сервере: формула п. 17.4 не должна жить в двух местах.
    return { ...player, start: engine.startRating(player, used) };
  });
  const result = engine.runSeries(
    players,
    v.tournaments.map((t) => ({
      id: String(t.id), name: String(t.name || t.id), level: String(t.level || engine.LEVEL_REPUBLIC),
      places: Object.fromEntries(Object.entries((t.places as Record<string, unknown>) ?? {}).map(([k, val]) => [String(k), Number(val)])),
      noThirdPlaceMatch: Boolean(t.no_third_place_match),
    })),
    v.matches.map((m) => ({ id: String(m.id), tournament: String(m.tournament), a: String(m.a), b: String(m.b), games: [Number((m.games as unknown[])[0]), Number((m.games as unknown[])[1])] as [number, number] })),
    used,
  );
  return json({
    history: result.history.map(snake),
    table: result.table.map(snake),
    injected: result.injected,
    skipped: result.skipped,
    insights: insights(used),
  });
};

/** GET journal/ — все строки истории всех спортсменов, новые первыми (п. 20, 22.2). */
export const journalRoute = chairman(async (request) => {
  const q = new URL(request.url).searchParams;
  const where: SQL[] = [];
  const kind = q.get('kind');
  if (kind) where.push(eq(entries.kind, kind));
  const search = q.get('q');
  if (search) where.push(ilike(users.name, like(search)));
  const userId = q.get('user_id');
  if (userId) where.push(isUuid(userId) ? eq(profiles.userId, userId) : eq(entries.id, -1));
  let size = intParam(q.get('page_size'), 50);
  let page = intParam(q.get('page'), 1);
  if (Number.isNaN(size) || Number.isNaN(page)) [size, page] = [50, 1];
  size = Math.max(1, Math.min(size, 200));
  page = Math.max(1, page);
  const x = db();
  const base = x.select({ n: count() }).from(entries).innerJoin(profiles, eq(profiles.id, entries.profileId)).innerJoin(users, eq(users.id, profiles.userId));
  const [{ n }] = await base.where(and(...where));
  const rows = await x.select({ e: entries, athleteId: users.id, athleteName: users.name, tournament: tournaments.name, opponent: opponents.name, author: authors.name })
    .from(entries).innerJoin(profiles, eq(profiles.id, entries.profileId)).innerJoin(users, eq(users.id, profiles.userId))
    .leftJoin(tournaments, eq(tournaments.id, entries.tournamentId)).leftJoin(opponents, eq(opponents.id, entries.opponentId))
    .leftJoin(authors, eq(authors.id, entries.createdById))
    .where(and(...where)).orderBy(desc(entries.createdAt), desc(entries.id)).limit(size).offset((page - 1) * size);
  return json({
    count: n, page, page_size: size,
    results: rows.map((r) => ({ ...entryWire(r.e, r), athlete_id: r.athleteId, athlete_name: r.athleteName, created_by_name: r.author })),
  });
});

