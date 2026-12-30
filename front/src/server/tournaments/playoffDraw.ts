/* Раскладка вышедших из групп по сетке — чистая часть, без базы ✳ (вынесена из `schedule.ts` 30.12.2026: та же нужна финалу
   «Подгрупп», `poolsPlan.ts`). Тесты — `schedule.engine.test.ts`. */

/** Порядок посевов по позициям сетки: 8 → [1, 8, 4, 5, 2, 7, 3, 6]. */
export function seedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const target = order.length * 2 + 1;
    order = order.flatMap((s) => [s, target - s]);
  }
  return order;
}

export const bitLength = (n: number) => (n === 0 ? 0 : Math.floor(Math.log2(n)) + 1);

/** В каком круге встретятся позиции `p` и `q` сетки, если оба будут выигрывать. */
export const meetRound = (p: number, q: number) => bitLength(p ^ q);

function outsideIn(n: number): number[] {
  const out: number[] = [];
  let lo = 0, hi = n - 1;
  while (lo <= hi) { out.push(lo); if (lo !== hi) out.push(hi); lo += 1; hi -= 1; }
  return out;
}

/** Позиции сетки сверху вниз: `[группа, место]` или null — пропуск круга. */
export function playoffDraw(groupSizes: number[], advance: number): ([number, number] | null)[] {
  const entrants: [number, number][] = [];
  for (let p = 1; p <= advance; p++) groupSizes.forEach((size, g) => { if (size >= p) entrants.push([g, p]); });
  let size = 2;
  while (size < entrants.length) size *= 2;
  const order = seedOrder(size);
  const posOfSeed = new Map(order.map((seed, pos) => [seed, pos]));
  const slots: ([number, number] | null)[] = Array(size).fill(null);
  const gs = outsideIn(groupSizes.length).filter((g) => groupSizes[g] >= 1);
  gs.forEach((g, i) => { slots[posOfSeed.get(i + 1)!] = [g, 1]; });
  // Порядок множества позиций в Python — по возрастанию номера (маленькие целые в set).
  const real = [...new Set(Array.from({ length: entrants.length }, (_, i) => posOfSeed.get(i + 1)!))].sort((a, b) => a - b);
  for (let place = 2; place <= advance; place++) {
    for (const g of gs) {
      if (groupSizes[g] < place) continue;
      const mates = slots.flatMap((s, pos) => (s && s[0] === g ? [pos] : []));
      const free = real.filter((pos) => slots[pos] === null);
      let best = free[0];
      let bestKey = [-Infinity, -Infinity];
      for (const pos of free) {
        const key = [Math.min(...mates.map((m) => meetRound(pos, m))), order[pos]];
        if (key[0] > bestKey[0] || (key[0] === bestKey[0] && key[1] > bestKey[1])) { best = pos; bestKey = key; }
      }
      slots[best] = [g, place];
    }
  }
  return slots;
}
