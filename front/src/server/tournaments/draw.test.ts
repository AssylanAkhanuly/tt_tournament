import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import type { Exec } from '../db/client';
import { db } from '../db/client';
import { tournamentsTournament as tournaments } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { PLAYOFF_TABLES, playoffMatchesOf, playPlayoff, scheduledWorld } from '../testing/playoff';
import type { Tournament } from './admission';
import { seatedAt, type BracketDraw } from './bracketDraw';
import * as draw from './draw';
import * as schedule from './schedule';

/* Жеребьёвка сетки и финала в базе ✳ (30.12.2026, ENGINE.md «Жеребьёвка сетки»). */

withTestDatabase([...PLAYOFF_TABLES, 'audit_entry']);

const O = { tables: 4, matchMinutes: 20, days: [14, 15, 16].map((d) => ({ date: `2026-11-${d}`, start: '08:00', end: '22:00' })) };

async function world(players: number, set: Partial<Tournament>) {
  const w = await scheduledWorld({ players, refs: 4, tables: 4, format: 'groups', finalize: false });
  const read = async (x: Exec = db()) => (await x.select().from(tournaments).where(eq(tournaments.id, w.t.id)))[0];
  const act = (f: (x: Exec, t: Tournament) => Promise<unknown>) => db().transaction(async (x) => f(x, await read(x)));
  await act((x, t) => schedule.reset(x, t));
  await db().update(tournaments).set(set).where(eq(tournaments.id, w.t.id));
  return { w, read, act };
}

describe('жеребьёвка сетки в базе', () => {
  it('без жребия не собрать; вытянутые позиции — в сетке', async () => {
    const { w, read, act } = await world(10, { format: 'single_elimination', drawPlaces: [3, 5, 9] });
    await expect(act((x, t) => schedule.build(x, t, O))).rejects.toThrow('Сначала проведите жеребьёвку.');
    await act((x, t) => draw.start(x, t, w.chief, O));
    await act((x, t) => draw.rest(x, t, w.chief));
    const s = (await read()).groupDraw as BracketDraw;
    await act((x, t) => schedule.build(x, t, O));
    const opening = (await playoffMatchesOf(w.t.id)).filter((m) => m.matchNumber <= 16);
    for (const [position, i] of seatedAt(s)) {
      const m = opening.find((v) => v.matchNumber === Math.ceil(position / 2))!;
      expect(position % 2 ? m.player1Id : m.player2Id).toBe(s.entries[i].id);
    }
  });

  it('финал подгрупп ждёт жребия, потом играется до конца', async () => {
    const { w, act } = await world(20, { format: 'pools', drawPlaces: [-1], poolCount: 3, poolAdvance: 4, finalFormat: 'single_elimination' });
    await act((x, t) => schedule.build(x, t, O));
    await act((x, t) => schedule.approve(x, t));
    await playPlayoff(w);
    const main = async () => (await playoffMatchesOf(w.t.id)).filter((m) => m.pool === null && m.placeLo === 1);
    expect((await main()).every((m) => m.player1Id === null && m.player2Id === null)).toBe(true);
    await act((x, t) => draw.start(x, t, w.chief, O));
    await expect(act((x, t) => draw.seatFinal(x, t))).rejects.toThrow('Сначала проведите жеребьёвку.');
    await act((x, t) => draw.rest(x, t, w.chief));
    await act((x, t) => draw.seatFinal(x, t));
    expect(new Set((await main()).flatMap((m) => [m.player1Id, m.player2Id]).filter(Boolean)).size).toBe(12);
    await playPlayoff(w);
    expect((await playoffMatchesOf(w.t.id)).every((m) => m.status === 'finished')).toBe(true);
  });
});
