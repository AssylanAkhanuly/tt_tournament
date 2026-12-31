import { randomUUID } from 'node:crypto';

import { and, asc, eq, ne } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import {
  nationalNationalteammember as nationalMembers, ratingRatingprofile, tournamentsGroupmatch as groupMatches, tournamentsGroupparticipant as groupParts,
  tournamentsScorelog as scoreLog, tournamentsTournament as tournaments, tournamentsTournamentgroup as groups,
} from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { enroll, RATING_TABLES, tournament } from '../testing/rating';
import * as schedule from './schedule';
import { myTableRoute, scoringPostRoute, scoringRoute, validGame } from './scoring';

/* Перенос back/tournaments/tests/test_scoring.py ✳ (29.11.2026) — счёт матча судьёй стола: правила
   партии, «Мой стол», только судья матча, счёт из партий, после подтверждения правит главный судья. */

withTestDatabase([...RATING_TABLES, 'national_nationalteammember', 'tournaments_scorelog']);

type GM = typeof groupMatches.$inferSelect;
let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
  const t0 = await tournament(admin.id, { name: 'Кубок', status: 'open', format: 'group_playoff', groupSize: 4, poolCount: 1, gamesToWin: 3, startsAt: '2026-11-14T12:00:00+05:00' });
  const chief = await makeUser({ name: 'Главный', roles: ['referee'] });
  await grant(chief.id, 'chief_referee', 'tournament', t0.id);
  const referees = [];
  for (let i = 0; i < 2; i++) {
    const r = await makeUser({ name: `Судья ${i}`, roles: ['referee'] });
    await grant(r.id, 'referee', 'tournament', t0.id);
    referees.push(r);
  }
  for (let i = 0; i < 4; i++) await enroll(t0.id, (await makeUser({ name: `Игрок ${i}` })).id);
  await db().transaction(async (tx) => {
    const read = async () => (await tx.select().from(tournaments).where(eq(tournaments.id, t0.id)))[0];
    await schedule.build(tx, await read(), { tables: 2, matchMinutes: 30, days: [{ date: '2026-11-14', start: '10:00', end: '18:00' }] });
    await schedule.finalize(tx, await read());
  });
  const [{ m }] = await db().select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
    .where(eq(groups.tournamentId, t0.id)).orderBy(asc(groupMatches.scheduledAt), asc(groupMatches.id)).limit(1);
  return { t: t0, admin, chief, referees, m };
}
beforeEach(async () => { w = await makeWorld(); });

const params = (m: GM = w.m) => ({ pk: w.t.id, matchId: String(m.id) });
const act = (user: string, body: Record<string, unknown>, m: GM = w.m) => callJson(scoringPostRoute, { user, body, params: params(m) });
const seen = (user: string, m: GM = w.m) => callJson(scoringRoute, { user, params: params(m) });
const myTable = (user: string) => callJson(myTableRoute, { user });
const ref = () => w.m.refereeId!;

describe('game rules', () => {
  it.each([
    [11, 9, true], [11, 0, true], [12, 10, true], [15, 13, true], [9, 11, true],
    [11, 10, false], [10, 8, false], [12, 9, false], [13, 10, false], [11, 11, false], [-1, 11, false],
  ])('%i : %i → %s', (a, b, ok) => {
    expect(validGame(a, b)).toBe(ok);
  });
});

describe('table referee scoring', () => {
  it('my table lists only my matches of sent schedules', async () => {
    const r = await myTable(ref());
    expect(r.status).toBe(200);
    const ids = new Set(r.data.matches.map((x: { id: number }) => x.id));
    expect(ids.has(w.m.id)).toBe(true);
    expect(ids).toEqual(new Set((await db().select().from(groupMatches).where(eq(groupMatches.refereeId, ref()))).map((x) => x.id)));
    await db().update(tournaments).set({ scheduleStatus: 'draft' }).where(eq(tournaments.id, w.t.id));
    expect((await myTable(ref())).data.matches).toEqual([]);
  });

  it('only the assigned referee scores', async () => {
    const other = w.referees.find((r) => r.id !== ref())!;
    expect((await act(other.id, { action: 'start' })).status).toBe(403);
    expect((await act(w.chief.id, { action: 'game', a: 11, b: 5 })).status).toBe(403);
    const r = await act(ref(), { action: 'start' });
    expect([r.status, r.data.status, r.data.can_score]).toEqual([200, 'in_progress', true]);
  });

  it('games are public at once and the match score follows the games', async () => {
    expect((await act(ref(), { action: 'game', a: 11, b: 10 })).status).toBe(400);
    await act(ref(), { action: 'game', a: 11, b: 7 });
    await act(ref(), { action: 'game', a: 9, b: 11 });
    const s = (await seen(w.admin.id)).data;
    expect([s.status, s.games, s.score1, s.score2]).toEqual(['in_progress', [[11, 7], [9, 11]], 1, 1]);
    const early = await act(ref(), { action: 'submit' });
    expect(early.status).toBe(400);
    expect(early.data.detail).toContain('1 : 1');
    await act(ref(), { action: 'game', a: 12, b: 10 });
    await act(ref(), { action: 'undo' });
    expect((await seen(ref())).data.games).toEqual([[11, 7], [9, 11]]);
    await act(ref(), { action: 'game', a: 12, b: 10 });
    await act(ref(), { action: 'game', a: 11, b: 3 });
    expect((await act(ref(), { action: 'game', a: 11, b: 3 })).status).toBe(400);
    const r = await act(ref(), { action: 'submit' });
    expect(r.status).toBe(200);
    expect([r.data.status, r.data.score1, r.data.score2, r.data.winner_id, r.data.can_score]).toEqual(['finished', 3, 1, w.m.player1Id, false]);
    expect(r.data.result_by).toBe(w.referees.find((x) => x.id === ref())!.name);
    const [gp] = await db().select().from(groupParts).where(and(eq(groupParts.groupId, w.m.groupId), eq(groupParts.userId, w.m.player1Id)));
    expect([gp.wins, gp.points, gp.diff]).toEqual([1, 2, 2]);
  });

  it('the referee fixes a recorded game before submit', async () => {
    await act(ref(), { action: 'game', a: 11, b: 7 });
    await act(ref(), { action: 'game', a: 9, b: 11 });
    let d = (await act(ref(), { action: 'set_game', index: 0, a: 8, b: 11 })).data;
    expect([d.games, d.score1, d.score2]).toEqual([[[8, 11], [9, 11]], 0, 2]);
    expect((await act(ref(), { action: 'set_game', index: 1, a: 11, b: 10 })).status).toBe(400);
    expect((await act(ref(), { action: 'set_game', index: 5, a: 11, b: 3 })).status).toBe(400);
    d = (await act(ref(), { action: 'set_game', index: 2, a: 3, b: 11 })).data;
    expect([d.score1, d.score2]).toEqual([0, 3]);
    await act(ref(), { action: 'set_game', index: 0, a: 11, b: 8 });
    await act(ref(), { action: 'set_game', index: 2, a: 11, b: 9 });
    await act(ref(), { action: 'game', a: 9, b: 11 });
    expect((await seen(ref())).data.games).toEqual([[11, 8], [9, 11], [11, 9], [9, 11]]);
    const r = await act(ref(), { action: 'set_game', index: 1, a: 11, b: 9 });
    expect(r.status).toBe(400);
    expect(r.data.detail).toContain('лишняя');
    await act(ref(), { action: 'game', a: 11, b: 5 });
    expect((await act(ref(), { action: 'submit' })).status).toBe(200);
    expect((await act(ref(), { action: 'set_game', index: 0, a: 5, b: 11 })).status).toBe(400);
    const other = w.referees.find((r2) => r2.id !== ref())!;
    const [m2] = await db().select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
      .where(and(eq(groups.tournamentId, w.t.id), ne(groupMatches.refereeId, other.id), ne(groupMatches.id, w.m.id))).limit(1);
    if (m2) expect((await act(other.id, { action: 'set_game', index: 0, a: 11, b: 3 }, m2.m)).status).toBe(403);
  });

  it('the result-only short path', async () => {
    expect((await act(ref(), { action: 'submit', score1: 3, score2: 3 })).status).toBe(400);
    expect((await act(ref(), { action: 'submit', score1: 2, score2: 1 })).status).toBe(400);
    const d = (await act(ref(), { action: 'submit', score1: 1, score2: 3 })).data;
    expect([d.status, d.games, d.winner_id]).toEqual(['finished', [], w.m.player2Id]);
  });

  it('after submit only the chief corrects', async () => {
    await act(ref(), { action: 'submit', score1: 3, score2: 0 });
    const r = await act(ref(), { action: 'game', a: 11, b: 9 });
    expect(r.status).toBe(400);
    expect(r.data.detail).toContain('главный судья');
    expect((await act(ref(), { action: 'correct', score1: 3, score2: 1 })).status).toBe(403);
    expect((await seen(w.chief.id)).data.can_correct).toBe(true);
    expect((await act(w.chief.id, { action: 'correct', games: [[11, 9], [11, 9]], reason: 'опечатка' })).status).toBe(400);
    // Правка — с основанием ✳ (30.11.2026): без него не принимается, с ним — пишется в журнал счёта.
    const bare = await act(w.chief.id, { action: 'correct', games: [[5, 11], [11, 9], [9, 11], [7, 11]] });
    expect([bare.status, bare.data.detail]).toEqual([400, 'Укажите основание правки.']);
    const d = (await act(w.chief.id, { action: 'correct', games: [[5, 11], [11, 9], [9, 11], [7, 11]], reason: 'перепутали стороны' })).data;
    expect([d.score1, d.score2, d.winner_id, d.result_by]).toEqual([1, 3, w.m.player2Id, 'Главный']);
    const [log] = (await db().select().from(scoreLog).where(eq(scoreLog.tournamentId, w.t.id))).filter((l) => l.action === 'correct');
    expect([log.reason, log.score1, log.score2, log.enteredByName]).toEqual(['перепутали стороны', 1, 3, 'Главный']);
    const [gp] = await db().select().from(groupParts).where(and(eq(groupParts.groupId, w.m.groupId), eq(groupParts.userId, w.m.player2Id)));
    expect([gp.wins, gp.points]).toEqual([1, 2]);
  });

  it('a finished tournament is closed', async () => {
    await db().update(tournaments).set({ status: 'finished' }).where(eq(tournaments.id, w.t.id));
    expect((await act(ref(), { action: 'start' })).status).toBe(400);
    expect((await myTable(ref())).data.matches).toEqual([]);
  });

  it('board players carry figure and sex', async () => {
    await db().insert(ratingRatingprofile).values({
      userId: w.m.player1Id, value: '500.00', origin: 'new', startValue: '1.00', matchesPlayed: 0, wins: 0, losses: 0, noShows: 0, status: 'no_matches',
      sex: 'f', birthYear: 2006, region: 'Алматы', updatedAt: new Date().toISOString(), ittfPosition: null, lastMatchAt: null, birthDate: null, removedAt: null,
    });
    await db().insert(nationalMembers).values({
      id: randomUUID(), userId: w.m.player1Id, figure: 'national/figures/p1.png', avatar: '', squad: 'main', ageGroup: 'adult', addedAt: new Date().toISOString(), addedById: null, personalCoachId: null,
    });
    const d = (await seen(ref())).data;
    expect([d.player1.figure, d.player1.sex, d.player1.region]).toEqual(['/media/national/figures/p1.png', 'f', 'Алматы']);
    expect([d.player2.figure, d.player2.sex]).toEqual([null, '']);
    const mine = (await myTable(ref())).data.matches.find((x: { id: number }) => x.id === w.m.id);
    expect(mine.player1.figure).toBe('/media/national/figures/p1.png');
  });
});
