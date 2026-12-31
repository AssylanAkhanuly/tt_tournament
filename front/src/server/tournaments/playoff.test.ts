import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingentry as entries, tournamentsMatch as matches, tournamentsScorelog as scoreLog } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { callJson } from '../testing/http';
import {
  groupMatchesOf, PLAYOFF_TABLES, playGroups, playoffMatchesOf, playPlayoff, scheduledWorld, score, type World,
} from '../testing/playoff';
import { reload } from '../testing/rating';
import * as routes from './scheduleRoutes';
import { myTableRoute } from './scoring';

/* Плей-офф по итогам групп ✳ (30.11.2026, ENGINE.md «Плей-офф по итогам групп») — по TDD. Когда сыгран последний
   матч групп, сетка заводится из карты плей-офф (та же, что видна в «Сетке»), матчам дают время после групп,
   стол и судью стола; судья стола ведёт матч плей-офф тем же путём, что матч группы; победитель идёт дальше. */

withTestDatabase(PLAYOFF_TABLES);

type Person = { id: string; name: string };
type Standing = { place: number };
type SnapMatch = { id: number; stage: string; group_name: string; player1: Person; player2: Person; referee: Person | null; table: number; scheduled_at: string | null; status: string; score1: number | null };
type Side = { label: string; player: Person | null } | null;
type MapMatch = { round: number; slot: number; a: Side; b: Side; score1: number | null; score2: number | null; winner: string | null; status: string };

let w: World;
beforeEach(async () => { w = await scheduledWorld(); });

const snapshot = async (user = w.chief.id) => (await callJson(routes.scheduleRoute, { user, params: { pk: w.t.id } })).data;
/** Игрок, занявший место `place` в группе `name`, — по таблице группы снимка. */
const placed = (snap: { groups: { name: string; players: (Person & { standing: Standing })[] }[] }, name: string, place: number) =>
  snap.groups.find((g) => g.name === name)!.players.find((p) => p.standing.place === place)!.id;

describe('playoff from the map', () => {
  it('appears only when the last group match is confirmed', async () => {
    await playGroups(w, 1);
    expect(await playoffMatchesOf(w.t.id)).toHaveLength(0);
    const last = (await groupMatchesOf(w.t.id)).at(-1)!;
    expect((await score(w, last.refereeId!, last.id, { action: 'submit', score1: 3, score2: 0 })).status).toBe(200);
    const bracket = await playoffMatchesOf(w.t.id);
    expect(bracket.map((m) => [m.roundNumber, m.matchNumber])).toEqual([[1, 1], [1, 2], [2, 1]]);
  });

  it('pairs follow the map: A1 – B2, B1 – A2; semifinals feed the final', async () => {
    await playGroups(w);
    const snap = await snapshot();
    const [sf1, sf2, final] = await playoffMatchesOf(w.t.id);
    expect([sf1.player1Id, sf1.player2Id]).toEqual([placed(snap, 'A', 1), placed(snap, 'B', 2)]);
    expect([sf2.player1Id, sf2.player2Id]).toEqual([placed(snap, 'B', 1), placed(snap, 'A', 2)]);
    expect([sf1.winnerNextId, sf1.winnerNextSlot, sf2.winnerNextId, sf2.winnerNextSlot]).toEqual([final.id, 1, final.id, 2]);
    expect([sf1.status, sf2.status, final.status]).toEqual(['in_progress', 'in_progress', 'pending']);
    expect([final.player1Id, final.player2Id]).toEqual([null, null]);
  });

  it('every playoff match gets a table, a time after the groups and a table referee who does not play then', async () => {
    await playGroups(w);
    const lastGroup = Math.max(...(await groupMatchesOf(w.t.id)).map((m) => Date.parse(m.scheduledAt!)));
    const [sf1, sf2, final] = await playoffMatchesOf(w.t.id);
    const refs = new Set(w.referees.map((r) => r.id));
    for (const m of [sf1, sf2, final]) {
      expect(refs.has(m.refereeId!)).toBe(true);
      expect([1, 2]).toContain(m.tableNumber);
      expect(Date.parse(m.scheduledAt!)).toBeGreaterThan(lastGroup);
    }
    expect(sf1.scheduledAt).toBe(sf2.scheduledAt);
    expect(new Set([sf1.tableNumber, sf2.tableNumber]).size).toBe(2);
    expect(new Set([sf1.refereeId, sf2.refereeId]).size).toBe(2);
    expect(Date.parse(final.scheduledAt!)).toBeGreaterThan(Date.parse(sf1.scheduledAt!));
  });

  it('a referee who plays in the playoff never judges it while they may still play', async () => {
    // Судья стола 0 — ещё и участник: в сетке из четырёх он может дойти до финала.
    w = await scheduledWorld({ players: 5, groupSize: 3, refs: 2, refereePlays: true });
    const plays = w.referees[0].id;
    await playGroups(w, 0, plays);
    const bracket = await playoffMatchesOf(w.t.id);
    expect(bracket.flatMap((m) => [m.player1Id, m.player2Id])).toContain(plays);
    for (const m of bracket) expect([m.player1Id, m.player2Id]).not.toContain(m.refereeId);
    const [sf1, sf2, final] = bracket;
    expect(final.refereeId).toBe(w.referees[1].id);
    // Полуфиналы — в разных слотах: свободный судья в слоте один.
    expect(sf1.scheduledAt).not.toBe(sf2.scheduledAt);
  });
});

describe('playoff scoring', () => {
  it('the seated table referee scores a playoff match; the winner goes to the final', async () => {
    await playGroups(w);
    const [sf1] = await playoffMatchesOf(w.t.id);
    const ref = sf1.refereeId!;
    const other = w.referees.find((r) => r.id !== ref)!.id;
    expect((await score(w, other, -sf1.id, { action: 'start' })).status).toBe(403);
    expect((await score(w, ref, -sf1.id, { action: 'start' })).status).toBe(200);
    for (const [a, b] of [[11, 5], [9, 11], [11, 7], [11, 8]]) expect((await score(w, ref, -sf1.id, { action: 'game', a, b })).status).toBe(200);
    const r = await score(w, ref, -sf1.id, { action: 'submit' });
    expect(r.status).toBe(200);
    expect([r.data.id, r.data.status, r.data.score1, r.data.score2, r.data.group]).toEqual([-sf1.id, 'finished', 3, 1, '1/2 финала']);
    const [, , final] = await playoffMatchesOf(w.t.id);
    expect(final.player1Id).toBe(sf1.player1Id);
    const [log] = await db().select().from(scoreLog).where(eq(scoreLog.tournamentId, w.t.id)).orderBy(scoreLog.id).then((rows) => rows.slice(-1));
    expect(log.matchLabel).toBe('1/2 финала · М1');
  });

  it('«my table» lists the referee’s playoff matches once the pair is known', async () => {
    await playGroups(w);
    const [sf1, , final] = await playoffMatchesOf(w.t.id);
    const mine = (await callJson(myTableRoute, { user: sf1.refereeId! })).data.matches as { id: number; group: string }[];
    expect(mine.filter((m) => m.id < 0).map((m) => [m.id, m.group])).toContainEqual([-sf1.id, '1/2 финала']);
    expect(mine.map((m) => m.id)).not.toContain(-final.id);
  });

  it('the schedule lists playoff matches and the map shows real players and scores', async () => {
    await playGroups(w);
    const [sf1] = await playoffMatchesOf(w.t.id);
    await score(w, sf1.refereeId!, -sf1.id, { action: 'submit', score1: 3, score2: 2 });
    const snap = await snapshot();
    const po = (snap.matches as SnapMatch[]).filter((m) => m.stage === 'playoff');
    expect(po.map((m) => [m.id, m.group_name, m.status])).toEqual([[-sf1.id, '1/2 финала', 'finished'], [po[1].id, '1/2 финала', 'pending']]);
    expect(po[0].referee?.id).toBe(sf1.refereeId);
    const first = (snap.playoff.matches as MapMatch[]).find((m) => m.round === 0 && m.slot === 0)!;
    expect([first.a?.label, first.a?.player?.id, first.score1, first.score2, first.winner, first.status]).toEqual(['A1', sf1.player1Id, 3, 2, sf1.player1Id, 'finished']);
    const fin = (snap.playoff.matches as MapMatch[]).find((m) => m.round === 1)!;
    expect([fin.a?.player?.id, fin.b]).toEqual([sf1.player1Id, null]);
  });

  it('after the final the tournament is played, not finished, and the rating is untouched', async () => {
    await playGroups(w);
    await playPlayoff(w);
    expect((await playoffMatchesOf(w.t.id)).every((m) => m.status === 'finished')).toBe(true);
    expect((await reload(w.t.id)).status).toBe('in_progress');
    expect(await db().select().from(entries)).toHaveLength(0);
  });
});

describe('corrections after the playoff started', () => {
  it('a group correction may change the score but not who advances', async () => {
    await playGroups(w);
    const gm = (await groupMatchesOf(w.t.id))[0];
    // 3 : 1 → 3 : 0 у лидера группы: разница партий у проигравшего хуже, но он и так ниже вышедших.
    const fine = await score(w, w.chief.id, gm.id, { action: 'correct', score1: 3, score2: 0, reason: 'опечатка' });
    expect(fine.status).toBe(200);
    // Тот же матч в пользу второго игрока: в группе из четырёх это меняет порядок мест у вышедших.
    const flip = await score(w, w.chief.id, gm.id, { action: 'correct', score1: 0, score2: 3, reason: 'перепутали' });
    expect(flip.status).toBe(400);
    expect(flip.data.detail).toContain('выход');
  });

  it('a playoff correction: the same winner — fine; a new winner before the next match — moved into it; after — refused', async () => {
    await playGroups(w);
    const [sf1, sf2] = await playoffMatchesOf(w.t.id);
    await score(w, sf1.refereeId!, -sf1.id, { action: 'submit', score1: 3, score2: 1 });
    expect((await score(w, w.chief.id, -sf1.id, { action: 'correct', score1: 3, score2: 2, reason: 'партия' })).status).toBe(200);
    const moved = await score(w, w.chief.id, -sf1.id, { action: 'correct', score1: 1, score2: 3, reason: 'перепутали стороны' });
    expect(moved.status).toBe(200);
    const final = (await playoffMatchesOf(w.t.id))[2];
    expect(final.player1Id).toBe(sf1.player2Id);
    await score(w, sf2.refereeId!, -sf2.id, { action: 'submit', score1: 3, score2: 0 });
    const ready = (await playoffMatchesOf(w.t.id))[2];
    await score(w, ready.refereeId!, -ready.id, { action: 'submit', score1: 3, score2: 0 });
    const late = await score(w, w.chief.id, -sf1.id, { action: 'correct', score1: 3, score2: 1, reason: 'ещё раз' });
    expect(late.status).toBe(400);
    expect((await db().select().from(matches).where(eq(matches.id, sf1.id)))[0].winnerId).toBe(sf1.player2Id);
  });
});
