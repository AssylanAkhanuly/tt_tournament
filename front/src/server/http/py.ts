/* Как Python обходится со значениями из тела запроса ✳ (29.11.2026, MIGRATION.md): правила Django
   писали `int(x)` и `bool(x)` поверх того, что пришло в JSON. Чтобы ответ остался прежним, перенесённые
   правила разбирают значения так же. */

export class PyValueError extends Error {}

/** `int(x)`: целое из числа (дробь отбрасывается), строки цифр или bool; иначе — ошибка. */
export function pyInt(value: unknown): number {
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === 'string' && /^\s*[+-]?\d+(?:_\d+)*\s*$/.test(value)) return Number(value.replace(/_/g, '').trim());
  throw new PyValueError(`invalid literal for int(): ${String(value)}`);
}

/** `bool(x)`: ложны null, false, 0, пустая строка, пустой список и пустой словарь. */
export function truthy(value: unknown): boolean {
  if (value === null || value === undefined || value === false || value === 0 || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value as object).length > 0;
  return true;
}

/** `str(x)` для сравнения идентификаторов: None → «None». */
export const pyStr = (value: unknown) => (value === null || value === undefined ? 'None' : String(value));
