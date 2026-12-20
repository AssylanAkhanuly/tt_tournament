import Link from 'next/link';
import type { ReactNode } from 'react';

import type { CalendarItem } from '@/server/site/calendarModel';

/* Общие части страниц «Соревнования», «Календарь», «Результаты» ✳ (03.12.2026, SITE.md «Соревнования,
   календарь, результаты, сборные»): ссылка с отбором, чипы отбора, ссылка строки, место, группировка по месяцам.
   Отбор живёт в адресе (`?category=…&status=…`), поэтому чипы — обычные ссылки: страница рисуется на сервере
   и работает без скриптов. */

export type Params = Record<string, string | undefined>;

/** Адрес страницы с отбором: `changes` поверх текущих параметров; пустое значение убирает параметр. */
export function hrefWith(base: string, params: Params, changes: Params = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...changes })) if (v) p.set(k, v);
  const s = p.toString();
  return base + (s ? '?' + s : '');
}

/** Чипы одного отбора с подписью: «Все» и значения; выбранный — залит. Стоят в окошке «Фильтр» календаря. */
export function FilterChips({ label, name, options, base, params, testId }: {
  label: string;
  name: string;
  options: [string, string][];
  base: string;
  params: Params;
  testId: string;
}) {
  const current = params[name];
  const chip = (value: string | undefined, text: string) => {
    const on = (current ?? '') === (value ?? '');
    return (
      <Link
        key={value ?? 'all'}
        href={hrefWith(base, params, { [name]: value, page: undefined })}
        scroll={false}
        aria-current={on ? 'true' : undefined}
        className={`rounded-full px-4 py-2 text-[14px] font-medium outline-offset-2 outline-sky-950 transition-colors focus-visible:outline-2 ${on ? 'bg-qtt-teal text-white' : 'bg-neutral-100 text-sky-950 hover:bg-neutral-200'}`}
        data-testid={testId}
        data-value={value ?? ''}
      >
        {text}
      </Link>
    );
  };
  return (
    <div className="flex min-w-0 flex-col gap-2.5" aria-label={label} role="group">
      <span className="text-[15px] font-medium">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {chip(undefined, 'Все')}
        {options.map(([v, t]) => chip(v, t))}
      </div>
    </div>
  );
}

/** Ссылка строки — страница соревнования. */
export function ItemLink({ item, className, children, testId }: { item: CalendarItem; className: string; children: ReactNode; testId?: string }) {
  return <Link href={item.href} className={className} data-testid={testId} data-key={item.key}>{children}</Link>;
}

/** Снимок соревнования, у которого нет своего, — по id, всегда один и тот же. ✳ 20.12.2026 — настоящие снимки с соревнований
 *  федерации и WTT Contender Almaty 2026 вместо нарисованных залов. */
const PHOTOS = ['/landing/copy/arena.webp', '/landing/more/gallery.webp', '/landing/copy/rally.webp', '/landing/more/competitions.webp', '/landing/page/hall.webp', '/landing/more/rating.webp', '/landing/page/rally.webp', '/landing/copy/umpire.webp'];
export function hallPhoto(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PHOTOS[h % PHOTOS.length];
}

/** Снимок карточки во всю рамку (`/competitions`, `/calendar`): зал. Приближается при наведении на карточку (`group`). */
export function ItemPhoto({ item }: { item: Pick<CalendarItem, 'id'> }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- снимок из public
    <img src={hallPhoto(item.id)} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
  );
}

/** Место строкой: место и регион, без повтора («Астана · Астана»). */
export const whereOf = (i: Pick<CalendarItem, 'place' | 'region'>) =>
  [i.place, i.region].filter((v, k, a) => v && a.indexOf(v) === k && !(k === 1 && a[0].startsWith(v + ','))).join(' · ');

const monthTitle = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** «Декабрь 2026» по `ГГГГ-ММ`. */
export function monthLabel(ym: string): string {
  const s = monthTitle.format(new Date(`${ym}-01T00:00:00Z`)).replace(/\s?г\.$/, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Строки, сгруппированные по месяцу начала («без даты» — в конце). */
export function byMonth(items: CalendarItem[]): [string, CalendarItem[]][] {
  const out = new Map<string, CalendarItem[]>();
  for (const i of items) {
    const k = i.startsOn ? i.startsOn.slice(0, 7) : '';
    out.set(k, [...(out.get(k) ?? []), i]);
  }
  return [...out.entries()];
}
