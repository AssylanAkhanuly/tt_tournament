import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsMatch as matches, tournamentsTournament as tournaments, tournamentsTournamentparticipant as participants } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { callJson } from '../testing/http';
import { DAY, PLAYOFF_TABLES, playoffMatchesOf, playPlayoff, scheduledWorld, score } from '../testing/playoff';
import { reload } from '../testing/rating';
import { stateOf } from './protocol';
import * as schedule from './schedule';
import * as routes from './scheduleRoutes';
import { myTableRoute } from './scoring';

/* Расписание сетки «до двух поражений» ✳ (04.12.2026, ENGINE.md «Двойное выбывание» → «В продукте»; по TDD).
   Главный судья собирает черновик так же, как у групп: сетка федерации по рейтингу, каждому матчу, который будет
   сыгран, — время, стол и судья стола; матч нижней сетки — не раньше всех матчей, которые его питают. Председатель
   ГСК утверждает — турнир идёт, судья стола ведёт матч тем же путём, что матч плей-офф (номер отрицательный);
   проигравший верхней уходит в нижнюю. */

withTestDatabase(PLAYOFF_TABLES);

const double = (o: Parameters<typeof scheduledWorld>[0] = {}) => scheduledWorld({ format: 'double_elimination', ...o });
const at = (iso: string | null) => (iso === null ? NaN : Date.parse(iso));

describe('double elimination schedule', () => {
  it('a draft is the federation net: every match to be played has a time, a table and a table referee', async () => {
    const w = await double({ finalize: false });
    const t = (await reload(w.t.id))!;
    expect([t.scheduleStatus, t.status]).toEqual(['draft', 'open']);
    const all = await playoffMatchesOf(w.t.id);
    expect(all.map((m) => m.matchNumber).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(all.filter((m) => !m.scheduledAt || !m.tableNumber || !m.refereeId).map((m) => m.matchNumber)).toEqual([]);
    expect(all.every((m) => m.tableNumber! <= 2)).toBe(true);
    const refs = new Set(w.referees.map((r) => r.id));
    expect(all.every((m) => refs.has(m.refereeId!))).toBe(true);
  });

  it('four players: lower matches that will never have a pair get no time and do not block the approval', async () => {
    const w = await double({ players: 4 });
    expect((await reload(w.t.id))!.scheduleStatus).toBe('final');
    const idle = (await playoffMatchesOf(w.t.id)).filter((m) => m.status !== 'finished' && !m.scheduledAt).map((m) => m.matchNumber);
    expect(idle.sort((a, b) => a - b)).toEqual([10, 11]);
  });

  it('no match is before the matches that feed it — a lower match waits for both its inputs', async () => {
    const w = await double({ finalize: false });
    const all = await playoffMatchesOf(w.t.id);
    const byId = new Map(all.map((m) => [m.id, m]));
    const early = all.flatMap((m) => [m.winnerNextId, m.loserNextId].filter((n): n is number => n !== null)
      .filter((n) => !(at(byId.get(n)!.scheduledAt) > at(m.scheduledAt))).map((n) => `${m.matchNumber}→${byId.get(n)!.matchNumber}`));
    expect(early).toEqual([]);
  });

  it('no table referee judges a match he may play in', async () => {
    const w = await double({ finalize: false, refereePlays: true, refs: 4 });
    const playing = w.referees[0].id;
    const all = await playoffMatchesOf(w.t.id);
    const byId = new Map(all.map((m) => [m.id, m]));
    // Куда судья-игрок может дойти: от своей первой встречи — и победителем, и проигравшим.
    const reach = new Set<number>();
    const walk = (id: number | null) => {
      if (id === null || reach.has(id)) return;
      reach.add(id);
      walk(byId.get(id)!.winnerNextId);
      walk(byId.get(id)!.loserNextId);
    };
    for (const m of all.filter((r) => r.player1Id === playing || r.player2Id === playing)) walk(m.id);
    expect(reach.size).toBeGreaterThan(3);
    expect(all.filter((m) => reach.has(m.id) && m.refereeId === playing).map((m) => m.matchNumber)).toEqual([]);
    expect(all.some((m) => m.refereeId === playing)).toBe(true);
  });

  it('matches that do not fit into the play days — an error with numbers, no draft', async () => {
    const w = await double({ finalize: false });
    const t = (await reload(w.t.id))!;
    await db().update(tournaments).set({ scheduleStatus: 'none' }).where(eq(tournaments.id, t.id));
    await expect(db().transaction(async (tx) => schedule.build(tx, (await reload(w.t.id))!, {
      tables: 1, matchMinutes: 60, days: [{ ...DAY, start: '10:00', end: '13:00' }],
    }))).rejects.toThrow(/слотов нужно \d+, есть 3/);
  });

  it('the snapshot shows the net by sections with federation numbers; rows — matches with a known pair', async () => {
    const w = await double({ finalize: false });
    const snap = (await callJson(routes.scheduleRoute, { user: w.chief.id, params: { pk: w.t.id } })).data;
    expect(snap.playoff.kind).toBe('double');
    const sections = snap.playoff.sections as { number: number; section: string; a: { from: unknown }; b: { from: unknown } }[];
    expect(sections.map((m) => m.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(sections.map((m) => m.section)).toEqual([...Array(7).fill('upper'), ...Array(5).fill('lower'), 'places', 'places']);
    // 10 = L6 — W8 по листу 8-2.
    expect([sections[9].a.from, sections[9].b.from]).toEqual([{ loser: 6 }, { winner: 8 }]);
    const rows = (snap.matches as { stage: string; number: number; group_name: string }[]).filter((m) => m.stage === 'playoff');
    expect(rows.map((m) => [m.number, m.group_name])).toEqual([[1, 'Верхняя сетка'], [2, 'Верхняя сетка'], [3, 'Верхняя сетка'], [4, 'Верхняя сетка']]);
  });

  it('after approval the table referee plays the net through; the loser of the upper drops to the lower', async () => {
    const w = await double();
    expect((await reload(w.t.id))!.status).toBe('in_progress');
    const mine = (await callJson(myTableRoute, { user: (await playoffMatchesOf(w.t.id)).find((m) => m.matchNumber === 1)!.refereeId! })).data;
    expect(mine.matches.filter((m: { id: number }) => m.id < 0).map((m: { group: string }) => m.group)).toContain('Верхняя сетка');
    const one = (await playoffMatchesOf(w.t.id)).find((m) => m.matchNumber === 1)!;
    expect((await score(w, one.refereeId!, -one.id, { action: 'submit', score1: 3, score2: 1 })).status).toBe(200);
    const eight = (await playoffMatchesOf(w.t.id)).find((m) => m.matchNumber === 8)!;
    expect(eight.player1Id).toBe(one.player2Id);
    await playPlayoff(w);
    const all = await playoffMatchesOf(w.t.id);
    expect(all.filter((m) => m.status !== 'finished').map((m) => m.matchNumber)).toEqual([]);
    expect(await stateOf(db(), (await reload(w.t.id))!)).toBe('played');
  }, 60_000);

  it('a corrected upper result swaps the loser in the lower bracket too, while that match has not started', async () => {
    const w = await double();
    const one = (await playoffMatchesOf(w.t.id)).find((m) => m.matchNumber === 1)!;
    await score(w, one.refereeId!, -one.id, { action: 'submit', score1: 3, score2: 1 });
    const r = await score(w, w.chief.id, -one.id, { action: 'correct', score1: 1, score2: 3, reason: 'перепутали стороны' });
    expect(r.status, JSON.stringify(r.data)).toBe(200);
    const [five, eight] = [5, 8].map(async (n) => (await playoffMatchesOf(w.t.id)).find((m) => m.matchNumber === n)!);
    expect([(await five).player1Id, (await eight).player1Id]).toEqual([one.player2Id, one.player1Id]);
    const fresh = (await db().select().from(matches).where(eq(matches.id, one.id)))[0];
    expect(fresh.winnerId).toBe(one.player2Id);
  });

  it('an absent player forfeits in the upper bracket at the start and again when his lower match is ready', async () => {
    const w = await double({ finalize: false });
    const first = (await playoffMatchesOf(w.t.id)).find((m) => m.matchNumber === 1)!;
    const absent = first.player2Id!;
    await db().update(participants).set({ isAbsent: true }).where(and(eq(participants.tournamentId, w.t.id), eq(participants.userId, absent)));
    await db().transaction(async (tx) => schedule.finalize(tx, (await reload(w.t.id))!));
    const one = (await playoffMatchesOf(w.t.id)).find((m) => m.matchNumber === 1)!;
    expect([one.status, one.isWalkover, one.winnerId]).toEqual(['finished', true, first.player1Id]);
    await playPlayoff(w);
    const eight = (await playoffMatchesOf(w.t.id)).find((m) => m.matchNumber === 8)!;
    expect([eight.player1Id, eight.isWalkover]).toEqual([absent, true]);
  }, 60_000);
});
