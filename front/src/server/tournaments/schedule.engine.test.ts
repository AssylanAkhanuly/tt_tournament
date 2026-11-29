import { describe, expect, it } from 'vitest';

import { assignSlots, meetRound, playoffDraw, playSlots, roundRobinRounds, ScheduleError, snakeSplit, type PlayDay } from './schedule';

/* Перенос back/tournaments/tests: test_schedule_engine, test_playoff_draw ✳ (29.11.2026) — чистая часть
   расписания и посева плей-офф, без базы. */

const combos = (n: number) => {
  const out: string[] = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) out.push(`${a}-${b}`);
  return out;
};
const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

describe('round robin and snake', () => {
  it.each([2, 3, 4, 5, 6, 7])('each pair exactly once and one match per round, n=%i', (n) => {
    const rounds = roundRobinRounds(Array.from({ length: n }, (_, i) => i));
    const pairs = rounds.flat().map(([a, b]) => key(a, b));
    expect(pairs.length).toBe((n * (n - 1)) / 2);
    expect(new Set(pairs)).toEqual(new Set(combos(n)));
    for (const r of rounds) {
      const flat = r.flat();
      expect(new Set(flat).size).toBe(flat.length);
    }
    expect(rounds.length).toBe(n % 2 === 0 ? n - 1 : n);
  });

  it('snake spreads the strongest across groups', () => {
    expect(snakeSplit(Array.from({ length: 16 }, (_, i) => i + 1), 4)).toEqual([[1, 8, 9, 16], [2, 7, 10, 15], [3, 6, 11, 14], [4, 5, 12, 13]]);
  });
});

type M = [string, string, string, number];
function matchesOf(groups = 2, size = 4): M[] {
  const out: M[] = [];
  for (let g = 0; g < groups; g++) {
    const players = Array.from({ length: size }, (_, i) => `${g}-${i}`);
    roundRobinRounds(players).forEach((rnd, r) => rnd.forEach(([a, b]) => out.push([`${g}:${a}:${b}`, a, b, r])));
  }
  return out;
}
const triples = (ms: M[]) => ms.map(([k, a, b]) => [k, a, b] as [string, string, string]);

describe('slot assignment', () => {
  it('nobody is busy twice in a slot and tables do not exceed', () => {
    const ms = matchesOf();
    const res = assignSlots(triples(ms), 3, ['R1', 'R2', 'R3', 'R4']);
    expect(new Set(res.map((r) => r[0]))).toEqual(new Set(ms.map((m) => m[0])));
    const players = new Map(ms.map(([k, a, b]) => [k, [a, b]]));
    const bySlot = new Map<number, [string, number, string][]>();
    for (const [k, slot, table, ref] of res) bySlot.set(slot, [...(bySlot.get(slot) ?? []), [k, table, ref]]);
    for (const items of bySlot.values()) {
      expect(items.length).toBeLessThanOrEqual(3);
      expect(new Set(items.map((i) => i[1])).size).toBe(items.length);
      expect(items.every((i) => i[1] >= 1 && i[1] <= 3)).toBe(true);
      expect(new Set(items.map((i) => i[2])).size).toBe(items.length);
      const busy = items.flatMap((i) => players.get(i[0])!);
      expect(new Set(busy).size).toBe(busy.length);
    }
  });

  it('fewer referees than tables — no more matches per slot than referees', () => {
    const res = assignSlots(triples(matchesOf()), 4, ['R1', 'R2']);
    const per = new Map<number, number>();
    for (const [, slot] of res) per.set(slot, (per.get(slot) ?? 0) + 1);
    expect(Math.max(...per.values())).toBeLessThanOrEqual(2);
  });

  it('referee load is even', () => {
    const refs = ['R1', 'R2', 'R3'];
    const res = assignSlots(triples(matchesOf(3)), 3, refs);
    const load = refs.map((ref) => res.filter((r) => r[3] === ref).length);
    expect(Math.max(...load) - Math.min(...load)).toBeLessThanOrEqual(1);
  });

  it('a player keeps the order of their matches', () => {
    const ms = matchesOf();
    const res = assignSlots(triples(ms), 2, ['R1', 'R2']);
    const slotOf = new Map(res.map(([k, s]) => [k, s]));
    for (const p of new Set(ms.flatMap(([, a, b]) => [a, b]))) {
      const mine = ms.filter(([, a, b]) => a === p || b === p).map(([k]) => slotOf.get(k)!);
      expect(mine).toEqual([...mine].sort((a, b) => a - b));
    }
  });

  it('without table referees nothing is laid out', () => {
    expect(() => assignSlots([['m', 'a', 'b']], 2, [])).toThrow(ScheduleError);
  });

  it('a referee does not referee in a slot where they play', () => {
    const ms = matchesOf();
    const plays = ms[0][1];
    const res = assignSlots(triples(ms), 2, [plays, 'R2', 'R3']);
    const players = new Map(ms.map(([k, a, b]) => [k, [a, b]]));
    const bySlot = new Map<number, [string, string][]>();
    for (const [k, slot, , ref] of res) bySlot.set(slot, [...(bySlot.get(slot) ?? []), [k, ref]]);
    for (const items of bySlot.values()) {
      const busy = new Set(items.flatMap(([k]) => players.get(k)!));
      expect(items.every(([, ref]) => !busy.has(ref))).toBe(true);
    }
    expect(new Set(res.map((r) => r[0]))).toEqual(new Set(ms.map((m) => m[0])));
  });
});

const day = (d: number, start: string, end: string): PlayDay => ({ date: `2026-11-${d}`, start, end });

describe('play slots', () => {
  it('slots step by match length per day, each day with its own hours', () => {
    expect(playSlots([day(14, '10:00', '11:30'), day(15, '15:00', '16:00')], 30, 5))
      .toEqual(['2026-11-14T10:00:00', '2026-11-14T10:30:00', '2026-11-14T11:00:00', '2026-11-15T15:00:00', '2026-11-15T15:30:00']);
  });

  it('days go by date, not by input order', () => {
    expect(playSlots([day(16, '10:00', '10:30'), day(14, '12:00', '12:30')], 30, 2).map((s) => s.slice(8, 10))).toEqual(['14', '16']);
  });

  it('not fitting is refused with numbers', () => {
    expect(() => playSlots([day(14, '10:00', '11:30')], 30, 4)).toThrow('нужно 4, есть 3');
  });

  it('a day shorter than a match and a duplicated day are refused', () => {
    expect(() => playSlots([day(14, '10:00', '10:20')], 30, 1)).toThrow('14.11');
    expect(() => playSlots([day(14, '10:00', '12:00'), day(14, '13:00', '15:00')], 30, 1)).toThrow('дважды');
    expect(() => playSlots([], 30, 1)).toThrow(ScheduleError);
  });
});

const GROUPS = 'ABCDEFGH';
const firstRound = (slots: ([number, number] | null)[]) => {
  const name = (s: [number, number] | null) => (s ? GROUPS[s[0]] + s[1] : null);
  const out: [string | null, string | null][] = [];
  for (let i = 0; i < slots.length; i += 2) out.push([name(slots[i]), name(slots[i + 1])]);
  return out;
};

describe('playoff draw', () => {
  it('four groups of two — crosswise', () => {
    expect(firstRound(playoffDraw([4, 4, 4, 4], 2))).toEqual([['A1', 'D2'], ['C1', 'B2'], ['D1', 'A2'], ['B1', 'C2']]);
  });

  it('two groups — A1 against B2', () => {
    expect(firstRound(playoffDraw([4, 4], 2))).toEqual([['A1', 'B2'], ['B1', 'A2']]);
  });

  it('odd number of groups — byes go to group winners', () => {
    const slots = playoffDraw([4, 4, 4], 2);
    expect(slots).toHaveLength(8);
    for (let i = 0; i < 8; i += 2) {
      const [a, b] = [slots[i], slots[i + 1]];
      if (!a || !b) expect((a ?? b)![1]).toBe(1);
    }
  });

  it('a small group sends as many as it has', () => {
    expect(playoffDraw([4, 1], 2).filter(Boolean).map((s) => s!.join(':')).sort()).toEqual(['0:1', '0:2', '1:1']);
  });

  const cases = [2, 3, 4, 5, 6, 7, 8].flatMap((g) => [1, 2, 3].map((a) => [g, a]));
  it.each(cases)('draw invariants: %i groups, %i advance', (groups, advance) => {
    const slots = playoffDraw(Array(groups).fill(4), advance);
    const players = slots.filter(Boolean).map((s) => s!.join(':')).sort();
    const want: string[] = [];
    for (let g = 0; g < groups; g++) for (let p = 1; p <= advance; p++) want.push(`${g}:${p}`);
    expect(players).toEqual(want.sort());
    expect(slots.length & (slots.length - 1)).toBe(0);
    for (let i = 0; i < slots.length; i += 2) {
      const [a, b] = [slots[i], slots[i + 1]];
      if (a && b) expect(a[0]).not.toBe(b[0]);
    }
    if (advance === 2) {
      const half = slots.length / 2;
      const at = (g: number, p: number) => slots.findIndex((s) => s && s[0] === g && s[1] === p);
      for (let g = 0; g < groups; g++) expect(at(g, 1) < half).not.toBe(at(g, 2) < half);
    }
  });

  it('meeting round', () => {
    expect([meetRound(0, 1), meetRound(0, 3), meetRound(0, 7)]).toEqual([1, 2, 3]);
  });

  it('an empty draw is refused', () => {
    expect(() => playoffDraw([], 2)).toThrow(ScheduleError);
    expect(() => playoffDraw([1], 2)).toThrow(ScheduleError);
  });
});
