/* Когда это было — коротко ✳ (12.12.2026): «только что», «12 мин назад», «5 ч назад», дальше — датой. По местным часам. */

/** Месяц — три буквы ✳ 16.12.2026 (просьба владельца продукта): «12 дек», «3 мар 2025». */
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const short = (d: Date, year: boolean) => `${d.getDate()} ${MONTHS[d.getMonth()]}` + (year ? ` ${d.getFullYear()}` : '');
const timeFmt = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

const dateOf = (d: Date, now: Date) => short(d, d.getFullYear() !== now.getFullYear());

export function ago(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const min = Math.floor((now.getTime() - d.getTime()) / 60_000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин назад`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} ч назад`;
  return dateOf(d, now);
}

/** Подпись дня для группы: «Сегодня», «Вчера», «6 марта». */
export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(d) === dayKey(now)) return 'Сегодня';
  if (dayKey(d) === dayKey(yesterday)) return 'Вчера';
  return dateOf(d, now);
}

/** У комментария: за последние сутки — «5 ч назад», старше — время дня (день — в подписи группы). */
export const agoOrTime = (iso: string, now = new Date()) => (now.getTime() - new Date(iso).getTime() < 86_400_000 ? ago(iso, now) : timeFmt.format(new Date(iso)));

/** Соседние строки с одним днём — группами, порядок сохраняется. */
export function byDay<T>(rows: T[], at: (row: T) => string): [string, T[]][] {
  const out: [string, T[]][] = [];
  for (const r of rows) {
    const label = dayLabel(at(r));
    const last = out[out.length - 1];
    if (last?.[0] === label) last[1].push(r);
    else out.push([label, [r]]);
  }
  return out;
}
