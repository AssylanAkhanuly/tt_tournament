/* Разбор PDF-карты UMO6 врача сборной ✳ (06.12.2026, просьба владельца продукта: «кнопка загрузки, которая разберёт
   файл и заполнит карту»). Карта — четыре страницы (описание — docs/refs/umo6-karta-vracha-2026-12-04.md); текст
   извлекается по страницам (`unpdf`), здесь он раскладывается в черновик карты состояния — те же поля, что врач
   вводит руками. Сохраняет черновик врач сам, после просмотра («Сохранить»).

   Откуда что:
   - стр. 3 «Девять блоков состояния» — состояние каждого блока (у сердца — допуск / дообследование);
   - стр. 2 «Что снижает показатель» и «Насколько блок важен» — потеря и вес блока; балл восстанавливается обратно
     формулой показателя: балл = 1 − потеря × Σ весов / (100 × вес), блок без потери — 1; у опоры балл напечатан
     на стр. 1 («балл 0,70») — берётся он;
   - стр. 1 — «Анамнез», «Жалобы на боль», «Осанка» и зоны опоры (выраженность и заметка);
   - стр. 2 «Коротко» — «Главное», «Под наблюдением», «Что делаем»;
   - стр. 4 — план мероприятий: строка «мероприятие срок», срок отделяется по известным оборотам в конце строки.
   Заметок блоков и допуска в карте врача нет — их разбор не трогает. Чистая часть без базы и без файлов. */

export class UmoPdfError extends Error {}

const BLOCK_BY_N = ['nutrition', 'oxygen', 'load', 'support', 'immune', 'vision', 'heart', 'liver', 'water'];
const BLOCK_BY_TITLE: Record<string, string> = {
  'Питание и энергия': 'nutrition', Кислород: 'oxygen', 'Нагрузка и выгорание': 'load', 'Опора и движение': 'support',
  'Иммунная защита': 'immune', Зрение: 'vision', Печень: 'liver', Вода: 'water',
};
const STATUS: Record<string, string> = { 'в норме': 'ok', внимание: 'watch', вмешательство: 'act', допуск: 'cleared', дообследование: 'checkup' };
const LEVEL: Record<string, string> = { 'находок нет': 'none', незначительно: 'minor', умеренно: 'moderate', значимо: 'major' };
const ZONES: Record<string, string> = { 'Шея и грудной отдел': 'neck', 'Плечо и рабочая рука': 'shoulder', 'Поясница и таз': 'back', 'Колено и стопа': 'knee' };
/** Сроки плана, которые встречаются в картах врача, — по ним срок отделяется от мероприятия в конце строки. */
const WHEN = /\s(постоянно|сразу|осмотр врача команды|\d+\s*(?:раз[а]?\s+в\s+\S+|месяц\S*|дн\S*|недел\S*|год\S*))$/i;

/** Срок в конце строки плана: известный оборот или хвост с последнего «до / после / по» (не длиннее четырёх слов —
 *  «по Холтеру до допуска» даёт «до допуска»). */
function splitWhen(line: string): { what: string; when: string } {
  const fixed = line.match(WHEN);
  if (fixed) return { what: line.slice(0, fixed.index).trim(), when: fixed[1].trim() };
  const preps = [...line.matchAll(/\s(до|после|по)\s/gi)];
  const last = preps[preps.length - 1];
  if (last && last.index !== undefined) {
    const when = line.slice(last.index + 1).trim();
    if (when.split(/\s+/).length <= 4) return { what: line.slice(0, last.index).trim(), when };
  }
  return { what: line, when: '' };
}

const num = (s: string) => Number(s.replace(',', '.'));
/** Строки страницы. Шрифт карты печатает минус и часть значков символами личной области Юникода (U+E000…U+F8FF —
 *  например «−5,1» приходит как U+E09E и «5,1»): они убираются; неразрывные и узкие пробелы — обычные. */
const lines = (page: string | undefined) =>
  (page ?? '')
    .replace(/[-]/g, '')
    .replace(/[    ]/g, ' ')
    .split(/\r?\n/)
    .map((l) => l.replace(/ {2,}/g, ' ').trim())
    .filter(Boolean);
const isFooter = (l: string) => l.startsWith('UMO6 ·');
const comma = (n: number) => String(n).replace('.', ',');

export interface ParsedUmo {
  surname: string;
  date: string | null;
  card: {
    blocks: Record<string, { score: string; status: string }>;
    support: { history: string; pain: string; posture: string; zones: Record<string, { level: string; note: string }> };
    main: string;
    watch: string;
    actions: string;
    plan: { what: string; when: string; done: boolean }[];
  };
}

/** Строки раздела: после строки, начинающейся с `from`, до первой строки, начинающейся с одного из `to`. */
function section(ls: string[], from: string, to: string[]) {
  const start = ls.findIndex((l) => l.startsWith(from));
  if (start < 0) return [];
  const out: string[] = [];
  for (const l of ls.slice(start + 1)) {
    if (to.some((t) => l.startsWith(t)) || isFooter(l)) break;
    out.push(l);
  }
  return out;
}

/** «Главное …», «Под наблюдением …» — текст после подписи до следующей подписи, строки склеены. */
function summary(ls: string[], label: string, next: string[]) {
  const start = ls.findIndex((l) => l.startsWith(label + ' ') || l === label);
  if (start < 0) return '';
  const parts = [ls[start].slice(label.length).trim()];
  for (const l of ls.slice(start + 1)) {
    if (next.some((n) => l.startsWith(n + ' ') || l === n) || isFooter(l)) break;
    parts.push(l);
  }
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

export function parseUmoPdf(pages: string[]): ParsedUmo {
  const p1 = lines(pages[0]);
  const all = pages.join('\n');
  if (!/U\s?M\s?O\s?6/.test(all) || !p1.some((l) => l.includes('· осмотр'))) throw new UmoPdfError('Это не карта UMO6: нет шапки «… · осмотр …».');
  const head = p1.find((l) => l.includes('· осмотр'))!;
  const surname = head.split(/\s+/)[0];
  const dm = head.match(/(\d{2})\.(\d{2})\.(\d{4})\s*$/);
  const date = dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : null;

  // Состояния — со страницы «Девять блоков состояния».
  const blocks: ParsedUmo['card']['blocks'] = Object.fromEntries(BLOCK_BY_N.map((c) => [c, { score: '', status: '' }]));
  for (const l of lines(pages[2])) {
    const m = l.match(/^([1-9])\s.+\s(в норме|внимание|вмешательство|допуск|дообследование)$/);
    if (m) blocks[BLOCK_BY_N[Number(m[1]) - 1]].status = STATUS[m[2]];
  }

  // Баллы — из потерь и весов (стр. 2), у опоры — напечатанный (стр. 1).
  const p2 = lines(pages[1]);
  const pairs = (ls: string[]) => {
    const out: Record<string, number> = {};
    for (const l of ls) {
      const m = l.match(/^(.+?)\s([\d]+(?:[,.]\d+)?)$/);
      if (m && BLOCK_BY_TITLE[m[1]]) out[BLOCK_BY_TITLE[m[1]]] = num(m[2]);
    }
    return out;
  };
  const losses = pairs(section(p2, 'Что снижает показатель', ['Потеряно', 'Насколько']));
  const weights = pairs(section(p2, 'Насколько блок важен', ['Чем длиннее', 'Коротко']));
  const sumW = Object.values(weights).reduce((a, w) => a + w, 0);
  for (const [code, w] of Object.entries(weights)) {
    const loss = losses[code] ?? 0;
    const score = sumW && w ? Math.max(0, Math.min(1, 1 - (loss * sumW) / (100 * w))) : 1;
    blocks[code].score = comma(Math.round(score * 1000) / 1000);
  }
  const printed = p1.join(' ').match(/Опора и движение · балл (\d+[,.]\d+)/);
  if (printed) blocks.support.score = comma(Math.round(num(printed[1]) * 1000) / 1000);

  // Опора: анамнез, жалобы, осанка — «Подпись: выраженность» в одну строку.
  const text1 = p1.join(' ');
  const levelOf = (label: string) => {
    const m = text1.match(new RegExp(label + ':\\s*(находок нет|незначительно|умеренно|значимо)'));
    return m ? LEVEL[m[1]] : '';
  };
  const zones: ParsedUmo['card']['support']['zones'] = Object.fromEntries(Object.values(ZONES).map((z) => [z, { level: '', note: '' }]));
  let current: string | null = null;
  const start = p1.findIndex((l) => ZONES[l]);
  for (const l of start < 0 ? [] : p1.slice(start)) {
    if (isFooter(l)) break;
    if (ZONES[l]) {
      current = ZONES[l];
      continue;
    }
    if (!current) continue;
    const z = zones[current];
    const lv = l.match(/^(находок нет|незначительно|умеренно|значимо)\s*·\s*(.*)$/);
    if (lv && !z.level) {
      z.level = LEVEL[lv[1]];
      z.note = lv[2];
    } else z.note = (z.note + ' ' + l).trim();
  }

  // «Коротко».
  const labels = ['В порядке', 'Главное', 'Под наблюдением', 'Что делаем'];
  const short = section(p2, 'Коротко', ['UMO6 ·']);
  const main = summary(short, 'Главное', labels);
  const watch = summary(short, 'Под наблюдением', labels);
  const actions = summary(short, 'Что делаем', labels);

  // План.
  const plan = section(lines(pages[3]), 'Мероприятие', ['Назначения взяты'])
    .map((l) => ({ ...splitWhen(l), done: false }))
    .filter((p) => p.what);

  return {
    surname,
    date,
    card: { blocks, support: { history: levelOf('Анамнез'), pain: levelOf('Жалобы на боль'), posture: levelOf('Осанка'), zones }, main, watch, actions, plan },
  };
}
