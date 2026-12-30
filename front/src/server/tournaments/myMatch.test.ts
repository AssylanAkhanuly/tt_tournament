import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsTournament as tournaments } from '../db/schema';
import { applyTournament } from '../rating/services';
import { withTestDatabase } from '../testing/db';
import { callJson } from '../testing/http';
import { groupMatchesOf, PLAYOFF_TABLES, score, scheduledWorld, type World } from '../testing/playoff';
import { enroll, knownParams, play, tournament } from '../testing/rating';
import { myMatchRoute, pickMatches } from './myMatch';

/* «Мой матч» спортсмена ✳ (30.11.2026, flows/14 Э14.5): идёт, следующий и последний сыгранный матч в
   идущих турнирах; соперник — с рейтингом и личными встречами. */

withTestDatabase(PLAYOFF_TABLES);

let w: World;
beforeEach(async () => {
  await knownParams();
  w = await scheduledWorld({ players: 4, groupSize: 4, refs: 1, tables: 1 });
});

const me = () => w.players[0];
const view = async (user = me().id) => (await callJson(myMatchRoute, { user })).data;
const mineInOrder = async () => (await groupMatchesOf(w.t.id)).filter((m) => m.player1Id === me().id || m.player2Id === me().id);

describe('pickMatches', () => {
  const m = (id: number, status: string, at: string | null, result: string | null = null) => ({ id, status, scheduled_at: at, result_at: result });
  it('live first, next is the earliest pending, last is the latest result', () => {
    const all = [
      m(3, 'pending', '2026-11-14T12:00'), m(1, 'pending', '2026-11-14T10:00'), m(2, 'in_progress', '2026-11-14T11:00'),
      m(4, 'finished', '2026-11-14T09:00', '2026-11-14T09:40'), m(5, 'finished', '2026-11-14T08:00', '2026-11-14T08:40'), m(-6, 'pending', null),
    ];
    const p = pickMatches(all);
    expect([p.current?.id, p.next?.id, p.last?.id]).toEqual([2, 1, 4]);
  });
  it('a match called to a table goes before an earlier one of another tournament', () => {
    expect(pickMatches([m(1, 'pending', '2026-12-31T09:40'), { ...m(2, 'pending', '2026-12-31T10:00'), called_at: '2026-12-31T09:35' }]).next?.id).toBe(2);
  });
  it('a match without time goes after timed ones; nothing — nulls', () => {
    expect(pickMatches([m(-6, 'pending', null), m(7, 'pending', '2026-11-15T10:00')]).next?.id).toBe(7);
    expect(pickMatches([])).toEqual({ current: null, next: null, last: null });
  });
});

describe('my match', () => {
  it('before play: no live match, the next is my earliest by schedule, with table, time and opponent', async () => {
    const [first] = await mineInOrder();
    const v = await view();
    expect(v.current).toBeNull();
    expect(v.last).toBeNull();
    expect(v.next).toMatchObject({ id: first.id, tournament: { id: w.t.id, name: 'Кубок' }, table: first.tableNumber, status: 'pending', games_to_win: 3 });
    expect(v.next.scheduled_at).not.toBeNull();
    const opponentId = first.player1Id === me().id ? first.player2Id : first.player1Id;
    expect(v.next.opponent).toMatchObject({ id: opponentId, wins: 0, losses: 0 });
  });

  it('the referee starts and records a game — it is live with the game score; after the result — last, and the next one moves on', async () => {
    const [first, second] = await mineInOrder();
    const ref = first.refereeId!;
    expect((await score(w, ref, first.id, { action: 'start' })).status).toBe(200);
    expect((await score(w, ref, first.id, { action: 'game', a: 11, b: 7 })).status).toBe(200);
    let v = await view();
    expect(v.current).toMatchObject({ id: first.id, status: 'in_progress', games: [[11, 7]], score1: 1, score2: 0 });
    expect(v.next.id).toBe(second.id);

    for (const g of [[11, 5], [11, 9]]) expect((await score(w, ref, first.id, { action: 'game', a: g[0], b: g[1] })).status).toBe(200);
    expect((await score(w, ref, first.id, { action: 'submit' })).status).toBe(200);
    v = await view();
    expect(v.current).toBeNull();
    expect(v.last).toMatchObject({ id: first.id, status: 'finished', score1: 3, score2: 0, winner_id: first.player1Id });
    expect(v.next.id).toBe(second.id);
  });

  it('opponent: rating and head-to-head from the rating history', async () => {
    const [first] = await mineInOrder();
    const opponentId = first.player1Id === me().id ? first.player2Id! : first.player1Id!;
    const past = await tournament(w.admin.id, { name: 'Прошлый турнир', status: 'finished', isRating: true });
    await enroll(past.id, me().id);
    await enroll(past.id, opponentId);
    await play(past.id, me().id, opponentId, 3, 1, 1);
    await play(past.id, opponentId, me().id, 3, 2, 2);
    await play(past.id, me().id, opponentId, 3, 0, 3);
    await applyTournament(db(), past);
    const opp = (await view()).next.opponent;
    expect([opp.wins, opp.losses]).toEqual([2, 1]);
    expect(Number(opp.rating)).toBeGreaterThan(0);
  });

  it('a finished tournament is not «my match»; someone outside the tournament has nothing', async () => {
    expect((await view(w.referees[0].id))).toEqual({ current: null, next: null, last: null });
    await db().update(tournaments).set({ status: 'finished' }).where(eq(tournaments.id, w.t.id));
    expect(await view()).toEqual({ current: null, next: null, last: null });
  });

  it('only logged in', async () => {
    expect((await callJson(myMatchRoute, {})).status).toBe(401);
  });
});
