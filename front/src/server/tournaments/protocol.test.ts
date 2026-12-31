import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingentry as entries, tournamentsTournament as tournaments } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { groupMatchesOf, PLAYOFF_TABLES, playGroups, playoffMatchesOf, playPlayoff, scheduledWorld, score, type World } from '../testing/playoff';
import { reload } from '../testing/rating';
import { authorityPostRoute } from './authority';
import { groupResetRoute } from './play';
import * as protocol from './protocol';

/* Итоговый протокол ✳ (30.11.2026, TZ.md §4.3 и §4.8, RATING.md §5 «Итоговый протокол», решение совещания
   04.11.2026) — по TDD. Турнир сыгран → главный судья закрывает протокол (передать нельзя) → сутки правку вносит
   только он, с основанием, в журнал → сутки прошли: турнир завершён, рейтинг пересчитан один раз. Срок
   считается при чтении (протокол, расписание) и командой `settle_protocols`. */

withTestDatabase(PLAYOFF_TABLES);

const HOUR = 3600_000;

let w: World;
beforeEach(async () => { w = await scheduledWorld({ players: 4, groupSize: 2, refs: 2 }); });

const get = (user = w.chief.id) => callJson(protocol.protocolRoute, { user, params: { pk: w.t.id } });
const close = (user = w.chief.id) => callJson(protocol.protocolCloseRoute, { user, body: {}, params: { pk: w.t.id } });
const playAll = async () => { await playGroups(w); await playPlayoff(w); };
const liveEntries = async () => (await db().select().from(entries).where(eq(entries.tournamentId, w.t.id))).filter((e) => !e.isReverted);
/** Отодвинуть закрытие протокола в прошлое — как будто прошло `hours` часов. */
const age = (hours: number) =>
  db().update(tournaments).set({ protocolClosedAt: new Date(Date.now() - hours * HOUR).toISOString() }).where(eq(tournaments.id, w.t.id));

describe('protocol state', () => {
  it('playing → played; only the chief referee and the federation admin may close', async () => {
    expect((await get()).data).toMatchObject({ state: 'playing', can_close: false, closed_at: null, editable_until: null });
    await playAll();
    expect((await get()).data).toMatchObject({ state: 'played', can_close: true });
    for (const who of [w.chair.id, w.secretary.id]) expect((await get(who)).data.can_close).toBe(false);
    expect((await get(w.admin.id)).data).toMatchObject({ can_close: true, can_approve: false });
    expect((await get(w.players[0].id)).status).toBe(403);
  });
});

describe('closing', () => {
  it('a tournament still playing cannot be closed', async () => {
    await playGroups(w);
    const r = await close();
    expect(r.status).toBe(400);
    expect((await reload(w.t.id)).protocolClosedAt).toBeNull();
  });

  it('neither the chairman nor the secretary closes — not even a holder of the authority', async () => {
    await playAll();
    expect((await callJson(authorityPostRoute, { user: w.chief.id, body: { action: 'transfer', user_id: w.secretary.id }, params: { pk: w.t.id } })).status).toBe(200);
    for (const who of [w.chair.id, w.secretary.id]) expect((await close(who)).status).toBe(403);
  });

  it('the federation admin sends the protocol, corrects a score and approves it at once', async () => {
    const approve = (user: string) => callJson(protocol.protocolApproveRoute, { user, body: {}, params: { pk: w.t.id } });
    await playAll();
    expect((await approve(w.admin.id)).status).toBe(400);
    expect((await close(w.admin.id)).data).toMatchObject({ state: 'closed', can_approve: true });
    const [gm] = await groupMatchesOf(w.t.id);
    expect((await score(w, w.admin.id, gm.id, { action: 'correct', score1: 3, score2: 0, reason: 'опечатка' })).status).toBe(200);
    for (const who of [w.chief.id, w.chair.id]) expect((await approve(who)).status).toBe(403);
    expect(await liveEntries()).toHaveLength(0);
    expect((await approve(w.admin.id)).data).toMatchObject({ state: 'final', can_approve: false });
    expect((await reload(w.t.id)).status).toBe('finished');
    const rows = (await liveEntries()).length;
    expect(rows).toBeGreaterThan(0);
    // Второй раз — отказ, рейтинг не пересчитан дважды.
    expect((await approve(w.admin.id)).status).toBe(400);
    expect(await liveEntries()).toHaveLength(rows);
  });

  it('the chief closes: 24 hours to correct, the tournament still runs, the rating is untouched', async () => {
    await playAll();
    const before = Date.now();
    const r = await close();
    expect(r.status).toBe(200);
    expect(r.data.state).toBe('closed');
    const closedAt = Date.parse(r.data.closed_at);
    expect(closedAt).toBeGreaterThanOrEqual(before - 1000);
    expect(Date.parse(r.data.editable_until) - closedAt).toBe(24 * HOUR);
    expect(r.data.closed_by).toBe('Главный');
    expect((await reload(w.t.id)).status).toBe('in_progress');
    expect(await liveEntries()).toHaveLength(0);
    expect((await close()).status).toBe(400);
  });
});

describe('corrections in the window', () => {
  it('only the chief corrects, with a reason; the correction lands in the protocol log', async () => {
    await playAll();
    await callJson(authorityPostRoute, { user: w.chief.id, body: { action: 'transfer', user_id: w.secretary.id }, params: { pk: w.t.id } });
    await close();
    const [gm] = await groupMatchesOf(w.t.id);
    expect((await score(w, w.secretary.id, gm.id, { action: 'correct', score1: 3, score2: 0, reason: 'опечатка' })).status).toBe(403);
    const noReason = await score(w, w.chief.id, gm.id, { action: 'correct', score1: 3, score2: 0 });
    expect([noReason.status, noReason.data.detail]).toEqual([400, 'Укажите основание правки.']);
    expect((await score(w, w.chief.id, gm.id, { action: 'correct', score1: 3, score2: 0, reason: 'опечатка в партии' })).status).toBe(200);
    const log = (await get()).data.corrections as { match: string; score1: number; score2: number; reason: string; by: string }[];
    expect(log.map((c) => [c.match, c.score1, c.score2, c.reason, c.by])).toEqual([[`A · М${gm.matchNumber}`, 3, 0, 'опечатка в партии', 'Главный']]);
  });

  it('the organizer cannot reset a result once the protocol is closed', async () => {
    await playAll();
    await close();
    const [gm] = await groupMatchesOf(w.t.id);
    const organizer = await makeUser({ name: 'Организатор', isStaff: true });
    const r = await callJson(groupResetRoute, { user: organizer.id, body: {}, params: { pk: w.t.id, groupId: String(gm.groupId), matchId: String(gm.id) } });
    expect([r.status, r.data.detail]).toEqual([400, 'Итоговый протокол закрыт — результат исправляет главный судья.']);
  });
});

describe('when the window passes', () => {
  it('nothing happens before 24 hours; after them the tournament is finished and the rating recalculated once', async () => {
    await playAll();
    await close();
    const t = await reload(w.t.id);
    const closedAt = Date.parse(t.protocolClosedAt!);
    expect(await db().transaction((tx) => protocol.settle(tx, t, new Date(closedAt + 23 * HOUR)))).toBe(false);
    expect((await reload(w.t.id)).status).toBe('in_progress');
    expect(await db().transaction((tx) => protocol.settle(tx, t, new Date(closedAt + 25 * HOUR)))).toBe(true);
    const done = await reload(w.t.id);
    expect(done.status).toBe('finished');
    expect(Date.parse(done.finishedAt!)).toBe(closedAt + 24 * HOUR);
    const rows = (await liveEntries()).length;
    expect(rows).toBeGreaterThan(0);
    expect(await db().transaction((tx) => protocol.settle(tx, done, new Date(closedAt + 48 * HOUR)))).toBe(false);
    expect(await liveEntries()).toHaveLength(rows);
  });

  it('reading the protocol after the window settles it; corrections are over', async () => {
    await playAll();
    await close();
    await age(25);
    const r = await get();
    expect(r.data.state).toBe('final');
    expect(r.data.rating_changes.length).toBe(4);
    expect((await reload(w.t.id)).status).toBe('finished');
    const [gm] = await groupMatchesOf(w.t.id);
    expect((await score(w, w.chief.id, gm.id, { action: 'correct', score1: 3, score2: 0, reason: 'поздно' })).status).toBe(400);
  });

  it('a non-rating tournament is finished without rating rows', async () => {
    w = await scheduledWorld({ players: 4, groupSize: 2, refs: 2, isRating: false });
    await playAll();
    await close();
    await age(25);
    expect((await get()).data.state).toBe('final');
    expect(await liveEntries()).toHaveLength(0);
  });

  it('the command settles every protocol whose window has passed', async () => {
    await playAll();
    await close();
    await age(30);
    expect(await db().transaction((tx) => protocol.settleDue(tx, new Date()))).toBe(1);
    expect((await reload(w.t.id)).status).toBe('finished');
    expect(await db().transaction((tx) => protocol.settleDue(tx, new Date()))).toBe(0);
  });
});

describe('playoff results after closing', () => {
  it('the final can be corrected in the window — the champion changes', async () => {
    await playAll();
    await close();
    const final = (await playoffMatchesOf(w.t.id)).at(-1)!;
    const r = await score(w, w.chief.id, -final.id, { action: 'correct', score1: 0, score2: 3, reason: 'перепутали стороны' });
    expect(r.status).toBe(200);
    expect((await playoffMatchesOf(w.t.id)).at(-1)!.winnerId).toBe(final.player2Id);
  });
});
