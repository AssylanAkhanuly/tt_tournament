import 'server-only';

import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { db, type Exec } from '../db/client';
import {
  ratingRatingentry as entries, ratingRatingprofile as profiles, tournamentsTournament as tournaments, tournamentsTournamentparticipant as participants,
  usersUser as users,
} from '../db/schema';
import { fileUrl } from '../files/storage';
import { hasRole, notAuthenticated, withUser } from '../auth/session';
import { isUuid, json } from '../http/drf';
import { fromCents, toCents } from './decimal';

/* Аналитика спортсмена ✳ (30.11.2026, flows/14 Э14.6; RATING.md «Аналитика спортсмена»). Считает сервер
   из той же рейтинговой истории, что карточка (`rating_ratingentry`, неотменённые строки): матч — строка
   `match` со знаком «выиграл / проиграл», изменение турнира — сумма его строк `match` и `prize`. Экран
   получает готовые сводки и ничего не складывает сам, поэтому числа сходятся между блоками: побед по
   месяцам, по силе соперника, по турнирам и в итоге — одно и то же число.

   - **Сезон — календарный год** даты турнира, как обнуление баллов рейтинга (TZ.md §7). Без `season` —
     вся история.
   - **Сила соперника** — разница рейтингов «соперник − я» перед матчем. Рейтинг соперника — из его
     строки того же матча (обе строки матча считаются от одного среза, RATING.md); нет её — из ожидаемой
     доли побед: E = 1 / (1 + 10^(разница / D)) (п. 9.3), откуда разница = D·log10(1/E − 1). Границы полос
     (3 и 10 баллов) — **наши**, в Положении их нет; подлежат утверждению.
   - **Форма** — последние десять матчей по порядку и текущая серия.
   - **Матчи** ✳ (13.12.2026) — `matches`: матчи сезона, новые первыми, с соперником (имя, фото, пол) и счётом со
     стороны спортсмена — «Последние матчи» во вкладке «Турниры».
   - **Соперники турнира** ✳ (13.12.2026) — у каждого турнира `field`: сколько ещё участников и первые четыре по
     рейтингу до турнира (фото, имя, пол для заглушки) — группа аватаров в строке «Турниров» спортсмена. */

export const BANDS = [
  { key: 'much_stronger', label: 'Сильнее на 10 и больше' },
  { key: 'stronger', label: 'Сильнее на 3–10' },
  { key: 'equal', label: 'Равные (±3)' },
  { key: 'weaker', label: 'Слабее на 3–10' },
  { key: 'much_weaker', label: 'Слабее на 10 и больше' },
  { key: 'unknown', label: 'Рейтинг соперника неизвестен' },
] as const;
export type BandKey = (typeof BANDS)[number]['key'];

/** Полоса по разнице «соперник − я»; границы наши (3 и 10). */
export function bandOf(diff: number | null): BandKey {
  if (diff === null || !Number.isFinite(diff)) return 'unknown';
  if (diff >= 10) return 'much_stronger';
  if (diff >= 3) return 'stronger';
  if (diff > -3) return 'equal';
  if (diff > -10) return 'weaker';
  return 'much_weaker';
}

/** Разница рейтингов из ожидаемой доли побед (п. 9.3): E = 1 / (1 + 10^(разница / D)). */
export function diffFromExpected(expected: number, d: number): number | null {
  if (!(expected > 0 && expected < 1) || !(d > 0)) return null;
  return d * Math.log10(1 / expected - 1);
}

/** Строка истории, из которой считается аналитика. */
export type AnalyticsRow = {
  kind: string;
  occurredAt: string;
  tournamentId: string | null;
  tournamentName: string | null;
  won: boolean | null;
  before: string;
  delta: string;
  after: string;
  /** Рейтинг соперника перед матчем (из его строки того же матча); нет — null. */
  opponentBefore: string | null;
  /** Строка истории, соперник и счёт — для «Последних матчей» ✳ (13.12.2026); в расчёте сводок не участвуют. */
  entryId?: number;
  opponentId?: string | null;
  score?: string;
  expected: string | null;
  d: string | null;
};

type WL = { wins: number; losses: number };
const wl = (): WL => ({ wins: 0, losses: 0 });
const add = (into: WL, won: boolean) => (won ? (into.wins += 1) : (into.losses += 1));
const seasonOf = (date: string) => Number(date.slice(0, 4));

/** Сводки по истории; строки — по порядку записи (старые первыми). */
export function analyze(rows: AnalyticsRow[], season: number | null) {
  const seasons = [...new Set(rows.filter((r) => r.kind === 'match').map((r) => seasonOf(r.occurredAt)))].sort((a, b) => b - a);
  const inSeason = season === null ? rows : rows.filter((r) => seasonOf(r.occurredAt) === season);
  const played = inSeason.filter((r) => r.kind === 'match' && r.won !== null);

  const totals = wl();
  const months = new Map<string, WL>();
  const bands = new Map<BandKey, WL>(BANDS.map((b) => [b.key, wl()]));
  for (const r of played) {
    add(totals, r.won!);
    const month = r.occurredAt.slice(0, 7);
    if (!months.has(month)) months.set(month, wl());
    add(months.get(month)!, r.won!);
    const diff = r.opponentBefore !== null
      ? Number(r.opponentBefore) - Number(r.before)
      : r.expected !== null && r.d !== null ? diffFromExpected(Number(r.expected), Number(r.d)) : null;
    add(bands.get(bandOf(diff))!, r.won!);
  }

  // Турнир: победы и поражения его матчей, изменение — сумма строк матчей и надбавки за место, рейтинг после — последняя строка.
  const byTournament = new Map<string, { id: string; name: string; date: string; wins: number; losses: number; cents: number; after: string }>();
  for (const r of inSeason) {
    if (!r.tournamentId || (r.kind !== 'match' && r.kind !== 'prize')) continue;
    let t = byTournament.get(r.tournamentId);
    if (!t) byTournament.set(r.tournamentId, (t = { id: r.tournamentId, name: r.tournamentName ?? '', date: r.occurredAt, wins: 0, losses: 0, cents: 0, after: r.after }));
    if (r.kind === 'match' && r.won !== null) add(t, r.won);
    t.cents += toCents(r.delta);
    t.after = r.after;
  }
  const tournamentsOut = [...byTournament.values()].reverse().map(({ cents, ...t }) => ({ ...t, delta: fromCents(cents) }));

  const results = played.map((r) => (r.won ? 'W' : 'L') as 'W' | 'L');
  let streak: { kind: 'W' | 'L'; length: number } | null = null;
  for (let i = results.length - 1; i >= 0; i--) {
    if (!streak) streak = { kind: results[i], length: 1 };
    else if (results[i] === streak.kind) streak.length += 1;
    else break;
  }
  const delta = tournamentsOut.reduce((s, t) => s + toCents(t.delta), 0);

  return {
    seasons,
    season,
    totals: { matches: totals.wins + totals.losses, ...totals, tournaments: tournamentsOut.length, delta: fromCents(delta) },
    months: [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, ...v })),
    bands: BANDS.map((b) => ({ ...b, ...bands.get(b.key)! })).filter((b) => b.key !== 'unknown' || b.wins + b.losses > 0),
    form: { last: results.slice(-10), streak },
    tournaments: tournamentsOut,
  };
}

export type Analytics = ReturnType<typeof analyze>;

const mirror = alias(entries, 'mirror');
const opponentCards = alias(profiles, 'opponent_card');

/** История спортсмена в виде строк аналитики: строка соперника того же матча — по матчу группы или сетки. */
export async function historyOf(x: Exec, profileId: number, userId: string): Promise<AnalyticsRow[]> {
  const rows = await x.select({ e: entries, tournament: tournaments.name, opponentBefore: mirror.before }).from(entries)
    .leftJoin(tournaments, eq(tournaments.id, entries.tournamentId))
    .leftJoin(opponentCards, eq(opponentCards.userId, entries.opponentId))
    .leftJoin(mirror, and(
      eq(mirror.profileId, opponentCards.id), eq(mirror.opponentId, userId), eq(mirror.kind, 'match'), eq(mirror.isReverted, false),
      eq(mirror.tournamentId, entries.tournamentId),
      sql`(${mirror.matchId} IS NOT DISTINCT FROM ${entries.matchId}) AND (${mirror.groupMatchId} IS NOT DISTINCT FROM ${entries.groupMatchId})`,
      sql`(${entries.matchId} IS NOT NULL OR ${entries.groupMatchId} IS NOT NULL)`,
    ))
    .where(and(eq(entries.profileId, profileId), eq(entries.isReverted, false), inArray(entries.kind, ['match', 'prize'])))
    .orderBy(asc(entries.occurredAt), asc(entries.createdAt), asc(entries.id));
  return rows.map(({ e, tournament, opponentBefore }) => ({
    kind: e.kind, occurredAt: e.occurredAt, tournamentId: e.tournamentId, tournamentName: tournament, won: e.won,
    before: e.before, delta: e.delta, after: e.after, opponentBefore, expected: e.expected, d: e.d,
    entryId: e.id, opponentId: e.opponentId, score: e.score,
  }));
}

/** `figure` — снимок «по пояс» соперника матча ✳ (14.12.2026: фоном на «Главной»); у участников турнира его нет. */
type FieldPerson = { id: string; name: string; avatar: string | null; sex: string | null; figure?: string | null };

/** Матчи сезона, новые первыми: соперник с фото и счёт со стороны спортсмена. */
async function matchesOf(x: Exec, history: AnalyticsRow[], season: number | null, request: Request) {
  const played = history
    .filter((r) => r.kind === 'match' && r.won !== null && (season === null || seasonOf(r.occurredAt) === season))
    .reverse();
  const ids = [...new Set(played.map((r) => r.opponentId).filter((v): v is string => !!v))];
  const people = new Map<string, FieldPerson>();
  if (ids.length) {
    const rows = await x.select({ id: users.id, name: users.name, avatar: users.avatar, figure: users.figure, sex: profiles.sex }).from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id)).where(inArray(users.id, ids));
    for (const r of rows) people.set(r.id, { id: r.id, name: r.name, avatar: fileUrl(r.avatar ?? null, request), sex: r.sex ?? null, figure: fileUrl(r.figure ?? null, request) });
  }
  return played.map((r) => ({
    id: r.entryId ?? 0, date: r.occurredAt, tournamentId: r.tournamentId, tournamentName: r.tournamentName ?? '',
    opponent: r.opponentId ? (people.get(r.opponentId) ?? null) : null, score: r.score ?? '', won: r.won, delta: r.delta,
  }));
}
const FIELD_SHOWN = 4;

/** Остальные участники турниров: сколько их и первые четыре по рейтингу до турнира. */
async function fieldsOf(x: Exec, ids: string[], me: string, request: Request) {
  const out = new Map<string, { count: number; people: FieldPerson[] }>();
  if (!ids.length) return out;
  const rows = await x
    .select({ t: participants.tournamentId, id: users.id, name: users.name, avatar: users.avatar, sex: profiles.sex })
    .from(participants)
    .innerJoin(users, eq(users.id, participants.userId))
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(and(inArray(participants.tournamentId, ids), sql`${participants.userId} <> ${me}`))
    .orderBy(asc(participants.tournamentId), sql`${participants.ratingBefore} desc nulls last`, asc(users.name));
  for (const r of rows) {
    let f = out.get(r.t);
    if (!f) out.set(r.t, (f = { count: 0, people: [] }));
    f.count += 1;
    if (f.people.length < FIELD_SHOWN) f.people.push({ id: r.id, name: r.name, avatar: fileUrl(r.avatar ?? null, request), sex: r.sex ?? null });
  }
  return out;
}

/** GET /api/rating/<user_id>/analytics/?season= — открыта, как и карточка (те же данные, сводками). */
export const analyticsRoute = withUser<{ params: Promise<{ userId: string }> }>(async (request, { params }, user) => {
  // Только вошедшим, как карточка ✳ 16.12.2026.
  if (!user) return notAuthenticated();
  const { userId } = await params;
  const x = db();
  const [row] = isUuid(userId)
    ? await x.select({ p: profiles }).from(profiles).innerJoin(users, eq(users.id, profiles.userId)).where(eq(profiles.userId, userId))
    : [];
  // Удалённого из рейтинга, как и его карточку, видит только председатель ГСК.
  if (!row || (row.p.removedAt && !(await hasRole(user, 'gsk_chairman')))) return json({ detail: 'Рейтинговой карточки нет' }, { status: 404 });
  const raw = new URL(request.url).searchParams.get('season');
  const season = raw && /^\d{4}$/.test(raw) ? Number(raw) : null;
  const history = await historyOf(x, row.p.id, userId);
  const out = analyze(history, season);
  const fields = await fieldsOf(x, out.tournaments.map((t) => t.id), userId, request);
  return json({
    rating: row.p.value,
    ...out,
    tournaments: out.tournaments.map((t) => ({ ...t, field: fields.get(t.id) ?? { count: 0, people: [] } })),
    matches: await matchesOf(x, history, season, request),
  });
});
