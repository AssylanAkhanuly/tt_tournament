import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingentry as entries, ratingRatingprofile as profiles, tournamentsMatch as matches, tournamentsTournament as tournaments, usersUser } from '../db/schema';
import { registerCorrection } from '../rating/services';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { card, enroll, RATING_TABLES, reload, tournament } from '../testing/rating';
import * as routes from './scheduleRoutes';

/* Перенос back/tournaments/tests/test_manual_results.py ✳ (29.11.2026) — результаты без расписания:
   выбор способа, ввод матча, итог без счёта, завершение с пересчётом рейтинга и возврат последнего. */

withTestDatabase(RATING_TABLES);

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const t = await tournament(admin.id, { name: 'Кубок', status: 'open', format: 'group_playoff', poolCount: 1, gamesToWin: 3 });
  const chief = await makeUser({ name: 'Главный', roles: ['referee'] });
  await grant(chief.id, 'chief_referee', 'tournament', t.id);
  const referee = await makeUser({ name: 'Судья стола', roles: ['referee'] });
  await grant(referee.id, 'referee', 'tournament', t.id);
  const players = [];
  for (let i = 0; i < 4; i++) {
    const p = await makeUser({ name: `Игрок ${i}`, roles: ['player'] });
    await enroll(t.id, p.id);
    players.push(p);
  }
  const stranger = await makeUser({ name: 'Чужой', roles: ['player'] });
  return { t, admin, chair, chief, referee, players, stranger };
}
beforeEach(async () => { w = await makeWorld(); });

type Tid = { id: string };
const get = (user: string, t: Tid = w.t) => callJson(routes.scheduleRoute, { user, params: { pk: t.id } });
const manualOn = (user: string, t: Tid = w.t, on: unknown = true) => callJson(routes.manualModeRoute, { user, body: { on }, params: { pk: t.id } });
const addMatch = (user: string, a: Tid, b: Tid, sa: unknown, sb: unknown, t: Tid = w.t) =>
  callJson(routes.manualAddRoute, { user, body: { a: a.id, b: b.id, score_a: sa, score_b: sb }, params: { pk: t.id } });
const finish = (user: string, t: Tid = w.t) => callJson(routes.manualFinishRoute, { user, body: {}, params: { pk: t.id } });
const unfinish = (user: string, t: Tid = w.t) => callJson(routes.manualUnfinishRoute, { user, body: {}, params: { pk: t.id } });
const removeMatch = (user: string, id: number) => callJson(routes.manualRemoveRoute, { user, method: 'DELETE', params: { pk: w.t.id, matchId: String(id) } });
const matchEntries = async (tid: string, reverted?: boolean) =>
  db().select({ e: entries, userId: profiles.userId }).from(entries).innerJoin(profiles, eq(profiles.id, entries.profileId))
    .where(and(eq(entries.tournamentId, tid), reverted === undefined ? undefined : eq(entries.isReverted, reverted)));

describe('manual results', () => {
  it('no mode chosen yet — both are available', async () => {
    let r = await get(w.chief.id);
    expect([r.data.mode, r.data.can_manual, r.data.can_build]).toEqual(['', true, true]);
    r = await get(w.chair.id);
    expect([r.data.can_manual, r.data.can_build]).toEqual([true, true]); // председатель ГСК собирает расписание сам
    expect(r.data.players.map((p: { name: string }) => p.name).sort()).toEqual(['Игрок 0', 'Игрок 1', 'Игрок 2', 'Игрок 3']);
  });

  it('the chairman enters a match manually', async () => {
    const [a, b] = w.players;
    expect((await manualOn(w.chair.id)).data.mode).toBe('manual');
    const r = await addMatch(w.chair.id, a, b, 3, 1);
    expect(r.status).toBe(200);
    const [m] = r.data.manual_matches;
    expect([m.player1.name, m.player2.name, m.score1, m.score2, m.winner]).toEqual(['Игрок 0', 'Игрок 1', 3, 1, a.id]);
    const [stored] = await db().select().from(matches).where(eq(matches.tournamentId, w.t.id));
    expect([stored.status, stored.winnerId]).toEqual(['finished', a.id]);
  });

  it('after manual entry no schedule is built', async () => {
    const [a, b] = w.players;
    await manualOn(w.chief.id);
    await addMatch(w.chief.id, a, b, 1, 3);
    const r = await callJson(routes.scheduleActionRoute('build'), { user: w.chief.id, body: { tables: 2, match_minutes: 30 }, params: { pk: w.t.id } });
    expect(r.status).toBe(400);
    expect(r.data.detail).toContain('вручную');
    expect((await get(w.chief.id)).data.can_build).toBe(false);
    expect((await reload(w.t.id)).scheduleStatus).toBe('none');
  });

  it('manual mode can be dropped only without matches', async () => {
    const [a, b] = w.players;
    await manualOn(w.chief.id);
    expect((await manualOn(w.chief.id, w.t, false)).data.mode).toBe('');
    await manualOn(w.chief.id);
    await addMatch(w.chief.id, a, b, 3, 0);
    expect((await manualOn(w.chief.id, w.t, false)).status).toBe(400);
    expect((await reload(w.t.id)).resultsMode).toBe('manual');
  });

  it('with a schedule — no manual mode', async () => {
    await grant((await makeUser()).id, 'referee', 'tournament', w.t.id);
    await callJson(routes.scheduleActionRoute('build'), { user: w.chief.id, body: { tables: 2, match_minutes: 30 }, params: { pk: w.t.id } });
    expect((await reload(w.t.id)).scheduleStatus).toBe('draft');
    expect((await manualOn(w.chief.id)).status).toBe(400);
  });

  it('score only to N wins and no draws', async () => {
    const [a, b] = w.players;
    await manualOn(w.chief.id);
    for (const [sa, sb] of [[2, 2], [3, 3], [4, 1], [2, 1], [-1, 3]]) expect((await addMatch(w.chief.id, a, b, sa, sb)).status).toBe(400);
    expect(await db().select().from(matches).where(eq(matches.tournamentId, w.t.id))).toHaveLength(0);
  });

  it('only participants and not against oneself', async () => {
    const [a] = w.players;
    await manualOn(w.chief.id);
    expect((await addMatch(w.chief.id, a, w.stranger, 3, 0)).status).toBe(400);
    expect((await addMatch(w.chief.id, a, a, 3, 0)).status).toBe(400);
  });

  it('no match without choosing manual mode', async () => {
    expect((await addMatch(w.chief.id, w.players[0], w.players[1], 3, 0)).status).toBe(400);
  });

  it('table referee and athlete do not enter', async () => {
    const [a, b] = w.players;
    await manualOn(w.chief.id);
    expect((await addMatch(w.referee.id, a, b, 3, 0)).status).toBe(403);
    expect((await addMatch(a.id, a, b, 3, 0)).status).toBe(403);
    expect((await manualOn(w.referee.id)).status).toBe(403);
  });

  it('a match is deleted', async () => {
    const [a, b] = w.players;
    await manualOn(w.admin.id);
    const id = (await addMatch(w.admin.id, a, b, 3, 2)).data.manual_matches[0].id;
    const r = await removeMatch(w.admin.id, id);
    expect([r.status, r.data.manual_matches]).toEqual([200, []]);
  });
});

describe('finishing and rating', () => {
  it('finishing recalculates the participants rating', async () => {
    const [a, b] = w.players;
    await manualOn(w.chair.id);
    await addMatch(w.chair.id, a, b, 3, 1);
    expect((await get(w.chair.id)).data.can_finish).toBe(true);
    const r = await finish(w.chair.id);
    expect(r.status).toBe(200);
    expect((await reload(w.t.id)).status).toBe('finished');
    const rows = new Map((await matchEntries(w.t.id)).filter((x) => x.e.kind === 'match').map((x) => [x.userId, x.e]));
    expect(new Set(rows.keys())).toEqual(new Set([a.id, b.id]));
    expect(Number(rows.get(a.id)!.delta)).toBeGreaterThan(0);
    expect(Number(rows.get(b.id)!.delta)).toBeLessThan(0);
    expect((await card(a.id)).value).toBe(rows.get(a.id)!.after);
    const changes = Object.fromEntries(r.data.rating_changes.map((c: { player: { name: string } }) => [c.player.name, c]));
    expect(Object.keys(changes).sort()).toEqual(['Игрок 0', 'Игрок 1']);
    expect(changes['Игрок 0'].delta).toBe(rows.get(a.id)!.delta);
    expect(r.data.tournament_status).toBe('finished');
    expect([r.data.can_finish, r.data.can_manual]).toEqual([false, false]);
  });

  it('after finishing matches do not change', async () => {
    const [a, b, c] = w.players;
    await manualOn(w.chief.id);
    const id = (await addMatch(w.chief.id, a, b, 3, 0)).data.manual_matches[0].id;
    await finish(w.chief.id);
    expect((await addMatch(w.chief.id, a, c, 3, 0)).status).toBe(400);
    expect((await removeMatch(w.chief.id, id)).status).toBe(400);
    expect((await finish(w.chief.id)).status).toBe(400);
  });

  it('no finishing without matches', async () => {
    await manualOn(w.chief.id);
    expect((await get(w.chief.id)).data.can_finish).toBe(false);
    expect((await finish(w.chief.id)).status).toBe(400);
    expect((await reload(w.t.id)).status).not.toBe('finished');
  });

  it('a non-rating tournament finishes without recalculation', async () => {
    await db().update(tournaments).set({ isRating: false }).where(eq(tournaments.id, w.t.id));
    await manualOn(w.chief.id);
    await addMatch(w.chief.id, w.players[0], w.players[1], 3, 0);
    const r = await finish(w.chief.id);
    expect(r.status).toBe(200);
    expect(await matchEntries(w.t.id)).toHaveLength(0);
    expect(r.data.rating_changes).toEqual([]);
  });

  it('only those who enter may finish', async () => {
    const [a, b] = w.players;
    await manualOn(w.chief.id);
    await addMatch(w.chief.id, a, b, 3, 0);
    expect((await finish(w.referee.id)).status).toBe(403);
    expect((await finish(a.id)).status).toBe(403);
  });
});

describe('return from finished — only the last one', () => {
  const playAndFinish = async (user: string, t: Tid, a: Tid, b: Tid) => {
    await manualOn(user, t);
    await addMatch(user, a, b, 3, 1, t);
    return finish(user, t);
  };

  it('the last finished returns and the rating is reverted', async () => {
    const [a, b] = w.players;
    await playAndFinish(w.chair.id, w.t, a, b);
    const beforeA = Number((await card(a.id)).value);
    expect((await get(w.chair.id)).data.can_unfinish).toBe(true);
    const r = await unfinish(w.chair.id);
    expect(r.status).toBe(200);
    const t = await reload(w.t.id);
    expect([t.status, t.finishedAt]).toEqual(['in_progress', null]);
    expect(await matchEntries(w.t.id, false)).toHaveLength(0);
    expect(await matchEntries(w.t.id, true)).toHaveLength(2);
    expect(Number((await card(a.id)).value)).toBeLessThan(beforeA);
    expect([r.data.tournament_status, r.data.can_unfinish, r.data.can_manual]).toEqual(['in_progress', false, true]);
    expect((await addMatch(w.chair.id, a, b, 3, 0)).status).toBe(200);
    expect((await finish(w.chair.id)).status).toBe(200);
    expect(await matchEntries(w.t.id, false)).toHaveLength(4);
  });

  it('only the last finished can be returned', async () => {
    const [a, b, c, d] = w.players;
    await playAndFinish(w.chair.id, w.t, a, b);
    const second = await tournament(w.admin.id, { name: 'Второй', status: 'open', gamesToWin: 3 });
    for (const p of [c, d]) await enroll(second.id, p.id);
    await playAndFinish(w.chair.id, second, c, d);
    expect((await get(w.chair.id)).data.can_unfinish).toBe(false);
    const r = await unfinish(w.chair.id);
    expect(r.status).toBe(400);
    expect(r.data.detail).toContain('последний');
    expect((await reload(w.t.id)).status).toBe('finished');
    expect((await unfinish(w.chair.id, second)).status).toBe(200);
    expect((await unfinish(w.chair.id)).status).toBe(200);
  });

  it('no return when the rating was corrected after the tournament', async () => {
    const [a, b] = w.players;
    await playAndFinish(w.chair.id, w.t, a, b);
    await registerCorrection(db(), a.id, 1.5, 'ошибка в листе', w.chair.id);
    expect((await unfinish(w.chair.id)).status).toBe(400);
    expect((await reload(w.t.id)).status).toBe('finished');
  });

  it('an unfinished one is not returned, and outsiders cannot', async () => {
    const [a, b] = w.players;
    await manualOn(w.chief.id);
    await addMatch(w.chief.id, a, b, 3, 1);
    expect((await unfinish(w.chief.id)).status).toBe(400);
    await finish(w.chief.id);
    expect((await unfinish(w.referee.id)).status).toBe(403);
    expect((await unfinish(a.id)).status).toBe(403);
    expect((await unfinish(w.chief.id)).status).toBe(200);
  });
});

describe('result without score', () => {
  it('is recorded but does not change the rating', async () => {
    const [a, b, c, d] = w.players;
    await manualOn(w.chair.id);
    const r = await callJson(routes.manualAddRoute, { user: w.chair.id, body: { a: c.id, b: d.id, winner: d.id }, params: { pk: w.t.id } });
    expect(r.status).toBe(200);
    const row = r.data.manual_matches.find((m: { player1: { id: string } }) => m.player1.id === c.id);
    expect([row.winner, row.score1, row.score2, row.rated]).toEqual([d.id, null, null, false]);
    await addMatch(w.chair.id, a, b, 3, 0);
    expect((await finish(w.chair.id)).status).toBe(200);
    expect(new Set((await matchEntries(w.t.id)).filter((x) => x.e.kind === 'match').map((x) => x.userId))).toEqual(new Set([a.id, b.id]));
  });

  it('the winner must be one of the pair', async () => {
    const [a, b, c] = w.players;
    await manualOn(w.chair.id);
    expect((await callJson(routes.manualAddRoute, { user: w.chair.id, body: { a: a.id, b: b.id, winner: c.id }, params: { pk: w.t.id } })).status).toBe(400);
  });

  it('a match with a deleted player is not listed', async () => {
    const [a, b, c, d] = w.players;
    await manualOn(w.chair.id);
    await addMatch(w.chair.id, a, b, 3, 1);
    await addMatch(w.chair.id, c, d, 3, 2);
    await db().delete(usersUser).where(eq(usersUser.id, d.id));
    const rows = (await get(w.chair.id)).data.manual_matches;
    expect(rows.map((r: { player1: { name: string }; player2: { name: string } }) => [r.player1.name, r.player2.name])).toEqual([['Игрок 0', 'Игрок 1']]);
  });
});
