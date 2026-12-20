/* Узор главной сайта — линии высот (SITE.md «Главная на песочном фоне») ✳ 20.12.2026. Рисует
   `public/landing/contours.svg` — плитку без швов: высота собрана из волн, у которых период — сторона плитки, линии
   одинаковой высоты ищутся по клеткам («marching squares») и сглаживаются. Каждая четвёртая линия — толще и белая.
   Запуск: `node scripts/site-contours.mjs`. */
import { writeFileSync } from 'node:fs';

const TILE = 2400;
const CELL = 24;
const STEP = 0.26;
const N = TILE / CELL;
const k = (2 * Math.PI) / TILE;
const height = (x, y) => Math.sin(2 * k * x + 1.8 * Math.sin(k * y)) + Math.sin(2 * k * y + 1.5 * Math.sin(k * x)) + 0.55 * Math.sin(k * (x + y));

/** Отрезки одного уровня: у каждого конца — ключ ребра клетки, по нему отрезки сшиваются в линии. */
function segments(v) {
  const out = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const [x, y] = [i * CELL, j * CELL];
      const [a, b, c, d] = [height(x, y), height(x + CELL, y), height(x + CELL, y + CELL), height(x, y + CELL)];
      const cross = [];
      if (a > v !== b > v) cross.push([`h${i},${j}`, x + (CELL * (v - a)) / (b - a), y]);
      if (b > v !== c > v) cross.push([`v${i + 1},${j}`, x + CELL, y + (CELL * (v - b)) / (c - b)]);
      if (d > v !== c > v) cross.push([`h${i},${j + 1}`, x + (CELL * (v - d)) / (c - d), y + CELL]);
      if (a > v !== d > v) cross.push([`v${i},${j}`, x, y + (CELL * (v - a)) / (d - a)]);
      for (let n = 0; n + 1 < cross.length; n += 2) out.push([cross[n], cross[n + 1]]);
    }
  }
  return out;
}

function chains(segs) {
  const at = new Map();
  segs.forEach((s, n) => s.forEach(([key]) => at.set(key, [...(at.get(key) ?? []), n])));
  const used = new Set();
  const walk = (line, from) => {
    for (let key = from; ; ) {
      const n = at.get(key).find((m) => !used.has(m));
      if (n === undefined) return line;
      used.add(n);
      const next = segs[n].find(([q]) => q !== key);
      line.push(next);
      key = next[0];
    }
  };
  const out = [];
  segs.forEach((s, n) => {
    if (used.has(n)) return;
    used.add(n);
    const back = walk([s[0]], s[0][0]).reverse();
    out.push([...back, ...walk([s[1]], s[1][0])]);
  });
  return out;
}

const r = (n) => +n.toFixed(1);
/** Сглаживание: кривая через середины, вершины — опорные точки; у краёв плитки концы остаются на месте. */
function path(line) {
  const p = line.map(([, x, y]) => [x, y]);
  let d = `M${r(p[0][0])} ${r(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${r(p[i][0])} ${r(p[i][1])} ${r((p[i][0] + p[i + 1][0]) / 2)} ${r((p[i][1] + p[i + 1][1]) / 2)}`;
  return `${d}L${r(p.at(-1)[0])} ${r(p.at(-1)[1])}`;
}

/** Мелкие петли у самых вершин читаются случайными завитками — их нет. Линия от края плитки до края — не петля. */
const SMALL = 420;
const length = (line) => line.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[1] - line[i][1], p[2] - line[i][2]), 0);
const visible = (line) => line[0][0] !== line.at(-1)[0] || length(line) > SMALL;

const thin = [];
const bold = [];
for (let level = -10; level <= 10; level++) (level % 4 === 0 ? bold : thin).push(...chains(segments(level * STEP + 1e-6)).filter(visible).map(path));
writeFileSync(
  new URL('../public/landing/contours.svg', import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}" viewBox="0 0 ${TILE} ${TILE}" fill="none" stroke-linecap="round"><path stroke="#4a3a1c" stroke-opacity=".17" stroke-width="1.4" d="${thin.join('')}"/><path stroke="#fff" stroke-opacity=".75" stroke-width="2.4" d="${bold.join('')}"/></svg>\n`,
);

/* Холм первого экрана: игрок стоит за ним. Край маски — та же белая линия уровня 0, что и в узоре под ним, поэтому
   игрок срезан не прямой, а линией узора. Вершина холма в плитке — (1420, 1022); на странице плитка стоит от правого
   края так, чтобы вершина была в 260 px от него и в 650 px от верха (`CONTOURS` в `landingStyles.ts`). */
const HILL = { x: 680, y: 372, width: 1000, height: 820, peak: [1420, 1022] };
const trace = (dir) => {
  let [x, y] = HILL.peak;
  const out = [];
  for (; x >= HILL.x - 20 && x <= HILL.x + HILL.width + 20; x += dir * 10) {
    for (let n = 0; n < 8; n++) y -= Math.max(-20, Math.min(20, (height(x, y) - 1e-6) / ((height(x, y + 1) - height(x, y - 1)) / 2)));
    out.push([, x - HILL.x, y - HILL.y]);
  }
  return out;
};
const ridge = [...trace(-1).reverse(), ...trace(1).slice(1)];
writeFileSync(
  new URL('../public/landing/hero/hill.svg', import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${HILL.width}" height="${HILL.height}" viewBox="0 0 ${HILL.width} ${HILL.height}"><path d="${path(ridge)}V-9H-20Z"/></svg>\n`,
);
