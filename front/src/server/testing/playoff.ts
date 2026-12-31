import { and, asc, eq, isNotNull, ne } from 'drizzle-orm';

import { db } from '../db/client';
import { tournamentsGroupmatch as groupMatches, tournamentsMatch as matches, tournamentsTournament as tournaments, tournamentsTournamentgroup as groups } from '../db/schema';
import * as schedule from '../tournaments/schedule';
import { scoringPostRoute } from '../tournaments/scoring';
import { grant, makeUser } from './factories';
import { callJson } from './http';
import { enroll, tournament } from './rating';

/* Турнир «группы + плей-офф» по расписанию для тестов ✳ (30.11.2026): главный судья, секретарь и заместитель,
   судьи стола, спортсмены; расписание собрано и отправлено. Дальше тест играет группы и плей-офф ручкой
   счёта судьи стола — тем же путём, что на экране. */

export const PLAYOFF_TABLES = [
  'users_user', 'users_role', 'rating_ratingparams', 'rating_ratingprofile', 'rating_ratingentry', 'tournaments_tournament',
  'tournaments_tournamentparticipant', 'tournaments_match', 'tournaments_groupmatch', 'tournaments_tournamentgroup',
  'tournaments_groupparticipant', 'tournaments_tournamentagecategory', 'clubs_clubadmin', 'tournaments_scorelog',
  'tournaments_authoritylog', 'national_nationalteammember', 'tournaments_publication',
];

export const DAY = { date: '2026-11-14', start: '10:00', end: '18:00' };

export async function scheduledWorld(o: {
  players?: number; groupSize?: number; refs?: number; tables?: number; isRating?: boolean; refereePlays?: boolean; format?: string; finalize?: boolean;
  noTableReferees?: boolean;
} = {}) {
  const { players: n = 8, groupSize = 4, refs: r = 3, tables = 2, isRating = true, refereePlays = false, format = 'group_playoff', finalize = true, noTableReferees = false } = o;
  const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const t0 = await tournament(admin.id, {
    name: 'Кубок', status: 'open', format, groupSize, gamesToWin: 3, isRating,
    poolCount: Math.ceil((n + Number(refereePlays)) / groupSize), poolAdvance: Math.min(2, groupSize - 1), finalFormat: 'single_elimination',
    // Сетка «до двух поражений» — полный лист федерации: матч за 3-е и встречи за места.
    noThirdPlaceMatch: format !== 'double_elimination', playPlaces: format === 'double_elimination', startsAt: '2026-11-14T12:00:00+05:00', noTableReferees,
  });
  const chief = await makeUser({ name: 'Главный', roles: ['referee'] });
  await grant(chief.id, 'chief_referee', 'tournament', t0.id);
  const secretary = await makeUser({ name: 'Секретарь', roles: ['referee'] });
  await grant(secretary.id, 'chief_secretary', 'tournament', t0.id);
  const referees = [];
  for (let i = 0; i < r; i++) {
    const u = await makeUser({ name: `Судья ${i}`, roles: ['referee'] });
    await grant(u.id, 'referee', 'tournament', t0.id);
    referees.push(u);
  }
  const players = [];
  for (let i = 0; i < n; i++) {
    const u = await makeUser({ name: `Игрок ${String(i).padStart(2, '0')}` });
    await enroll(t0.id, u.id);
    players.push(u);
  }
  // Один человек бывает и судьёй стола, и игроком (QUESTIONS 17.3): судья 0 — ещё и участник.
  if (refereePlays && referees.length) {
    await enroll(t0.id, referees[0].id);
    players.push(referees[0]);
  }
  await db().transaction(async (tx) => {
    const read = async () => (await tx.select().from(tournaments).where(eq(tournaments.id, t0.id)))[0];
    await schedule.build(tx, await read(), { tables, matchMinutes: 30, days: [DAY] });
    if (finalize) await schedule.finalize(tx, await read());
  });
  return { t: t0, admin, chair, chief, secretary, referees, players };
}
export type World = Awaited<ReturnType<typeof scheduledWorld>>;

export const groupMatchesOf = async (tid: string) =>
  (await db().select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
    .where(eq(groups.tournamentId, tid)).orderBy(asc(groupMatches.scheduledAt), asc(groupMatches.id))).map((r) => r.m);

export const playoffMatchesOf = (tid: string) =>
  db().select().from(matches).where(eq(matches.tournamentId, tid)).orderBy(asc(matches.roundNumber), asc(matches.matchNumber));

/** Ручка счёта судьи стола; у матча плей-офф — отрицательный номер (ENGINE.md). */
export const score = (w: World, user: string, matchId: number | string, body: Record<string, unknown>) =>
  callJson(scoringPostRoute, { user, body, params: { pk: w.t.id, matchId: String(matchId) } });

/** Сыграть группы: каждый матч подтверждает его судья стола, 3 : 1 в пользу первого игрока. `leave` — сколько
    последних матчей оставить несыгранными, `winner` — кто выигрывает все свои. */
export async function playGroups(w: World, leave = 0, winner = '') {
  const all = await groupMatchesOf(w.t.id);
  for (const m of all.slice(0, all.length - leave)) {
    const [score1, score2] = winner && m.player2Id === winner ? [1, 3] : [3, 1];
    const r = await score(w, m.refereeId!, m.id, { action: 'submit', score1, score2 });
    if (r.status !== 200) throw new Error(`группа: ${r.status} ${JSON.stringify(r.data)}`);
  }
}

/** Сыграть готовые матчи плей-офф по кругам, пока они есть: 3 : 1 в пользу первого игрока. */
export async function playPlayoff(w: World) {
  for (;;) {
    const [m] = await db().select().from(matches).where(and(
      eq(matches.tournamentId, w.t.id), ne(matches.status, 'finished'), isNotNull(matches.player1Id), isNotNull(matches.player2Id),
    )).orderBy(asc(matches.roundNumber), asc(matches.matchNumber)).limit(1);
    if (!m) return;
    const r = await score(w, m.refereeId!, -m.id, { action: 'submit', score1: 3, score2: 1 });
    if (r.status !== 200) throw new Error(`плей-офф: ${r.status} ${JSON.stringify(r.data)}`);
  }
}
