import 'server-only';

import { and, eq, inArray, ne, or } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import {
  ratingRatingentry as entries, ratingRatingprofile as profiles, tournamentsGroupmatch as groupMatches, tournamentsMatch as matches,
  tournamentsTournament as tournaments, tournamentsTournamentgroup as groups,
} from '../db/schema';
import { withLogin, type User } from '../auth/session';
import { json } from '../http/drf';
import { entriesOf } from './sides';
import { peopleExtras, serialize, type Loaded } from './scoring';

/* «Мой матч» спортсмена ✳ (30.11.2026, flows/14 Э14.5). Матчи человека в идущих турнирах (расписание
   отправлено, турнир не завершён) — групп и плей-офф (у плей-офф номер отрицательный, ENGINE.md). Ответ —
   три матча, а не список: **идёт** (счёт по партиям, как его ведёт судья стола), **следующий** (самый ранний
   несыгранный по расписанию) и **последний сыгранный**. Матч — тот же вид, что у судьи стола (`serialize`),
   плюс соперник: рейтинг и личные встречи по рейтинговой истории (как блок «Личные встречи» профиля).
   Очки идущей партии живут на телефоне судьи — на сервер партия приходит целиком, поэтому «вживую» здесь —
   это партии и счёт матча, а не очки. */

type Match = Awaited<ReturnType<typeof serialize>>;
export type Opponent = { id: string; name: string; rating: string | null; wins: number; losses: number };
export type MyMatch = Match & { opponent: Opponent | null };
export type MyMatches = { current: MyMatch | null; next: MyMatch | null; last: MyMatch | null };

const LIVE_STATUSES = new Set(['in_progress', 'score_proposed']);
const time = (iso: string | null) => (iso ? Date.parse(iso) : Number.POSITIVE_INFINITY);

/** Какой из матчей идёт, какой следующий и какой сыгран последним — по виду для экрана. */
export function pickMatches<M extends { status: string; scheduled_at: string | null; result_at: string | null; id: number; called_at?: string | null }>(all: M[]) {
  const byTime = (a: M, b: M) => time(a.scheduled_at) - time(b.scheduled_at) || Math.abs(a.id) - Math.abs(b.id);
  const current = all.filter((m) => LIVE_STATUSES.has(m.status)).sort(byTime)[0] ?? null;
  // Вызванный на стол — первым ✳ 31.12.2026: в тот же день в другом турнире матч может стоять раньше.
  const next = all.filter((m) => m.status === 'pending' && m !== current).sort((a, b) => Number(!!b.called_at) - Number(!!a.called_at) || byTime(a, b))[0] ?? null;
  const last = all.filter((m) => m.status === 'finished').sort((a, b) => time(b.result_at) - time(a.result_at) || byTime(b, a))[0] ?? null;
  return { current, next, last };
}

async function opponentOf(x: Exec, m: Match, user: User): Promise<Opponent | null> {
  const other = m.player1?.id === user.id ? m.player2 : m.player1;
  if (!other) return null;
  // У пары и команды личного рейтинга и личных встреч нет.
  if (m.discipline !== 'singles') return { id: other.id, name: other.name, rating: null, wins: 0, losses: 0 };
  const [card] = await x.select({ value: profiles.value }).from(profiles).where(eq(profiles.userId, other.id));
  const [mine] = await x.select({ id: profiles.id }).from(profiles).where(eq(profiles.userId, user.id));
  const met = mine
    ? await x.select({ won: entries.won }).from(entries)
      .where(and(eq(entries.profileId, mine.id), eq(entries.opponentId, other.id), eq(entries.kind, 'match'), eq(entries.isReverted, false)))
    : [];
  return { id: other.id, name: other.name, rating: card?.value ?? null, wins: met.filter((e) => e.won).length, losses: met.filter((e) => e.won === false).length };
}

/** Матчи, где мой первый игрок стороны — не я ✳ (30.12.2026): в паре и команде матч идёт на него, а вижу его как свой. */
const asMine = (m: Match, lead: string, me: string): Match => {
  const mine = <P extends { id: string } | null>(p: P): P => (p?.id === lead ? { ...p, id: me } : p);
  return { ...m, player1: mine(m.player1), player2: mine(m.player2), winner_id: m.winner_id === lead ? me : m.winner_id };
};

export async function myMatches(x: Exec, user: User): Promise<MyMatches> {
  const live = and(eq(tournaments.scheduleStatus, 'final'), ne(tournaments.status, 'finished'));
  const leads = (await entriesOf(x, user.id)).filter((p) => p.userId !== user.id);
  const leadIn = new Map(leads.map((p) => [p.tournamentId, p.userId]));
  const plays = (table: typeof groupMatches | typeof matches) =>
    or(eq(table.player1Id, user.id), eq(table.player2Id, user.id),
      ...leads.map((p) => and(eq(tournaments.id, p.tournamentId), or(eq(table.player1Id, p.userId), eq(table.player2Id, p.userId)))));
  const group = await x.select({ m: groupMatches, g: groups, t: tournaments }).from(groupMatches)
    .innerJoin(groups, eq(groups.id, groupMatches.groupId)).innerJoin(tournaments, eq(tournaments.id, groups.tournamentId))
    .where(and(plays(groupMatches), live));
  const playoff = await x.select({ m: matches, t: tournaments }).from(matches).innerJoin(tournaments, eq(tournaments.id, matches.tournamentId))
    .where(and(plays(matches), inArray(tournaments.format, ['groups', 'group_playoff', 'double_elimination', 'single_elimination', 'pools']), live));
  const loaded: Loaded[] = [...group.map((r) => ({ kind: 'group' as const, ...r })), ...playoff.map((r) => ({ kind: 'playoff' as const, ...r }))];
  const extras = await peopleExtras(x, [...new Set(loaded.flatMap((r) => [r.m.player1Id, r.m.player2Id]).filter((v): v is string => !!v))]);
  const seen: Match[] = [];
  for (const l of loaded) seen.push(asMine(await serialize(x, l, user, extras), leadIn.get(l.t.id) ?? user.id, user.id));
  const picked = pickMatches(seen);
  const withOpponent = async (m: Match | null) => (m ? { ...m, opponent: await opponentOf(x, m, user) } : null);
  return { current: await withOpponent(picked.current), next: await withOpponent(picked.next), last: await withOpponent(picked.last) };
}

/** GET /api/tournaments/my-match/ — идёт, следующий и последний сыгранный матч вошедшего. */
export const myMatchRoute = withLogin(async (_request, _ctx, user) => json(await myMatches(db(), user)));
