/* Деньги рейтинга — десятичные, как `DecimalField` Django ✳ (29.11.2026, MIGRATION.md).

   Числа в базе — `numeric(6,2)` и т. п., Postgres отдаёт их строкой («82.01»). Складывать их во float
   нельзя: Python складывал `Decimal` точно, и сумма журнала обязана сходиться до копейки. Поэтому
   значения рейтинга считаются в сотых долях целыми (`toCents`), а число движка в поле записывается так
   же, как `Decimal(str(x)).quantize(...)` в Python: от кратчайшей записи числа, округлением половины к
   чётному (правило `Decimal` по умолчанию). */

/** Кратчайшая запись числа без экспоненты: «1e-7» → «0.0000001». */
function plain(x: number): string {
  const s = String(x);
  if (!/e/i.test(s)) return s;
  const [mant, expRaw] = s.toLowerCase().split('e');
  const exp = Number(expRaw);
  const neg = mant.startsWith('-');
  const [intPart, frac = ''] = (neg ? mant.slice(1) : mant).split('.');
  const digits = intPart + frac;
  const point = intPart.length + exp;
  const body = point <= 0 ? '0.' + '0'.repeat(-point) + digits : point >= digits.length ? digits + '0'.repeat(point - digits.length) : digits.slice(0, point) + '.' + digits.slice(point);
  return (neg ? '-' : '') + body;
}

/** `Decimal(str(x)).quantize(Decimal('0.01'))` — строкой с ровно `places` знаками. */
export function quantize(x: number | string, places = 2): string {
  const s = typeof x === 'number' ? plain(x) : x.trim();
  const neg = s.startsWith('-');
  const [i, f = ''] = (neg || s.startsWith('+') ? s.slice(1) : s).split('.');
  const keep = f.slice(0, places).padEnd(places, '0');
  const rest = f.slice(places);
  let digits = Number((i || '0') + keep); // значения рейтинга — единицы знаков, точность не теряется
  if (rest && /[1-9]/.test(rest)) {
    const first = Number(rest[0]);
    const tail = /[1-9]/.test(rest.slice(1));
    // Половина к чётному: ровно половина — вверх, только если последняя цифра нечётная.
    if (first > 5 || (first === 5 && (tail || digits % 2 === 1))) digits += 1;
  }
  const str = digits.toString().padStart(places + 1, '0');
  const out = places ? `${str.slice(0, -places)}.${str.slice(-places)}` : str;
  return neg && /[1-9]/.test(out) ? '-' + out : out;
}

/** «82.01» → 8201. */
export function toCents(v: string | number | null | undefined): number {
  if (v === null || v === undefined || v === '') return 0;
  return Number(quantize(typeof v === 'number' ? v : String(v), 2).replace('.', ''));
}

/** 8201 → «82.01». */
export function fromCents(c: number): string {
  const neg = c < 0;
  const s = String(Math.abs(c)).padStart(3, '0');
  return `${neg ? '-' : ''}${s.slice(0, -2)}.${s.slice(-2)}`;
}

/** Число из строки базы для движка (`float(Decimal)`). */
export const num = (v: string | null | undefined) => (v === null || v === undefined ? 0 : Number(v));
