import { describe, expect, it } from 'vitest';

import { bracketCards, canonicalSlots, drawSeat, drawSeats, openBracket, seatedAt, seatedSlots, TIERS, type BracketDraw, type BracketEntry } from './bracketDraw';
import { doubleEliminationSize, slotsOf } from './doubleElimPlan';
import { currentPot } from './groupDraw';

/* Жеребьёвка сетки ✳ (30.12.2026; Правила 2026, п. 3.6.2–3.6.3, 4.7.3; ENGINE.md «Жеребьёвка сетки»). */

const dice = (seed: number) => (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const entries = (n: number, region: (i: number) => string = () => ''): BracketEntry[] => Array.from({ length: n }, (_, i) => ({ id: String(i + 1), region: region(i), power: i }));
const open = (list: BracketEntry[], places: readonly number[] = TIERS) => openBracket(list, { slots: slotsOf(doubleEliminationSize(list.length)), places });
const slotOf = (s: BracketDraw, id: string) => seatedSlots(s).findIndex((v) => v.entry === Number(id) - 1);

describe('жеребьёвка сетки', () => {
  it('без жребия места — как на листах федерации на 8 и 16', () => {
    for (const size of [8, 16]) {
      const at = canonicalSlots(size);
      expect(slotsOf(size).map((p) => at[p! - 1])).toEqual(Array.from({ length: size }, (_, i) => i));
    }
  });

  it('первый — вверху, второй — внизу; 3–4 тянут середину, 5–8 — края четвертей', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = drawSeats(open(entries(32)), dice(seed));
      expect([slotOf(s, '1'), slotOf(s, '2')]).toEqual([0, 31]);
      expect(['3', '4'].map((id) => slotOf(s, id)).sort((a, b) => a - b)).toEqual([15, 16]);
      expect(['5', '6', '7', '8'].map((id) => slotOf(s, id)).sort((a, b) => a - b)).toEqual([7, 8, 23, 24]);
    }
  });

  it('без соперника — первые по силе, куда бы их ни вытянули', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const v = seatedSlots(drawSeats(open(entries(21)), dice(seed)));
      expect(v.flatMap((x, i) => (x.entry !== null && v[i ^ 1].entry === null ? [x.entry] : [])).sort((a, b) => a - b)).toEqual(Array.from({ length: 11 }, (_, i) => i));
    }
  });

  it('двое сильнейших региона — в разных половинах; лишние карты не выкладываются', () => {
    const list = entries(16, (i) => ['А', 'Б', 'А'][i] ?? '');
    const s = open(list);
    expect(currentPot(s)!.pot.place).toBe(3);
    expect(bracketCards(s).get('3')).toBe(1);
    for (let seed = 1; seed <= 40; seed++) expect(slotOf(drawSeats(s, dice(seed)), '3')).toBeGreaterThanOrEqual(8);
  });

  it('каждый — на одной настоящей позиции листа при любом числе участников', () => {
    for (let n = 2; n <= 48; n++) {
      const at = seatedAt(drawSeats(open(entries(n, (i) => 'АБВГДЕ'[i % 6])), dice(n)));
      expect([...at.values()].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
      expect([...at.keys()].every((p) => p >= 1)).toBe(true);
    }
  });

  it('тянет только тот, чья пачка, и один раз', () => {
    const s = open(entries(16));
    expect(drawSeat(s, '5', 0, 'tap', dice(1))).toBeNull();
    expect(drawSeat(s, '3', 2, 'tap', dice(1))).toBeNull();
    expect(drawSeat(drawSeat(s, '3', 0, 'tap', dice(1))!, '3', 0, 'tap', dice(1))).toBeNull();
  });

  it('финал: первый и второй подгруппы — в разных половинах', () => {
    const list = Array.from({ length: 16 }, (_, i) => ({ id: String(i + 1), region: '', power: i, pool: i % 4, row: Math.floor(i / 4) }));
    for (let seed = 1; seed <= 40; seed++) {
      const s = drawSeats(openBracket(list, { slots: slotsOf(16), places: TIERS, kind: 'final' }), dice(seed));
      for (let g = 1; g <= 4; g++) expect(slotOf(s, String(g)) < 8).not.toBe(slotOf(s, String(g + 4)) < 8);
    }
  });
});
