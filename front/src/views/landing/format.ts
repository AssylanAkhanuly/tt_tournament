/* Даты на главной: «15–17 декабря 2026», «30 ноября – 2 декабря 2026», «20 декабря 2026». */

const day = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', timeZone: 'UTC' });
const dayMonth = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const full = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);
const strip = (s: string) => s.replace(/\s?г\.$/, '');

export function dateRange(start: string | null, end: string | null): string {
  if (!start) return 'Дата уточняется';
  const a = parse(start);
  if (!end || end === start) return strip(full.format(a));
  const b = parse(end);
  if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${strip(full.format(a))} – ${strip(full.format(b))}`;
  if (a.getUTCMonth() !== b.getUTCMonth()) return `${dayMonth.format(a)} – ${strip(full.format(b))}`;
  return `${day.format(a)}–${strip(full.format(b))}`;
}

/** Плашка даты в карточке: число крупно, месяц коротко. */
export function dateTile(start: string | null): { day: string; month: string } | null {
  if (!start) return null;
  const d = parse(start);
  return { day: day.format(d), month: new Intl.DateTimeFormat('ru-RU', { month: 'short', timeZone: 'UTC' }).format(d).replace('.', '') };
}
