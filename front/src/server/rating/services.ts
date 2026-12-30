import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, eq, gt, inArray, isNotNull, isNull, ne, notInArray, or } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  ratingRatingentry as entries, ratingRatingprofile as profiles, tournamentsGroupmatch as groupMatches,
  tournamentsMatch as matches, tournamentsTournament as tournaments, tournamentsTournamentagecategory as ageCats,
  tournamentsTournamentgroup as groups, tournamentsTournamentparticipant as participants, usersUser as users,
} from '../db/schema';
import { unusablePassword } from '../auth/password';
import { localDateOf, localToday, nowMicro } from '../http/drf';
import { categoryLabel, membership, parseDate, type AgeCategory } from './ages';
import { fromCents, num, quantize, toCents } from './decimal';
import * as engine from './engine';
import { activeParams, toEngine } from './params';
import { cleanRegion } from './regions';
import { newPlayerStart } from '../../shared/lib/ratingStart';
import { ORIGIN_LABELS, type EntryRow, type ProfileRow } from './wire';

/* Сборка рейтинга ✳ (перенос back/rating/services.py, 29.11.2026): достать данные, позвать движок,
   разложить результат. Журнал (`rating_ratingentry`) — источник правды: значение карточки всегда равно
   сумме неотменённых строк, поэтому откат протокола помечает строки отменёнными и пересобирает карточку.
   Сложение — в сотых долях целыми: Python складывал Decimal точно. */

export class RatingError extends Error {}
export class AthleteError extends RatingError {}
/** Карточки нет — ручка отвечает 404, а не 400. */
export class NoCardError extends AthleteError {}
export class MergeError extends RatingError {}
export class RemoveError extends RatingError {}
export class ProtocolError extends RatingError {}

type Tournament = typeof tournaments.$inferSelect;

/** Пустая строка журнала с умолчаниями модели. */
function entry(fields: Partial<typeof entries.$inferInsert> & Pick<typeof entries.$inferInsert, 'profileId' | 'kind' | 'occurredAt' | 'before' | 'delta' | 'after'>): typeof entries.$inferInsert {
  return {
    tournamentId: null, matchId: null, groupMatchId: null, opponentId: null, score: '', won: null,
    expected: null, d: null, k: null, c: null, p: null, capped: false, transition: false, reason: '',
    createdById: null, createdAt: nowMicro(), isReverted: false, revertedAt: null, revertedById: null,
    ...fields,
  };
}

// ── Карточка ─────────────────────────────────────────────────────────

export interface ProfileDefaults {
  origin?: string;
  legacy?: number;
  ittfPosition?: number | null;
  region?: string;
  sex?: string;
  birthYear?: number | null;
  birthDate?: string | null;
}

/** Карточка спортсмена (п. 19), в том числе удалённая. Новый входит со стартом строкой журнала. */
export async function getOrCreateProfile(x: Exec, userId: string, d: ProfileDefaults = {}): Promise<ProfileRow> {
  const [existing] = await x.select().from(profiles).where(eq(profiles.userId, userId));
  if (existing) return existing;
  const p = await activeParams(x);
  const origin = d.origin ?? engine.ORIGIN_NEW;
  const start = origin === engine.ORIGIN_ITTF
    ? engine.fromIttfPosition(d.ittfPosition ?? 0, num(p.ittfRMax), num(p.ittfK))
    : origin === engine.ORIGIN_LEGACY ? engine.fromLegacyRating(d.legacy ?? 1) : engine.newPlayerRating(newPlayerStart());
  const startValue = quantize(start);
  const [created] = await x.insert(profiles).values({
    userId, origin, startValue, value: startValue, ittfPosition: d.ittfPosition ?? null,
    matchesPlayed: 0, wins: 0, losses: 0, noShows: 0, lastMatchAt: null, status: engine.STATUS_NO_MATCHES,
    sex: d.sex ?? '', birthYear: d.birthYear ?? null, birthDate: d.birthDate ?? null, region: d.region ?? '',
    updatedAt: nowMicro(), removedAt: null,
  }).returning();
  await x.insert(entries).values(entry({
    profileId: created.id, kind: 'start', occurredAt: localToday(), before: '0.00', delta: startValue, after: startValue,
    reason: ORIGIN_LABELS[origin] ?? '',
  }));
  return created;
}

/** Пересобрать карточку из журнала. Журнал — правда, карточка — его свод. */
export async function recalcProfile(x: Exec, profileId: number): Promise<ProfileRow> {
  const p = await activeParams(x);
  const rows = await x.select().from(entries).where(and(eq(entries.profileId, profileId), eq(entries.isReverted, false)))
    .orderBy(asc(entries.occurredAt), asc(entries.createdAt), asc(entries.id));
  const cents = Math.max(toCents(p.minRating), rows.reduce((s, r) => s + toCents(r.delta), 0));
  const played = rows.filter((r) => r.kind === 'match');
  const last = played.reduce<string | null>((m, r) => (m === null || r.occurredAt > m ? r.occurredAt : m), null);
  const [saved] = await x.update(profiles).set({
    value: fromCents(cents),
    matchesPlayed: played.length,
    wins: played.filter((r) => r.won === true).length,
    losses: played.filter((r) => r.won === false).length,
    lastMatchAt: last,
    status: engine.activityStatus(last, localToday()).status,
    updatedAt: nowMicro(),
  }).where(eq(profiles.id, profileId)).returning();
  return saved;
}

// ── Пересчёт по итоговому протоколу (п. 8.1–8.2) ────────────────────

export const tournamentDate = (t: Tournament) => localDateOf(t.startsAt ?? t.createdAt) ?? localToday();

interface Played { id: string; a: string; b: string; games: [number, number]; matchId: number | null; groupMatchId: number | null; winnerId: string | null }

/** Сыгранные одиночные матчи в порядке проведения (п. 14.1). Неявки и матчи без счёта не идут (п. 16.3). */
export async function collectMatches(x: Exec, tournamentId: string): Promise<Played[]> {
  const out: Played[] = [];
  const g = await x.select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
    .where(and(eq(groups.tournamentId, tournamentId), eq(groupMatches.status, 'finished'), isNotNull(groupMatches.winnerId)))
    .orderBy(asc(groups.order), asc(groupMatches.matchNumber), asc(groupMatches.id));
  for (const { m } of g) {
    if (m.isWalkover || m.score1 === null || m.score2 === null || !m.player1Id || !m.player2Id) continue;
    out.push({ id: `g${m.id}`, a: m.player1Id, b: m.player2Id, games: [m.score1, m.score2], matchId: null, groupMatchId: m.id, winnerId: m.winnerId });
  }
  const b = await x.select().from(matches)
    .where(and(eq(matches.tournamentId, tournamentId), eq(matches.status, 'finished'), isNotNull(matches.winnerId)))
    .orderBy(asc(matches.roundNumber), asc(matches.matchNumber), asc(matches.id));
  for (const m of b) {
    if (m.isWalkover || m.score1 === null || m.score2 === null || !m.player1Id || !m.player2Id) continue;
    out.push({ id: `b${m.id}`, a: m.player1Id, b: m.player2Id, games: [m.score1, m.score2], matchId: m.id, groupMatchId: null, winnerId: m.winnerId });
  }
  return out;
}

const hasLiveEntries = async (x: Exec, tournamentId: string) =>
  (await x.select({ id: entries.id }).from(entries).where(and(eq(entries.tournamentId, tournamentId), eq(entries.isReverted, false))).limit(1)).length > 0;

/** Посчитать и записать изменения по завершённому турниру. Идемпотентно. Возвращает число строк. */
export async function applyTournament(x: Exec, t: Tournament, actorId: string | null = null): Promise<number> {
  // Парные и командные встречи в рейтинг не идут (Положение п. 14, только одиночный разряд) ✳ (30.12.2026).
  if (!t.isRating || t.discipline !== 'singles') return 0;
  if (await hasLiveEntries(x, t.id)) return 0;
  const parts = await x.select({ part: participants, user: users }).from(participants).innerJoin(users, eq(users.id, participants.userId))
    .where(eq(participants.tournamentId, t.id)).orderBy(asc(participants.id));
  if (!parts.length) return 0;

  const p = await activeParams(x);
  const ep = toEngine(p);
  const profileOf = new Map<string, ProfileRow>();
  const players: engine.LabPlayer[] = [];
  for (const { part, user } of parts) {
    const profile = await getOrCreateProfile(x, part.userId);
    profileOf.set(part.userId, profile);
    players.push({ id: part.userId, name: `${user.name} (${user.phone})`, origin: profile.origin, start: num(profile.value), played: profile.matchesPlayed });
  }
  const places: Record<string, number> = {};
  for (const { part } of parts) if (part.place) places[part.userId] = part.place;
  const lab: engine.LabTournament = { id: t.id, name: t.name, level: t.level || engine.LEVEL_REPUBLIC, places, noThirdPlaceMatch: t.noThirdPlaceMatch };

  const raw = await collectMatches(x, t.id);
  const byId = new Map(raw.map((m) => [m.id, m]));
  const result = engine.runSeries(players, [lab], raw.map((m) => ({ id: m.id, tournament: t.id, a: m.a, b: m.b, games: m.games })), ep);

  const when = tournamentDate(t);
  let written = 0;
  for (const row of result.history) {
    const source = byId.get(row.matchId);
    await x.insert(entries).values(entry({
      profileId: profileOf.get(row.player)!.id, kind: 'match', occurredAt: when, tournamentId: t.id,
      matchId: source?.matchId ?? null, groupMatchId: source?.groupMatchId ?? null, opponentId: row.opponent,
      score: row.score, won: row.won, before: quantize(row.before), delta: quantize(row.delta), after: quantize(row.after),
      expected: quantize(row.expected, 4), d: quantize(ep.d), k: quantize(row.k, 3), c: quantize(row.c), p: quantize(row.p),
      capped: row.capped, transition: row.transition, createdById: actorId,
    }));
    written += 1;
  }
  // Надбавка за место в прочтении п. 10.6 — не привязана к матчу, поэтому отдельной строкой.
  for (const s of result.table) {
    if (!s.prizeBonus) continue;
    await x.insert(entries).values(entry({
      profileId: profileOf.get(s.id)!.id, kind: 'prize', occurredAt: when, tournamentId: t.id,
      before: quantize(s.rating - s.prizeBonus), delta: quantize(s.prizeBonus), after: quantize(s.rating),
      p: quantize(engine.prizeFactor(places[s.id], ep, lab.noThirdPlaceMatch ?? false)),
      reason: 'Коэффициент места применён к итогу турнира (п. 10.6)', createdById: actorId,
    }));
    written += 1;
  }
  for (const { part } of parts) {
    const profile = profileOf.get(part.userId)!;
    const before = profile.value;
    const after = await recalcProfile(x, profile.id);
    await x.update(participants).set({ ratingBefore: before, ratingChange: fromCents(toCents(after.value) - toCents(before)) })
      .where(eq(participants.id, part.id));
  }
  return written;
}

/** Матчи соревнования без строк `Tournament` — личные встречи тура Евразийской лиги ✳ (30.11.2026,
    LEAGUE.md «Личные встречи в рейтинг»). Тот же расчёт, что у турнира (`runSeries`), места нет (P = 1,00),
    у строки журнала нет турнира — её подпись в `reason`. Повтор не защищён здесь: вызывающий пишет это
    один раз (тур Лиги завершается под блокировкой строки). Возвращает число строк журнала. */
export async function applySeries(x: Exec, o: {
  key: string; name: string; level: string; date: string; reason: string; actorId: string | null;
  plays: { id: string; a: string; b: string; games: [number, number] }[];
}): Promise<number> {
  const ids = [...new Set(o.plays.flatMap((m) => [m.a, m.b]))];
  if (!ids.length) return 0;
  const named = new Map((await x.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ids))).map((u) => [u.id, u.name]));
  const ep = toEngine(await activeParams(x));
  const profileOf = new Map<string, ProfileRow>();
  const players: engine.LabPlayer[] = [];
  for (const id of ids) {
    const profile = await getOrCreateProfile(x, id);
    profileOf.set(id, profile);
    players.push({ id, name: named.get(id) ?? id, origin: profile.origin, start: num(profile.value), played: profile.matchesPlayed });
  }
  const result = engine.runSeries(players, [{ id: o.key, name: o.name, level: o.level, places: {} }], o.plays.map((m) => ({ ...m, tournament: o.key })), ep);
  for (const row of result.history) {
    await x.insert(entries).values(entry({
      profileId: profileOf.get(row.player)!.id, kind: 'match', occurredAt: o.date, opponentId: row.opponent,
      score: row.score, won: row.won, before: quantize(row.before), delta: quantize(row.delta), after: quantize(row.after),
      expected: quantize(row.expected, 4), d: quantize(ep.d), k: quantize(row.k, 3), c: quantize(row.c), p: quantize(row.p),
      capped: row.capped, transition: row.transition, reason: o.reason, createdById: o.actorId,
    }));
  }
  for (const profile of profileOf.values()) await recalcProfile(x, profile.id);
  return result.history.length;
}

/** Откатить рейтинг турнира: строки помечаются отменёнными (п. 21.6), карточки пересобираются. */
export async function revertTournament(x: Exec, t: Tournament, actorId: string | null = null): Promise<number> {
  const rows = await x.select().from(entries).where(and(eq(entries.tournamentId, t.id), eq(entries.isReverted, false)));
  if (!rows.length) return 0;
  await x.update(entries).set({ isReverted: true, revertedAt: nowMicro(), revertedById: actorId }).where(inArray(entries.id, rows.map((r) => r.id)));
  for (const id of new Set(rows.map((r) => r.profileId))) await recalcProfile(x, id);
  await x.update(participants).set({ ratingBefore: null, ratingChange: null }).where(eq(participants.tournamentId, t.id));
  return rows.length;
}

// ── Неявка, исправление, неактивность ───────────────────────────────

/** Подтверждённая неявка без уважительной причины (п. 15.4–15.7, 15.13) — только вручную, с основанием. */
export async function registerNoShow(x: Exec, userId: string, opts: { tournamentId?: string | null; reason?: string; actorId?: string | null } = {}): Promise<EntryRow> {
  const profile = await getOrCreateProfile(x, userId);
  const p = await activeParams(x);
  const occurrence = profile.noShows + 1;
  const before = num(profile.value);
  const after = engine.applyNoShow(before, occurrence, num(p.minRating));
  const [e] = await x.insert(entries).values(entry({
    profileId: profile.id, kind: 'no_show', occurredAt: localToday(), tournamentId: opts.tournamentId ?? null,
    before: quantize(before), delta: quantize(after - before), after: quantize(after), reason: opts.reason ?? '', createdById: opts.actorId ?? null,
  })).returning();
  await x.update(profiles).set({ noShows: occurrence, updatedAt: nowMicro() }).where(eq(profiles.id, profile.id));
  await recalcProfile(x, profile.id);
  return e;
}

/** Исправление значения (п. 21.5–21.6): разница отдельной строкой с основанием и автором. */
export async function registerCorrection(x: Exec, userId: string, value: number, reason: string, actorId: string | null = null): Promise<EntryRow> {
  if (!reason.trim()) throw new RatingError('Основание обязательно (п. 21.6)');
  const profile = await getOrCreateProfile(x, userId);
  const p = await activeParams(x);
  const before = num(profile.value);
  const after = Math.max(num(p.minRating), engine.round2(value));
  const [e] = await x.insert(entries).values(entry({
    profileId: profile.id, kind: 'correction', occurredAt: localToday(), before: quantize(before),
    delta: quantize(engine.round2(after - before)), after: quantize(after), reason: reason.trim(), createdById: actorId,
  })).returning();
  await recalcProfile(x, profile.id);
  return e;
}

/** Статусы активности: 24 месяца — «неактивен», 60 — обнуление строкой журнала (п. 18). */
export async function refreshActivity(x: Exec, now = localToday()): Promise<Record<string, number>> {
  const counts: Record<string, number> = { active: 0, inactive: 0, void: 0, no_matches: 0 };
  const listed = await x.select().from(profiles).where(isNull(profiles.removedAt)).orderBy(asc(profiles.id));
  for (let profile of listed) {
    const a = engine.activityStatus(profile.lastMatchAt, now);
    counts[a.status] = (counts[a.status] ?? 0) + 1;
    if (a.status === engine.STATUS_VOID && toCents(profile.value) > 0) {
      await x.insert(entries).values(entry({
        profileId: profile.id, kind: 'void', occurredAt: now, before: profile.value,
        delta: fromCents(-toCents(profile.value)), after: '0.00', reason: '60 месяцев без рейтинговых матчей (п. 18.4)',
      }));
      profile = await recalcProfile(x, profile.id);
    }
    if (profile.status !== a.status) await x.update(profiles).set({ status: a.status, updatedAt: nowMicro() }).where(eq(profiles.id, profile.id));
  }
  return counts;
}

// ── Новый спортсмен (п. 6.1, 6.3, 17.4) ─────────────────────────────

export interface AthleteInput {
  name: string;
  region?: unknown;
  sex?: string;
  birthYear?: unknown;
  birthDate?: unknown;
  origin?: string;
  legacy?: unknown;
  ittfPosition?: unknown;
}

const NAME_MAX = 255;

/** ФИО: обязательно, без лишних пробелов по краям. */
function cleanName(raw: unknown): string {
  const name = String(raw ?? '').trim();
  if (!name) throw new AthleteError('Фамилия и имя обязательны');
  if (name.length > NAME_MAX) throw new AthleteError(`ФИО — не длиннее ${NAME_MAX} знаков`);
  return name;
}

function cleanSex(raw: unknown): string {
  const sex = String(raw ?? '');
  if (!['', 'm', 'f'].includes(sex)) throw new AthleteError('Пол — «m» или «f»');
  return sex;
}

/** Дата рождения: настоящая, не раньше 1920 года и не позже сегодняшней; пусто — null. */
function cleanBirthDate(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const d = parseDate(raw);
  if (d === null) throw new AthleteError('Дата рождения — настоящая дата');
  if (!(Number(d.slice(0, 4)) >= 1920 && d <= localToday())) {
    throw new AthleteError('Дата рождения вне разумных границ: не раньше 1920 года и не позже сегодняшней');
  }
  return d;
}

/** Год рождения без даты: от 1920 (наша граница против опечатки) до текущего; пусто — null. */
function cleanBirthYear(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const y = typeof raw === 'number' ? raw : /^\s*-?\d+\s*$/.test(String(raw)) ? Number(raw) : NaN;
  if (!Number.isInteger(y)) throw new AthleteError('Год рождения — число');
  if (!(y >= 1920 && y <= Number(localToday().slice(0, 4)))) throw new AthleteError('Год рождения вне разумных границ');
  return y;
}

const REGION_REFUSED = 'Регион — из списка: три города республиканского значения и семнадцать областей';

/** Завести спортсмена с карточкой. Старт считает сервер; телефон — служебная метка до Smart Bridge. */
export async function createAthlete(x: Exec, a: AthleteInput): Promise<string> {
  const name = cleanName(a.name);
  const sex = cleanSex(a.sex ?? '');
  const birthDate = cleanBirthDate(a.birthDate);
  const birthYear = birthDate ? Number(birthDate.slice(0, 4)) : cleanBirthYear(a.birthYear);
  const region = cleanRegion(a.region);
  if (region === null) throw new AthleteError(REGION_REFUSED);

  const origin = a.origin || engine.ORIGIN_NEW;
  const d: ProfileDefaults = { origin, region, sex, birthYear, birthDate };
  if (origin === engine.ORIGIN_LEGACY) {
    const value = Number(String(a.legacy ?? '').replace(',', '.'));
    if (a.legacy === null || a.legacy === undefined || String(a.legacy).trim() === '' || !Number.isFinite(value)) {
      throw new AthleteError('Для переноса нужен прежний рейтинг (п. 6.3)');
    }
    if (value < 0) throw new AthleteError('Прежний рейтинг не может быть отрицательным');
    d.legacy = value;
  } else if (origin === engine.ORIGIN_ITTF) {
    const position = typeof a.ittfPosition === 'number' ? a.ittfPosition : /^\s*-?\d+\s*$/.test(String(a.ittfPosition ?? '')) ? Number(a.ittfPosition) : NaN;
    if (!Number.isInteger(position)) throw new AthleteError('Для старта из ITTF нужна позиция в рейтинге ITTF (п. 17.4)');
    if (position < 1) throw new AthleteError('Позиция ITTF — от 1');
    d.ittfPosition = position;
  } else if (origin !== engine.ORIGIN_NEW) {
    throw new AthleteError('Неизвестное происхождение стартового значения');
  }
  const [user] = await x.insert(users).values({
    id: randomUUID(), phone: 'ath-' + randomUUID().replace(/-/g, '').slice(0, 10), name, email: null,
    password: unusablePassword(), isActive: true, isStaff: false, isSuperuser: false, createdAt: nowMicro(), avatar: null,
  }).returning();
  await getOrCreateProfile(x, user.id, d);
  return user.id;
}

// ── Личные данные ✳ (30.11.2026) ────────────────────────────────────

/** Что правится: присланное поле меняется, неприсланное остаётся. `null` у даты и года — «не указан». */
export interface AthletePatch {
  name?: unknown;
  sex?: unknown;
  birthDate?: unknown;
  birthYear?: unknown;
  region?: unknown;
}

const SEX_WORD: Record<string, string> = { '': '—', m: 'мужской', f: 'женский' };
const dmyOrDash = (d: string | null) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : '—');

/** Поправить ФИО, пол, дату или год рождения и регион (RATING.md 3.6.1). Значение рейтинга не трогается.
 *  Что изменилось, ложится нулевой строкой журнала `details` с автором — как объединение и удаление. Регион —
 *  из закреплённого списка; прежнее написание («БҚО») остаётся, пока его не меняют (вопрос 5.21). Год без
 *  даты вносится, только если даты нет: иначе год выводится из неё. */
/** Что изменилось в личных данных: «было → стало» (`null` — не указано). Им же пишется журнал действий. */
export interface AthleteChange { label: string; before: string | null; after: string | null }

export async function updateAthlete(x: Exec, userId: string, patch: AthletePatch, actorId: string | null = null): Promise<{ profile: ProfileRow; changes: AthleteChange[] }> {
  const [row] = await x.select({ p: profiles, name: users.name }).from(profiles).innerJoin(users, eq(users.id, profiles.userId)).where(eq(profiles.userId, userId));
  if (!row) throw new NoCardError('Рейтинговой карточки нет');
  const { p } = row;
  const has = (k: keyof AthletePatch) => patch[k] !== undefined;

  const name = has('name') ? cleanName(patch.name) : row.name;
  const sex = has('sex') ? cleanSex(patch.sex) : p.sex;
  let birthDate = p.birthDate;
  let birthYear = p.birthYear;
  if (has('birthDate')) {
    birthDate = cleanBirthDate(patch.birthDate);
    if (birthDate) birthYear = Number(birthDate.slice(0, 4));
    else if (has('birthYear')) birthYear = cleanBirthYear(patch.birthYear);
  } else if (has('birthYear')) {
    const y = cleanBirthYear(patch.birthYear);
    if (p.birthDate && y !== p.birthYear) throw new AthleteError('Год выводится из даты рождения — поправьте дату');
    birthYear = y;
  }
  let region = p.region;
  if (has('region')) {
    const raw = String(patch.region ?? '').trim();
    if (raw !== p.region) {
      const clean = cleanRegion(raw);
      if (clean === null) throw new AthleteError(REGION_REFUSED);
      region = clean;
    }
  }

  const changes: AthleteChange[] = [];
  const dash = (v: string | number | null) => (v === null || v === '' ? null : String(v));
  if (name !== row.name) changes.push({ label: 'ФИО', before: row.name, after: name });
  if (sex !== p.sex) changes.push({ label: 'Пол', before: p.sex ? SEX_WORD[p.sex] ?? p.sex : null, after: sex ? SEX_WORD[sex] : null });
  if (birthDate !== p.birthDate) changes.push({ label: 'Дата рождения', before: p.birthDate && dmyOrDash(p.birthDate), after: birthDate && dmyOrDash(birthDate) });
  else if (birthYear !== p.birthYear) changes.push({ label: 'Год рождения', before: dash(p.birthYear), after: dash(birthYear) });
  if (region !== p.region) changes.push({ label: 'Регион', before: dash(p.region), after: dash(region) });
  if (!changes.length) return { profile: p, changes };

  if (name !== row.name) await x.update(users).set({ name }).where(eq(users.id, userId));
  const [saved] = await x.update(profiles).set({ sex, birthDate, birthYear, region, updatedAt: nowMicro() }).where(eq(profiles.id, p.id)).returning();
  await mark(x, saved, 'details', changes.map((c) => `${c.label}: ${c.before ?? '—'} → ${c.after ?? '—'}`).join('; '), actorId);
  return { profile: saved, changes };
}

// ── Объединение дублей (п. 5.3) ─────────────────────────────────────

export async function mergeProfiles(x: Exec, keepUserId: string, dropUserId: string, reason: string, actorId: string | null = null): Promise<ProfileRow> {
  if (keepUserId === dropUserId) throw new MergeError('Карточку нельзя объединить саму с собой');
  const why = (reason ?? '').trim();
  if (!why) throw new MergeError('Основание объединения обязательно (п. 5.3)');
  const listed = (uid: string) => x.select().from(profiles).where(and(eq(profiles.userId, uid), isNull(profiles.removedAt)));
  const [keep] = await listed(keepUserId);
  const [drop] = await listed(dropUserId);
  if (!keep || !drop) throw new MergeError('У одного из спортсменов нет рейтинговой карточки');

  // Старт дубля остаётся в истории отменённым: иначе стартовое значение удвоилось бы.
  await x.update(entries).set({ isReverted: true, revertedAt: nowMicro(), revertedById: actorId })
    .where(and(eq(entries.profileId, drop.id), eq(entries.kind, 'start'), eq(entries.isReverted, false)));
  await x.update(entries).set({ profileId: keep.id }).where(eq(entries.profileId, drop.id));
  await x.update(profiles).set({ noShows: keep.noShows + drop.noShows, updatedAt: nowMicro() }).where(eq(profiles.id, keep.id));
  const [dropUser] = await x.select({ name: users.name }).from(users).where(eq(users.id, dropUserId));
  await x.delete(profiles).where(eq(profiles.id, drop.id));
  const merged = await recalcProfile(x, keep.id);
  await x.insert(entries).values(entry({
    profileId: keep.id, kind: 'merge', occurredAt: localToday(), before: merged.value, delta: '0.00', after: merged.value,
    reason: `Объединена карточка «${dropUser?.name ?? ''}»: ${why}`, createdById: actorId,
  }));
  return merged;
}

// ── Удаление из рейтинга ✳ (27.11.2026) ────────────────────────────

async function mark(x: Exec, profile: ProfileRow, kind: string, reason: string, actorId: string | null) {
  const [e] = await x.insert(entries).values(entry({
    profileId: profile.id, kind, occurredAt: localToday(), before: profile.value, delta: '0.00', after: profile.value, reason, createdById: actorId,
  })).returning();
  return e;
}

/** Убрать из рейтинга: карточка и история не стираются (п. 21.6), спортсмен пропадает из листа и подборов. */
export async function removeProfile(x: Exec, userId: string, reason = '', actorId: string | null = null) {
  const [profile] = await x.select().from(profiles).where(eq(profiles.userId, userId));
  if (!profile) throw new RemoveError('Рейтинговой карточки нет');
  if (profile.removedAt) throw new RemoveError('Спортсмен уже удалён из рейтинга');
  await x.update(profiles).set({ removedAt: nowMicro(), updatedAt: nowMicro() }).where(eq(profiles.id, profile.id));
  return mark(x, profile, 'remove', reason.trim(), actorId);
}

export async function restoreProfile(x: Exec, userId: string, reason = '', actorId: string | null = null) {
  const [profile] = await x.select().from(profiles).where(eq(profiles.userId, userId));
  if (!profile) throw new RemoveError('Рейтинговой карточки нет');
  if (!profile.removedAt) throw new RemoveError('Спортсмен и так в рейтинге');
  await x.update(profiles).set({ removedAt: null, updatedAt: nowMicro() }).where(eq(profiles.id, profile.id));
  return mark(x, profile, 'restore', reason.trim(), actorId);
}

// ── Утверждение протокола: уровень и места (п. 10, 13) ──────────────

/** Почему турнир нельзя пересчитать — или null. Честно только для последнего турнира участников. */
export async function protocolBlockReason(x: Exec, t: Tournament): Promise<string | null> {
  const rows = await x.select({ profileId: entries.profileId, createdAt: entries.createdAt }).from(entries)
    .where(and(eq(entries.tournamentId, t.id), eq(entries.isReverted, false))).orderBy(asc(entries.createdAt));
  if (!rows.length) return null;
  const first = rows[0].createdAt;
  const later = await x.select({ id: entries.id }).from(entries).where(and(
    inArray(entries.profileId, [...new Set(rows.map((r) => r.profileId))]),
    eq(entries.isReverted, false),
    gt(entries.createdAt, first),
    or(isNull(entries.tournamentId), ne(entries.tournamentId, t.id)),
    notInArray(entries.kind, ['start', 'merge']),
  )).limit(1);
  return later.length
    ? 'После этого турнира у участников были другие изменения рейтинга — пересчёт задел бы их (п. 21.6). Поправьте значения исправлениями'
    : null;
}

/** Задать уровень и итоговые места — и пересчитать турнир (прежние строки отменяются). */
export async function setProtocol(x: Exec, t: Tournament, o: { level: string; places: Record<string, number>; noThirdPlaceMatch: boolean; actorId?: string | null }) {
  if (!(engine.LEVELS as readonly string[]).includes(o.level)) throw new ProtocolError('Уровень соревнования не из таблицы п. 13');
  const parts = await x.select().from(participants).where(eq(participants.tournamentId, t.id));
  const ids = new Set(parts.map((p) => p.userId));
  for (const [uid, place] of Object.entries(o.places)) {
    if (!ids.has(uid)) throw new ProtocolError('Место указано не участнику турнира');
    if (!Number.isInteger(place) || place < 1) throw new ProtocolError('Место — целое число от 1');
  }
  const taken = Object.values(o.places);
  for (const place of [1, 2]) if (taken.filter((v) => v === place).length > 1) throw new ProtocolError(`${place} место может быть только у одного участника`);
  if (taken.filter((v) => v === 3).length > (o.noThirdPlaceMatch ? 2 : 1)) {
    throw new ProtocolError(o.noThirdPlaceMatch ? '3 место не больше чем у двоих (п. 10.4)' : '3 место у двоих — только если матча за 3-е место не было (п. 10.4)');
  }
  const blocked = await protocolBlockReason(x, t);
  if (blocked) throw new ProtocolError(blocked);
  if (await hasLiveEntries(x, t.id)) await revertTournament(x, t, o.actorId ?? null);
  const [saved] = await x.update(tournaments).set({ level: o.level, noThirdPlaceMatch: o.noThirdPlaceMatch }).where(eq(tournaments.id, t.id)).returning();
  for (const part of parts) {
    const place = o.places[part.userId] ?? null;
    if (part.place !== place) await x.update(participants).set({ place }).where(eq(participants.id, part.id));
  }
  await applyTournament(x, saved, o.actorId ?? null);
  return saved;
}

// ── Протокол целиком (страница председателя) ────────────────────────

const side = (e: EntryRow | undefined) => e ? {
  delta: e.delta, before: e.before, after: e.after, expected: e.expected, k: e.k, c: e.c, p: e.p, capped: e.capped, transition: e.transition,
} : null;

export async function ageCategoriesOf(x: Exec, tournamentId: string): Promise<AgeCategory[]> {
  const rows = await x.select().from(ageCats).where(eq(ageCats.tournamentId, tournamentId)).orderBy(asc(ageCats.order), asc(ageCats.id));
  return rows.map((r) => ({ id: r.id, name: r.name, bornFrom: r.bornFrom, bornTo: r.bornTo }));
}

export async function protocolDetail(x: Exec, t: Tournament) {
  const parts = await x.select({ part: participants, name: users.name }).from(participants).innerJoin(users, eq(users.id, participants.userId))
    .where(eq(participants.tournamentId, t.id));
  const names = new Map(parts.map((p) => [p.part.userId, p.name]));
  const live = await x.select({ e: entries, userId: profiles.userId }).from(entries).innerJoin(profiles, eq(profiles.id, entries.profileId))
    .where(and(eq(entries.tournamentId, t.id), eq(entries.isReverted, false), eq(entries.kind, 'match')));
  const byMatch = new Map<string, Map<string, EntryRow>>();
  for (const { e, userId } of live) {
    const key = e.matchId ? `b${e.matchId}` : `g${e.groupMatchId}`;
    if (!byMatch.has(key)) byMatch.set(key, new Map());
    byMatch.get(key)!.set(userId, e);
  }
  const list = (await collectMatches(x, t.id)).map((m) => {
    const sides = byMatch.get(m.id) ?? new Map<string, EntryRow>();
    return {
      id: m.id, a_id: m.a, a_name: names.get(m.a) ?? '—', b_id: m.b, b_name: names.get(m.b) ?? '—',
      score: `${m.games[0]}:${m.games[1]}`, winner_id: m.winnerId, counted: sides.size > 0,
      a: side(sides.get(m.a)), b: side(sides.get(m.b)),
    };
  });

  const applied = await hasLiveEntries(x, t.id);
  const ordered = [...parts].sort((p, q) =>
    Number(p.part.place === null) - Number(q.part.place === null) || (p.part.place ?? 0) - (q.part.place ?? 0) || (p.name < q.name ? -1 : p.name > q.name ? 1 : 0));
  const userIds = parts.map((p) => p.part.userId);
  const profs = new Map((userIds.length ? await x.select().from(profiles).where(inArray(profiles.userId, userIds)) : []).map((p) => [p.userId, p]));
  const categories = await ageCategoriesOf(x, t.id);
  const member = await membership(x, categories, userIds);

  return {
    id: t.id,
    name: t.name,
    date: localDateOf(t.startsAt ?? t.createdAt),
    level: t.level,
    level_label: engine.LEVEL_LABELS[t.level] ?? t.level,
    no_third_place_match: t.noThirdPlaceMatch,
    applied,
    // Участников и матчи правят только у турнира протоколом вручную, пока он не учтён.
    editable: t.format === 'manual' && !applied,
    manual: t.format === 'manual',
    games_to_win: t.gamesToWin,
    status: t.status,
    blocked: await protocolBlockReason(x, t),
    age_categories: categories.map((c) => ({ id: c.id, name: categoryLabel(c), born_from: c.bornFrom, born_to: c.bornTo })),
    participants: ordered.map(({ part, name }) => {
      const prof = profs.get(part.userId);
      return {
        user_id: part.userId,
        name,
        place: part.place,
        before: part.ratingBefore,
        change: part.ratingChange,
        after: part.ratingBefore === null || part.ratingChange === null ? null : fromCents(toCents(part.ratingBefore) + toCents(part.ratingChange)),
        sex: prof?.sex ?? '',
        birth_year: prof?.birthYear ?? null,
        birth_date: prof?.birthDate ?? null,
        region: prof?.region ?? '',
        categories: member.get(part.userId) ?? [],
      };
    }),
    matches: list,
  };
}

export type ProtocolDetail = Awaited<ReturnType<typeof protocolDetail>>;

/** Отмена транзакции с готовым ответом: предпросмотр считает по-настоящему и откатывает. */
export class Rollback<T> extends Error {
  constructor(public readonly value: T) { super('rollback'); }
}

export async function withRollback<T>(x: Exec, work: (tx: Exec) => Promise<T>): Promise<T> {
  try {
    await x.transaction(async (tx) => { throw new Rollback(await work(tx as unknown as Exec)); });
  } catch (e) {
    if (e instanceof Rollback) return e.value as T;
    throw e;
  }
  throw new Error('unreachable');
}

/** Предпросмотр утверждения: тот же `setProtocol`, снимок протокола — и откат. */
export async function previewProtocol(x: Exec, t: Tournament, o: { level: string; places: Record<string, number>; noThirdPlaceMatch: boolean }) {
  return withRollback(x, async (tx) => {
    try {
      const saved = await setProtocol(tx, t, o);
      return protocolDetail(tx, saved);
    } catch (e) {
      if (!(e instanceof ProtocolError)) throw e;
      return { ...(await protocolDetail(tx, t)), blocked: e.message };
    }
  });
}

export const tournamentById = async (x: Exec, id: unknown): Promise<Tournament | null> => {
  const s = String(id ?? '');
  if (!/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(s)) return null;
  const [t] = await x.select().from(tournaments).where(eq(tournaments.id, s));
  return t ?? null;
};
