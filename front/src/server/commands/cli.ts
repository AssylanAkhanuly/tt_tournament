/* Общая часть команд обслуживания ✳ (29.11.2026, замена `manage.py` — MIGRATION.md): разбор
   `--ключ значение`, ошибка команды и вывод. Запуск — `npm run manage -- <команда> …` (scripts/manage.ts). */

export class CommandError extends Error {}

export type Args = Record<string, string | undefined>;
export type Out = (line: string) => void;

/** `--email a --reset x.xlsx` → `[{ email: 'a', reset: 'true' }, ['x.xlsx']]`. Флаг без значения — 'true'. */
/** Флаги без значения — они не забирают следующее слово (`--wipe men.xlsx`). */
export const BOOLEAN_FLAGS = new Set(['reset', 'wipe', 'dry-run', 'update-regions', 'off']);

export function parseArgs(argv: string[]): [Args, string[]] {
  const out: Args = {};
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eqAt = a.indexOf('=');
      if (eqAt > 0) { out[a.slice(2, eqAt)] = a.slice(eqAt + 1); continue; }
      const next = argv[i + 1];
      if (!BOOLEAN_FLAGS.has(a.slice(2)) && next !== undefined && !next.startsWith('--')) { out[a.slice(2)] = next; i += 1; } else out[a.slice(2)] = 'true';
    } else rest.push(a);
  }
  return [out, rest];
}

export const flag = (a: Args, name: string) => a[name] === 'true';
