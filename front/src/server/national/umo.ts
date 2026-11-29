import catalog from './umo.catalog.json';

/* УМО — динамика углублённого медицинского осмотра ✳ (перенос back/national/umo.py — 29.11.2026; NATIONAL.md
   «Медкарта: УМО»). Чистая часть без базы: каталог (9 блоков, `umo.catalog.json` — выгружен из Python
   `back/national/tools/dump_umo_catalog.py`, после удаления Django правится прямо в нём), расчётные параметры,
   «последнее значение», Δ к базе и к предыдущему, статус по референсу. Референсы — из женской карточки
   лаборатории НЦСМиР: у параметров `female_ref` мужчине не показываются (QUESTIONS 23.1). */

export interface Param {
  code: string; name: string; unit: string; ref: [number | null, number | null]; kind: 'num' | 'text'; key: boolean;
  reflects: string; signal: string; female_ref: boolean; female_only: boolean; calc: boolean;
}
export interface Block { code: string; n: number; title: string; about: string; impact: string; control: boolean; params: string[] }

export const PARAMS = new Map((catalog.params as Param[]).map((p) => [p.code, p]));
export const BLOCKS = catalog.blocks as Block[];

type Nums = Record<string, number | null>;
type Ctx = { height: number | null };

const div = (a: number | null | undefined, b: number | null | undefined) => (a !== null && a !== undefined && b ? a / b : null);
const has = (v: Nums, k: string) => v[k] !== null && v[k] !== undefined;

/** Формулы расчётных параметров — те же, что лямбды каталога Python. */
const CALC: Record<string, (v: Nums, c: Ctx) => number | null> = {
  bmi: (v, c) => (c.height ? div(v.weight, (c.height / 100) ** 2) : null),
  load_volume: (v) => (has(v, 'sessions') && has(v, 'session_hours') ? v.sessions! * v.session_hours! : null),
  cortisol_testosterone: (v) => div(v.cortisol, v.testosterone),
  water_target: (v) => (has(v, 'weight') ? v.weight! * 30 : null),
};

for (const p of PARAMS.values()) {
  if (p.calc && !CALC[p.code]) throw new Error(`УМО: у расчётного параметра ${p.code} нет формулы`);
}

export class UmoError extends Error {}

const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;

/** Число из ввода врача: запятая или точка, пробелы убираются; пусто — null; не число — ошибка. */
export function parseNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().replace(/,/g, '.').replace(/ /g, '');
  if (!s) return null;
  if (!NUMBER.test(s)) throw new UmoError('not a number');
  return Number(s);
}

/** Проверить ввод осмотра: только вводимые параметры, числа — числами. Пустая строка — «стереть». */
export function cleanValues(values: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!values || typeof values !== 'object' || Array.isArray(values)) return out;
  for (const [code, raw] of Object.entries(values as Record<string, unknown>)) {
    const p = PARAMS.get(code);
    if (!p || p.calc) throw new UmoError(`Неизвестный параметр: ${code}.`);
    let text = raw === null || raw === undefined ? '' : String(raw).trim();
    if (text && p.kind === 'num') {
      try { parseNumber(text); } catch { throw new UmoError(`«${p.name}» — нужно число.`); }
      text = text.replace(/,/g, '.').replace(/ /g, '');
    }
    if ([...text].length > 300) throw new UmoError(`«${p.name}» — не длиннее 300 знаков.`);
    out[code] = text;
  }
  return out;
}

/** `round(x, n)` Python: по точному двоичному значению, ровно половина — к чётному. */
export function pyRound(x: number, n: number): number {
  if (!Number.isFinite(x)) return x;
  const exact = Math.abs(x).toFixed(100); // точная десятичная запись двоичного числа (до 100 знаков хватает)
  const [int, frac] = exact.split('.');
  const keep = frac.slice(0, n);
  const rest = frac.slice(n);
  let digits = BigInt(int + keep);
  const half = rest[0] === '5' && /^0*$/.test(rest.slice(1));
  if (rest[0] > '5' || (rest[0] === '5' && !half) || (half && digits % BigInt(2) === BigInt(1))) digits += BigInt(1);
  const s = digits.toString().padStart(n + 1, '0');
  const value = Number(n ? `${s.slice(0, -n)}.${s.slice(-n)}` : s);
  return x < 0 ? -value : value;
}

const refOf = (p: Param, sex: string): [number | null, number | null] => (p.female_ref && sex !== 'f' ? [null, null] : p.ref);

function status(value: number | null, [lo, hi]: [number | null, number | null]) {
  if (value === null || (lo === null && hi === null)) return null;
  if (lo !== null && value < lo) return 'low';
  if (hi !== null && value > hi) return 'high';
  return 'ok';
}

export interface ExamInput { values: Record<string, string>; height: number | null }

/** Блоки с параметрами по осмотрам; `exams` — от старых к новым. */
export function table(exams: ExamInput[], sex: string) {
  const nums: Nums[] = exams.map((e) => {
    const v: Nums = {};
    for (const [c, x] of Object.entries(e.values)) {
      const p = PARAMS.get(c);
      if (p) v[c] = p.kind === 'num' ? parseNumber(x) : null;
    }
    const ctx = { height: e.height };
    for (const p of PARAMS.values()) {
      if (!p.calc) continue;
      const r = CALC[p.code](v, ctx);
      v[p.code] = r === null || !Number.isFinite(r) ? null : r;
    }
    return v;
  });
  return BLOCKS.map((b) => {
    let numeric = 0, low = 0, high = 0;
    const params = [];
    for (const code of b.params) {
      const p = PARAMS.get(code)!;
      if (p.female_only && sex === 'm') continue;
      const series: (number | string | null)[] = p.kind === 'num'
        ? nums.map((v) => v[code] ?? null)
        : exams.map((e) => e.values[code] || null);
      const filled = series.filter((x) => x !== null);
      const last = filled.length ? filled[filled.length - 1] : null;
      const ref = refOf(p, sex);
      const row = {
        code, name: p.name, unit: p.unit, kind: p.kind, key: p.key, calc: p.calc, ref_min: ref[0], ref_max: ref[1], reflects: p.reflects, signal: p.signal,
        values: series.map((x) => (typeof x === 'number' ? pyRound(x, 4) : x)),
        last: typeof last === 'number' ? pyRound(last, 4) : last,
        delta_base_pct: null as number | null, delta_prev: null as number | null, status: null as string | null,
        statuses: series.map((x) => (p.kind === 'num' ? status(x as number | null, ref) : null)),
      };
      if (p.kind === 'num' && filled.length) {
        numeric += 1;
        const nf = filled as number[];
        const lastN = nf[nf.length - 1];
        if (nf.length > 1) {
          const [base, prev] = [nf[0], nf[nf.length - 2]];
          row.delta_base_pct = base ? pyRound(((lastN - base) / base) * 100, 1) : null;
          row.delta_prev = pyRound(lastN - prev, 4);
        }
        row.status = status(lastN, ref);
        if (row.status === 'low') low += 1;
        if (row.status === 'high') high += 1;
      }
      params.push(row);
    }
    return { code: b.code, n: b.n, title: b.title, about: b.about, impact: b.impact, control: b.control, params, summary: { numeric, low, high } };
  });
}
