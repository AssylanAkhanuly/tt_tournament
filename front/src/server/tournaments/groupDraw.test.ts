import { describe, expect, it } from 'vitest';

import { cardCounts, clashes, currentPot, draw, drawnGroups, drawRest, openDraw, type DrawEntry, type DrawState } from './groupDraw';

/* Жеребьёвка групп ✳ (30.12.2026; Правила 2026, п. 4.7.2; ENGINE.md «Жеребьёвка групп»). */

const entries = (n: number, region: (i: number) => string = () => '', rated = n): DrawEntry[] =>
  Array.from({ length: n }, (_, i) => ({ id: String(i + 1), region: region(i), rated: i < rated }));
const start = ({ entries: list, ...o }: { entries: DrawEntry[]; groups: number; places?: number[]; pot?: number }): DrawState => openDraw(list, { places: [2], pot: 4, ...o });
const who = (s: DrawState) => currentPot(s)!.left.map((i) => s.entries[i].id);
const seats = (s: DrawState) => currentPot(s)!.left.map((i) => s.plan[i]).sort((a, b) => a - b);
/** Предсказуемый жребий: линейный генератор. */
const dice = (seed: number) => (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const met = (s: DrawState) => clashes(s.entries.map((e) => ({ ...e, weight: e.region ? 1 : 0 })), s.entries.map((e) => s.picks.find((p) => p.id === e.id)!.group));

describe('жеребьёвка групп', () => {
  it('пример правил: 8 групп — первые восемь стоят, 9–12 тянут группы 5–8, 13–16 — 1–4', () => {
    const s = start({ entries: entries(16), groups: 8 });
    expect(drawnGroups(s).map((g) => g[0])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(who(s)).toEqual(['9', '10', '11', '12']);
    expect(seats(s)).toEqual([4, 5, 6, 7]);
    let next = s;
    for (const id of ['11', '9', '12']) next = draw(next, id, 0, 'tap', dice(7))!;
    // Четвёртому тянуть нечего — он уже на месте, очередь второй корзины.
    expect(who(next)).toEqual(['13', '14', '15', '16']);
    expect(seats(next)).toEqual([0, 1, 2, 3]);
  });

  it('тянет только тот, чья корзина, и один раз; карты мимо стола нет', () => {
    const s = start({ entries: entries(16), groups: 8 });
    expect(draw(s, '13', 0, 'tap', dice(1))).toBeNull();
    expect(draw(s, '9', 4, 'tap', dice(1))).toBeNull();
    expect(draw(draw(s, '9', 0, 'tap', dice(1))!, '9', 0, 'tap', dice(1))).toBeNull();
  });

  it('ряд без отметки — змейкой', () => {
    const s = start({ entries: entries(12), groups: 4, places: [3], pot: 0 });
    expect(drawnGroups(s).map((g) => g.slice(0, 2))).toEqual([['1', '8'], ['2', '7'], ['3', '6'], ['4', '5']]);
    expect(who(s)).toHaveLength(4);
  });

  it('без рейтинга тянут последними на все свободные места', () => {
    const s = start({ entries: entries(15, () => '', 6), groups: 4, places: [0] });
    expect(currentPot(s)!.pot).toMatchObject({ place: 0, drawn: true });
    expect(who(s)).toHaveLength(9);
    expect(drawnGroups(drawRest(s, dice(3))).map((g) => g.length).sort()).toEqual([3, 4, 4, 4]);
  });

  it('при любом жребии и любых отметках каждый — на одном месте, группы ровные', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const roll = dice(seed);
      const groups = 3 + roll(8);
      const n = groups * 2 + roll(groups * 2) + 1;
      const s = start({
        entries: entries(n, () => 'ABCDEFGHIJ'[roll(10)], n - roll(n)), groups, pot: [4, 8, 0][roll(3)], places: [[2], [2, 3], [2, 3, 4], [0], [0, 3], [2, 3, 4, 0]][roll(6)],
      });
      const end = drawRest(s, roll);
      const sizes = drawnGroups(end).map((g) => g.length);
      expect(end.picks).toHaveLength(n);
      expect(new Set(end.picks.map((p) => p.id)).size).toBe(n);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  it('карта с земляком не лежит на столе', () => {
    // 9-й — земляк пятого: группы 5 ему не предложат, остальным трём — все четыре карты, пока девятый не сыграл.
    const s = start({ entries: entries(16, (i) => (i === 4 || i === 8 ? 'Алматы' : '')), groups: 8 });
    expect(cardCounts(s).get('9')).toBe(3);
    for (let seed = 1; seed < 40; seed++) expect(met(drawRest(s, dice(seed)))).toBe(0);
  });

  it('корзина расширяется, если в своих группах земляков не развести', () => {
    // Второй ряд 9–12 (группы 5–8) — все из региона, который уже стоит в группах 5–8.
    const s = start({ entries: entries(16, (i) => (i >= 4 && i < 12 ? 'Алматы' : '')), groups: 8 });
    expect(who(s)).toHaveLength(8);
    expect(met(drawRest(s, dice(5)))).toBe(0);
  });

  it('в регионе людей больше, чем групп, — расходятся как можно шире, а остальных это не сводит', () => {
    const s = start({ entries: entries(29, (i) => (i % 3 === 0 ? 'Астана' : i % 5 === 1 ? 'Алматы' : '')), groups: 8, places: [2, 3, 4] });
    // Астана — десять на восемь групп: две встречи неизбежны, Алматы — ни одной.
    for (let seed = 1; seed < 40; seed++) expect(met(drawRest(s, dice(seed)))).toBe(2);
  });

  it('все из одного региона — жребий обычный', () => {
    const s = start({ entries: entries(16, () => 'Астана'), groups: 4, places: [2, 3, 4] });
    expect(cardCounts(s).get('5')).toBe(4);
    expect(drawRest(s, dice(2)).picks).toHaveLength(16);
  });
});
