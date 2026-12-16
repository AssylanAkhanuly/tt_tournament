/* Проверка трёх главных правил дизайн-системы:

   1. Цвет живёт только в токенах. Ищем «сырые» значения (#hex, rgb(), hsl())
      везде, кроме `src/theme/tokens.css` и `src/theme/themes.ts` — это источник.
   2. Все `var(--…)` ссылаются на существующий токен. Иначе бывает тихая
      поломка: переименовали токен, а инлайн-стиль в `.tsx` остался на старом
      имени — свойство становится невалидным, граница/цвет молча пропадают.
   3. Форма углов — тоже только токенами (`--r-…`). Правило появилось дорого:
      решение «интерфейс с прямыми углами» стоило 157 правок по двадцати
      файлам, потому что радиусы писали числами мимо шкалы. Круглое по сути
      (`50%` — точки, аватары, тумблер) под правило не попадает.

   Запуск: `npm run lint:colors`. */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Через fileURLToPath, а не `.pathname`: на Windows тот отдаёт «/C:/…», и
// join() склеивает «C:\C:\…» — проверка падала, не начав работу.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
/* Кит и токены переехали в приложение ✳ (01.09.2026): компоненты принадлежат
   тому, что отгружается, а Storybook показывает ровно их. Проверка идёт по
   обоим местам сразу — иначе сырой цвет в ките никто бы не поймал. */
const SCAN = ['src', 'gen', '../front/src/shared/kit'];
const SKIP_DIRS = new Set(['node_modules', 'out', 'assets']);
const TOKENS_FILE = '../front/src/shared/kit/theme/tokens.css';
/* Инструменты темы работают с «сырыми» цветами по своей природе: список тем,
   хранилище своей палитры и конструктор с пипетками. Всё остальное — только
   токены. */
const SKIP_RAW = new Set([
  TOKENS_FILE,
  // Вход Tailwind приложения ✳ (28.10.2026): после перевода на Tailwind в нём
  // живут палитра приложения и вещательная палитра табло (`@theme`) — это
  // определение токенов, как tokens.css, а не их использование.
  '../front/src/shared/kit/tailwind.src.css',
  '../front/src/shared/kit/theme/themes.ts',
  '../front/src/shared/kit/theme/custom.ts',
  'src/theme/Builder.tsx',
]);
/* Сборка Tailwind — артефакт, а не наш код: его пишет `npm run kit:css` из
   `src/kit/tailwind.src.css`. Внутри тысячи сырых цветов и радиусов самой
   библиотеки; проверять их бессмысленно, править нечего. Источник рядом
   проверяется как обычно. */
const GENERATED = new Set(['tailwind.css']);
const EXT = /\.(css|tsx|ts|html)$/;
const RAW = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g;
/* Радиус мимо токена: `border-radius: 12px`, `borderRadius: 14`. Разрешены
   `var(--…)`, `50%` (круглое по сути), `inherit` и `0`. Значение достаём и
   проверяем отдельно: лукахед внутри `\s*` отрабатывает на бэктрекинге и
   пропускает всё подряд. */
const RADIUS = /(?:border-radius|borderRadius)\s*:\s*([^;,}\n]+)/g;
const RADIUS_OK = /var\(--r-|^(?:'?"?50%"?'?|inherit|0)$/;
const VAR_USE = /var\(\s*(--[\w-]+)/g;
const VAR_DEF = /(--[\w-]+)\s*:/g;

const files = [];
for (const dir of SCAN) walk(join(ROOT, dir));

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (EXT.test(name) && !GENERATED.has(name)) files.push(full);
  }
}

const rel = (f) => relative(ROOT, f).replaceAll('\\', '/');
const read = (f) => readFileSync(f, 'utf8');

/* известные токены: всё, что объявлено в tokens.css, темах и в самих файлах */
const known = new Set(['--font']);
for (const m of read(join(ROOT, TOKENS_FILE)).matchAll(VAR_DEF)) known.add(m[1]);
for (const m of read(join(ROOT, '../front/src/shared/kit/theme/themes.ts')).matchAll(/'(--[\w-]+)'/g)) known.add(m[1]);
for (const f of files) for (const m of read(f).matchAll(VAR_DEF)) known.add(m[1]);
/* Палитра самого Tailwind ✳ (16.12.2026): у главной сайта цвета не из брендбука (решение владельца продукта) —
   `sky`, `zinc`, `orange` и т. п. Переменные Tailwind объявлены в его теме, а не в наших файлах, поэтому имя
   проверяется по шкале: известный цвет и ступень 50–950, плюс белый и чёрный. */
const TAILWIND_PALETTE = /^--color-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00|950)|white|black)$/;

const rawHits = [];
const unknownHits = [];
const radiusHits = [];
for (const file of files) {
  const path = rel(file);
  read(file)
    .split('\n')
    .forEach((line, i) => {
      const where = `${path}:${i + 1}`;
      if (!SKIP_RAW.has(path)) {
        // color-mix(...) считает прозрачность от токена — это разрешено
        const hits = line.replace(/color-mix\([^)]*\)/g, '').match(RAW);
        if (hits) rawHits.push(`${where}  ${hits.join(', ')}  →  ${line.trim().slice(0, 90)}`);
      }
      if (!SKIP_RAW.has(path)) {
        for (const m of line.matchAll(RADIUS)) {
          const value = m[1].trim();
          if (!RADIUS_OK.test(value)) {
            radiusHits.push(`${where}  ${value}  →  ${line.trim().slice(0, 90)}`);
          }
        }
      }
      for (const m of line.matchAll(VAR_USE)) {
        if (!known.has(m[1]) && !TAILWIND_PALETTE.test(m[1])) unknownHits.push(`${where}  ${m[1]}  →  ${line.trim().slice(0, 90)}`);
      }
    });
}

/* ── Контраст подписи на заливке ───────────────────────────────────
   Цвет подписи на акценте и на зелёном темы считают сами (`inkOn` в
   themes.ts), и один раз этот расчёт уже врал: порог по яркости оставлял
   белую подпись там, где она не читалась — в 16 темах из 32. Проверяем не
   намерение, а число: норма AA для подписи 16 px полужирным — 4.5 : 1. */
const AA = 4.5;
const hexOf = (h) => {
  const v = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
};
const lumaOf = (c) =>
  hexOf(c)
    .map((v) => {
      const x = v / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    })
    .reduce((s, x, i) => s + [0.2126, 0.7152, 0.0722][i] * x, 0);
const contrastOf = (a, b) => {
  const [hi, lo] = [lumaOf(a), lumaOf(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const themesSrc = readFileSync(join(ROOT, '../front/src/shared/kit/theme/themes.ts'), 'utf8');
const inkHits = [];
for (const m of themesSrc.matchAll(
  /id: '([a-z-]+)'[\s\S]{0,400}?seeds: (?:light|dark)\(\{ accent: '(#[0-9a-f]{6})'/g,
)) {
  const [, id, accent] = m;
  const best = Math.max(contrastOf(accent, '#ffffff'), contrastOf(accent, '#101725'));
  if (best < AA) inkHits.push(`тема ${id}: акцент ${accent} — лучший контраст подписи ${best.toFixed(2)} : 1`);

  /* Та же проверка для глубокой заливки действия (`--c-action`): акцент,
     уведённый в тон тёмного поля. Считаем ровно как themes.ts. */
  const hexA = hexOf(accent);
  const hexD = hexOf('#04060c');
  const mixAt = (t) =>
    '#' + hexA.map((x, i) => Math.round(hexD[i] + (x - hexD[i]) * t).toString(16).padStart(2, '0')).join('');
  const steps = [0.75, 0.66, 0.58, 0.5, 0.42];
  const action = steps.map(mixAt).find((c) => Math.max(contrastOf(c, '#ffffff'), contrastOf(c, '#101725')) >= AA);
  if (!action) {
    const last = mixAt(steps.at(-1));
    const best = Math.max(contrastOf(last, '#ffffff'), contrastOf(last, '#101725'));
    inkHits.push(`тема ${id}: заливка действия ${last} — лучший контраст подписи ${best.toFixed(2)} : 1`);
  }
}

let bad = false;
if (inkHits.length) {
  bad = true;
  console.error(`Подпись на акценте не читается (${inkHits.length}):\n` + inkHits.join('\n'));
  console.error(`\nПочини: сдвинь акцент темы по светлоте — при любом тексте нужно ${AA} : 1.\n`);
}
if (rawHits.length) {
  bad = true;
  console.error(`Сырые цвета вне токенов (${rawHits.length}):\n` + rawHits.join('\n'));
  console.error(`\nПочини: замени на var(--c-…) из ${TOKENS_FILE}.\n`);
}
if (unknownHits.length) {
  bad = true;
  console.error(`Ссылки на несуществующие токены (${unknownHits.length}):\n` + unknownHits.join('\n'));
  console.error(`\nПочини: имя токена изменилось — возьми актуальное из ${TOKENS_FILE}.\n`);
}
if (radiusHits.length) {
  bad = true;
  console.error(`Радиусы вне токенов (${radiusHits.length}):\n` + radiusHits.join('\n'));
  console.error(`\nПочини: возьми --r-xs/sm/md/lg из ${TOKENS_FILE}; круглое — 50%.\n`);
}
if (bad) process.exit(1);
console.log(
  `Токены в порядке: ${files.length} файлов, сырых цветов и радиусов нет, все var(--…) существуют.`,
);
