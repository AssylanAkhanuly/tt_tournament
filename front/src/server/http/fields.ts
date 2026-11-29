/* Проверка полей в духе сериализаторов DRF ✳ (29.11.2026, MIGRATION.md): одинаковые тексты и форма
   ошибок (`{поле: [текст]}`, у вложенного объекта — вложенно), обрезка строк по краям до проверки длины
   (`trim_whitespace`), числа и флажки из строк — как принимал DRF. Каждая перенесённая ручка собирает свою
   проверку из этих кирпичей, чтобы ответы с ошибками не поменялись вместе с сервером. */

import type { FieldErrors } from './drf';

export const REQUIRED = 'Обязательное поле.';
export const NOT_NULL = 'Это поле не может быть пустым.';

export type Obj = Record<string, unknown>;
export type Check<T> = (value: unknown) => { ok: true; value: T } | { ok: false; error: string };

export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export const text = (max: number, nullable = false): Check<string | null> => (v) => {
  if (v === null) return nullable ? { ok: true, value: null } : { ok: false, error: NOT_NULL };
  if (typeof v !== 'string' && typeof v !== 'number') return { ok: false, error: 'Not a valid string.' };
  const s = String(v).trim();
  if (s.length > max) return { ok: false, error: `Убедитесь, что это значение содержит не более ${max} символов.` };
  return { ok: true, value: s };
};

export const int = (min: number, max: number): Check<number> => (v) => {
  if (v === null) return { ok: false, error: NOT_NULL };
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*-?\d+(\.0*)?\s*$/.test(v) ? Number(v) : NaN;
  if (!Number.isInteger(n)) return { ok: false, error: 'Требуется целочисленное значение.' };
  if (n < min) return { ok: false, error: `Убедитесь, что это значение больше либо равно ${min}.` };
  if (n > max) return { ok: false, error: `Убедитесь, что это значение меньше либо равно ${max}.` };
  return { ok: true, value: n };
};

// Как `BooleanField` DRF: принимает и строки/числа, которыми формы шлют флажки.
const TRUE = new Set<unknown>([true, 'true', 'True', 'TRUE', 'on', 'On', 'ON', '1', 1, 'yes', 'Yes', 'YES', 'y', 'Y']);
const FALSE = new Set<unknown>([false, 'false', 'False', 'FALSE', 'off', 'Off', 'OFF', '0', 0, 'no', 'No', 'NO', 'n', 'N']);
export const bool: Check<boolean> = (v) =>
  TRUE.has(v) ? { ok: true, value: true } : FALSE.has(v) ? { ok: true, value: false } : { ok: false, error: 'Must be a valid boolean.' };

export const choice = <T extends string | number>(values: readonly T[]): Check<T> => (v) => {
  const hit = values.find((c) => String(c) === String(v));
  return hit !== undefined && v !== null ? { ok: true, value: hit } : { ok: false, error: `Значения ${JSON.stringify(v)} нет среди допустимых вариантов.` };
};

export function fields<T>(data: unknown, spec: Record<string, Check<unknown> | ((v: unknown) => { ok: true; value: unknown } | { ok: false; errors: FieldErrors | string })>):
  { ok: true; value: T } | { ok: false; errors: FieldErrors } {
  if (!isObj(data)) return { ok: false, errors: { non_field_errors: ['Недопустимые данные. Ожидался dictionary, но был получен ' + typeof data + '.'] } };
  const out: Obj = {};
  const errors: FieldErrors = {};
  for (const [key, check] of Object.entries(spec)) {
    if (!(key in data)) { errors[key] = [REQUIRED]; continue; }
    const r = (check as (v: unknown) => { ok: boolean; value?: unknown; error?: string; errors?: FieldErrors | string })(data[key]);
    if (r.ok) out[key] = r.value;
    else if (r.errors !== undefined) errors[key] = typeof r.errors === 'string' ? [r.errors] : r.errors;
    else errors[key] = [r.error!];
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: out as T };
}

export const nested = <T>(spec: Parameters<typeof fields>[1]) => (v: unknown) => {
  if (v === null) return { ok: false as const, errors: NOT_NULL };
  const r = fields<T>(v, spec);
  return r.ok ? r : { ok: false as const, errors: r.errors };
};


/** `DecimalField(max_digits, decimal_places)` DRF: число или строка, не больше знаков после запятой и
 *  всего; на выходе — строка с ровно `places` знаками (как хранит Postgres). */
export const decimal = (maxDigits: number, places: number, min?: number): Check<string> => (v) => {
  if (v === null) return { ok: false, error: NOT_NULL };
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) || (typeof v === 'number' && !Number.isFinite(v))) return { ok: false, error: 'Требуется численное значение.' };
  const neg = s.startsWith('-');
  const [i, f = ''] = s.replace(/^[-+]/, '').split('.');
  const frac = f.replace(/0+$/, '');
  const int = i.replace(/^0+/, '');
  if (frac.length > places) return { ok: false, error: `Убедитесь, что в числе не больше ${places} знаков после запятой.` };
  if (int.length + frac.length > maxDigits) return { ok: false, error: `Убедитесь, что в числе не больше ${maxDigits} цифр.` };
  if (int.length > maxDigits - places) return { ok: false, error: `Убедитесь, что в числе не больше ${maxDigits - places} цифр перед запятой.` };
  const value = `${neg && /[1-9]/.test(int + frac) ? '-' : ''}${int || '0'}${places ? '.' + frac.padEnd(places, '0') : ''}`;
  if (min !== undefined && Number(value) < min) return { ok: false, error: `Убедитесь, что это значение больше либо равно ${min}.` };
  return { ok: true, value };
};

/** Поле, принимающее `null` (`allow_null=True`). */
export const nullable = <T>(check: Check<T>): Check<T | null> => (v) => (v === null ? { ok: true, value: null } : check(v));

/** `DateField`: «ГГГГ-ММ-ДД» настоящего дня. */
export const date: Check<string> = (v) => {
  const m = typeof v === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim()) : null;
  if (m) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]) return { ok: true, value: (v as string).trim() };
  }
  return { ok: false, error: 'Неправильный формат date. Используйте один из этих форматов: YYYY-MM-DD.' };
};

/** `DateTimeField`: ISO 8601; без пояса — время проекта (Asia/Almaty, +05:00). На выходе — UTC ISO. */
export const datetime: Check<string> = (v) => {
  const m = typeof v === 'string'
    ? /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(v.trim())
    : null;
  if (m) {
    const zone = m[5] ? (m[5] === 'Z' ? 'Z' : m[5].length === 5 ? `${m[5].slice(0, 3)}:${m[5].slice(3)}` : m[5]) : '+05:00';
    const d = new Date(`${m[1]}T${m[2]}${m[3] ?? ':00'}${zone}`);
    if (!Number.isNaN(d.getTime())) return { ok: true, value: d.toISOString() };
  }
  return { ok: false, error: 'Неправильный формат datetime. Используйте один из этих форматов: YYYY-MM-DDThh:mm[:ss[.uuuuuu]][+HH:MM|-HH:MM|Z].' };
};

export const uuid: Check<string> = (v) =>
  typeof v === 'string' && /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(v.trim())
    ? { ok: true, value: v.trim().toLowerCase() }
    : { ok: false, error: 'Введите правильный UUID.' };

/** Только присланные поля спецификации (PATCH, `partial=True`). */
export const present = <S extends Record<string, unknown>>(spec: S, data: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(spec).filter(([k]) => k in data)) as Partial<S>;
