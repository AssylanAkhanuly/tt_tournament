import 'server-only';

import { createHash } from 'node:crypto';

import { and, asc, count, desc, eq, inArray, max, or } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import {
  clubsClubadmin, tournamentsGroupmatch as groupMatches, tournamentsGroupparticipant as groupParts, tournamentsMatch as matches,
  tournamentsScorelog as scoreLog, tournamentsTournament as tournaments, tournamentsTournamentgroup as groups,
  tournamentsTournamentparticipant as participants, tournamentsTournamenttable as tables,
} from '../db/schema';
import { withLogin, withUser, type User } from '../auth/session';
import { isoDateTime, isUuid, json, notFound } from '../http/drf';
import { serializeUsers } from '../users/service';
import { IN_PROGRESS, SCORE_PROPOSED } from './bracket';
import { sideUsers } from './sides';
import { absentUserIds } from './standings';
import { serializeParticipants, serializeTournament, tournamentRow } from './wire';

/* Ход турнира для экрана ✳ (перенос TournamentStateView, MatchListView, GroupListView, ScoreLogView,
   MyActiveMatchView и сериализаторов матчей и групп — 29.11.2026). Живое обновление — опросом
   `state/?rev=`: совпал отпечаток — короткий ответ «не изменилось». */

type MatchRow = typeof matches.$inferSelect;
type GroupMatchRow = typeof groupMatches.$inferSelect;
type GroupRow = typeof groups.$inferSelect;
type Serialized = Awaited<ReturnType<typeof serializeUsers>>[number];

async function usersById(x: Exec, tournamentId: string, ids: (string | null)[], request?: Request): Promise<Map<string, Serialized>> {
  return new Map((await serializeUsers([...(await sideUsers(x, tournamentId, ids)).values()], request)).map((u) => [u.id, u]));
}
const pick = (m: Map<string, Serialized>, id: string | null) => (id ? m.get(id) ?? null : null);
const nestedIds = (m: MatchRow | GroupMatchRow) => [m.player1Id, m.player2Id, m.winnerId, m.proposedById, m.proposedWinnerId];

/** `MatchSerializer`. */
export async function serializeMatches(x: Exec, rows: MatchRow[], request?: Request) {
  if (!rows.length) return [];
  const u = await usersById(x, rows[0].tournamentId, rows.flatMap(nestedIds), request);
  return rows.map((m) => ({
    id: m.id, round_number: m.roundNumber, match_number: m.matchNumber,
    player1: pick(u, m.player1Id), player2: pick(u, m.player2Id),
    score1: m.score1, score2: m.score2, winner: pick(u, m.winnerId), status: m.status, table_number: m.tableNumber,
    is_consolation: m.isConsolation, is_walkover: m.isWalkover, winner_next_id: m.winnerNextId, loser_next_id: m.loserNextId,
    place_lo: m.placeLo, place_hi: m.placeHi, proposed_score1: m.proposedScore1, proposed_score2: m.proposedScore2,
    proposed_winner: pick(u, m.proposedWinnerId), proposed_by: pick(u, m.proposedById), proposed_at: isoDateTime(m.proposedAt),
  }));
}

function groupMatchWire(m: GroupMatchRow, u: Map<string, Serialized>) {
  return {
    id: m.id, match_number: m.matchNumber, player1: pick(u, m.player1Id), player2: pick(u, m.player2Id),
    score1: m.score1, score2: m.score2, winner: pick(u, m.winnerId), status: m.status, table_number: m.tableNumber,
    is_walkover: m.isWalkover, proposed_score1: m.proposedScore1, proposed_score2: m.proposedScore2,
    proposed_winner: pick(u, m.proposedWinnerId), proposed_by: pick(u, m.proposedById), proposed_at: isoDateTime(m.proposedAt),
  };
}

/** `GroupMatchSerializer`. */
export async function serializeGroupMatch(x: Exec, m: GroupMatchRow, request?: Request) {
  const [g] = await x.select({ t: groups.tournamentId }).from(groups).where(eq(groups.id, m.groupId));
  return groupMatchWire(m, await usersById(x, g.t, nestedIds(m), request));
}

/** `GroupSerializer`: участники ранжированы по итогам (место), а отдаются по посеву; матчи — по номеру. */
export async function serializeGroups(x: Exec, rows: GroupRow[], request?: Request) {
  if (!rows.length) return [];
  const ids = rows.map((g) => g.id);
  const members = await x.select().from(groupParts).where(inArray(groupParts.groupId, ids))
    .orderBy(desc(groupParts.points), desc(groupParts.wins), desc(groupParts.diff), asc(groupParts.id));
  const ms = await x.select().from(groupMatches).where(inArray(groupMatches.groupId, ids)).orderBy(asc(groupMatches.matchNumber), asc(groupMatches.id));
  const u = await usersById(x, rows[0].tournamentId, [...members.map((p) => p.userId), ...ms.flatMap(nestedIds)], request);
  const absentByTournament = new Map<string, Set<string>>();
  for (const tid of new Set(rows.map((g) => g.tournamentId))) absentByTournament.set(tid, await absentUserIds(x, tid));
  return rows.map((g) => {
    const absent = absentByTournament.get(g.tournamentId)!;
    const mine = members.filter((p) => p.groupId === g.id).map((p, i) => ({ ...p, place: i + 1 }));
    mine.sort((a, b) => a.seed - b.seed || a.id - b.id);
    return {
      id: g.id, name: g.name, order: g.order,
      participants: mine.map((p) => ({
        id: p.id, user: pick(u, p.userId), seed: p.seed, points: p.points, wins: p.wins, losses: p.losses, diff: p.diff, place: p.place, is_absent: absent.has(p.userId),
      })),
      matches: ms.filter((m) => m.groupId === g.id).map((m) => groupMatchWire(m, u)),
    };
  });
}

export const tournamentGroups = (x: Exec, tournamentId: string) =>
  x.select().from(groups).where(eq(groups.tournamentId, tournamentId)).orderBy(asc(groups.order), asc(groups.id));
export const tournamentMatches = (x: Exec, tournamentId: string) =>
  x.select().from(matches).where(eq(matches.tournamentId, tournamentId)).orderBy(asc(matches.roundNumber), asc(matches.matchNumber), asc(matches.id));

/** `TournamentTableSerializer`. */
export const tableWire = (t: typeof tables.$inferSelect) =>
  ({ id: t.id, number: t.number, name: t.name, display_name: t.name || `Стол ${t.number}`, is_active: t.isActive });

// ── Отпечаток для опроса ─────────────────────────────────────────────

const cell = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const rowsOf = (rows: unknown[][]) => rows.map((r) => r.map(cell).join(',')).join(';');

/** Дешёвый отпечаток всего, что меняется вживую: состав, счёт и статусы матчей, столы, итоги групп.
    Строка та же, что у Django (`_tournament_revision`), — отпечаток совпадает. */
export async function revision(x: Exec, t: typeof tournaments.$inferSelect) {
  const [agg] = await x.select({ n: count(), mx: max(participants.id) }).from(participants).where(eq(participants.tournamentId, t.id));
  const ms = await x.select().from(matches).where(eq(matches.tournamentId, t.id)).orderBy(asc(matches.id));
  const gms = await x.select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId)).where(eq(groups.tournamentId, t.id)).orderBy(asc(groupMatches.id));
  const gps = await x.select({ p: groupParts }).from(groupParts).innerJoin(groups, eq(groups.id, groupParts.groupId)).where(eq(groups.tournamentId, t.id)).orderBy(asc(groupParts.id));
  const live = (m: MatchRow | GroupMatchRow) => [m.id, m.status, m.score1, m.score2, m.tableNumber, m.winnerId, m.proposedScore1, m.proposedScore2, m.proposedById];
  const parts = [
    t.status,
    `p:${agg.n}:${agg.mx === null ? 'None' : agg.mx}`,
    'm:' + rowsOf(ms.map(live)),
    'gm:' + rowsOf(gms.map((r) => live(r.m))),
    'gp:' + rowsOf(gps.map(({ p }) => [p.id, p.points, p.wins, p.losses, p.diff])),
  ];
  return createHash('md5').update(parts.join('|'), 'utf8').digest('hex').slice(0, 16);
}

type PkCtx = { params: Promise<{ pk: string }> };

/** GET /api/tournaments/<pk>/state/?rev= — снимок для опроса (открыт всем). */
export const stateRoute = withUser(async (request, ctx: PkCtx, user) => {
  const x = db();
  const t = await tournamentRow(x, (await ctx.params).pk);
  if (!t) return notFound();
  const rev = await revision(x, t);
  if (new URL(request.url).searchParams.get('rev') === rev) return json({ rev, changed: false });
  const parts = await x.select().from(participants).where(eq(participants.tournamentId, t.id)).orderBy(asc(participants.joinedAt), asc(participants.id));
  return json({
    rev,
    changed: true,
    tournament: await serializeTournament(x, t, request, user),
    participants: await serializeParticipants(x, parts, request),
    matches: await serializeMatches(x, await tournamentMatches(x, t.id), request),
    groups: await serializeGroups(x, await tournamentGroups(x, t.id), request),
  });
});

/** GET /api/tournaments/<pk>/matches/ */
export const matchesRoute = withLogin(async (request, ctx: PkCtx) => {
  const x = db();
  const t = await tournamentRow(x, (await ctx.params).pk);
  if (!t) return notFound();
  return json(await serializeMatches(x, await tournamentMatches(x, t.id), request));
});

/** GET /api/tournaments/<pk>/groups/ */
export const groupsRoute = withLogin(async (request, ctx: PkCtx) => {
  const x = db();
  const t = await tournamentRow(x, (await ctx.params).pk);
  if (!t) return notFound();
  return json(await serializeGroups(x, await tournamentGroups(x, t.id), request));
});

/** GET /api/tournaments/score-log/?club_id=|tournament_id= — кто вносил и менял счёт; staff или администратор клуба. */
export const scoreLogRoute = withLogin(async (request, _ctx, user) => {
  const q = new URL(request.url).searchParams;
  const clubId = q.get('club_id');
  const tournamentId = q.get('tournament_id');
  if (!clubId && !tournamentId) return json({ detail: 'Укажите club_id.' }, { status: 400 });
  const x = db();
  let club: string | null = null;
  let where;
  if (tournamentId) {
    const t = await tournamentRow(x, tournamentId);
    if (!t) return notFound();
    club = t.clubId;
    where = eq(scoreLog.tournamentId, t.id);
  } else {
    club = isUuid(clubId!) ? clubId : null;
    const ids = club ? (await x.select({ id: tournaments.id }).from(tournaments).where(eq(tournaments.clubId, club))).map((r) => r.id) : [];
    where = inArray(scoreLog.tournamentId, ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
  }
  const admin = !!club && (await x.select({ id: clubsClubadmin.id }).from(clubsClubadmin).where(and(eq(clubsClubadmin.clubId, club), eq(clubsClubadmin.userId, user.id))).limit(1)).length > 0;
  if (!user.isStaff && !admin) return json({ detail: 'Нет прав.' }, { status: 403 });
  const rows = await x.select({ l: scoreLog, name: tournaments.name }).from(scoreLog).innerJoin(tournaments, eq(tournaments.id, scoreLog.tournamentId))
    .where(where).orderBy(desc(scoreLog.createdAt), desc(scoreLog.id)).limit(200);
  return json(rows.map(({ l, name }) => ({
    id: l.id, tournament: l.tournamentId, tournament_name: name, kind: l.kind, match_label: l.matchLabel, player1_name: l.player1Name,
    player2_name: l.player2Name, score1: l.score1, score2: l.score2, winner_name: l.winnerName, entered_by_name: l.enteredByName,
    action: l.action, created_at: isoDateTime(l.createdAt),
  })));
});

/** GET /api/tournaments/my/active-match/ — матч, за которым человек должен быть сейчас. */
export const activeMatchRoute = withLogin(async (_request, _ctx, user: User) => {
  const x = db();
  const mineWhere = <T extends typeof matches | typeof groupMatches>(tbl: T) =>
    and(inArray(tbl.status, [IN_PROGRESS, SCORE_PROPOSED]), or(eq(tbl.player1Id, user.id), eq(tbl.player2Id, user.id)));
  const card = async (m: MatchRow | GroupMatchRow, tournamentId: string, extra: Record<string, unknown>) => {
    const opponentId = m.player1Id === user.id ? m.player2Id : m.player1Id;
    const [t] = await x.select({ name: tournaments.name }).from(tournaments).where(eq(tournaments.id, tournamentId));
    const opponent = opponentId ? (await sideUsers(x, tournamentId, [opponentId])).get(opponentId) : null;
    const proposed = m.status === SCORE_PROPOSED;
    return {
      ...extra, tournament_id: tournamentId, tournament_name: t.name, match_id: m.id, ...('groupId' in m ? { group_id: m.groupId } : {}),
      table_number: m.tableNumber, opponent_name: opponent ? opponent.name : null, your_name: user.name, you_is_player1: m.player1Id === user.id,
      status: m.status, i_proposed: proposed && m.proposedById === user.id, awaiting_my_confirmation: proposed && !!m.proposedById && m.proposedById !== user.id,
      proposed_score1: m.proposedScore1, proposed_score2: m.proposedScore2,
    };
  };
  const [bracket] = await x.select().from(matches).where(mineWhere(matches)).orderBy(asc(matches.tableNumber), asc(matches.id)).limit(1);
  if (bracket) return json({ active_match: await card(bracket, bracket.tournamentId, { kind: 'bracket' }) });
  const [group] = await x.select({ m: groupMatches, tid: groups.tournamentId }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
    .where(mineWhere(groupMatches)).orderBy(asc(groupMatches.tableNumber), asc(groupMatches.id)).limit(1);
  if (group) return json({ active_match: await card(group.m, group.tid, { kind: 'group' }) });
  return json({ active_match: null });
});
