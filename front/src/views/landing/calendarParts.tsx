import Link from 'next/link';
import type { ReactNode } from 'react';

import { AGE_BAND_LABEL, SITE_CATEGORY_LABEL, type CalendarItem } from '@/server/site/calendarModel';
import { DIVISION_LABEL } from '@/shared/lib/divisions';
import { hallPhoto } from '@/shared/lib/hallPhoto';

/* Общие части страниц «Соревнования», «Календарь», «Результаты» ✳ (03.12.2026, SITE.md «Соревнования,
   календарь, результаты, сборные»): ссылка с отбором, ссылка строки, место, группировка по месяцам.
   Отбор живёт в адресе (`?category=…&status=…`), страница рисуется на сервере. */

export type Params = Record<string, string | undefined>;

/** Адрес страницы с отбором: `changes` поверх текущих параметров; пустое значение убирает параметр. */
export function hrefWith(base: string, params: Params, changes: Params = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...changes })) if (v) p.set(k, v);
  const s = p.toString();
  return base + (s ? '?' + s : '');
}

/** Ссылка строки — страница соревнования; у события старого сайта страницы нет — просто строка. */
export function ItemLink({ item, className, children, testId }: { item: CalendarItem; className: string; children: ReactNode; testId?: string }) {
  if (!item.href) return <div className={className.replace(/\S*hover:\S+/g, '')} data-testid={testId} data-key={item.key}>{children}</div>;
  return <Link href={item.href} className={className} data-testid={testId} data-key={item.key}>{children}</Link>;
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

/** Подпись карточки: место, категория, команда (кроме основной — её не пишем) и возраст. */
export const noteOf = (i: Pick<CalendarItem, 'place' | 'region' | 'category' | 'division' | 'ageBand' | 'href'>) =>
  [whereOf(i), (i.href || i.category !== 'other') && SITE_CATEGORY_LABEL[i.category], i.division !== 'main' && DIVISION_LABEL[i.division], i.ageBand && AGE_BAND_LABEL[i.ageBand]].filter(Boolean).join(' · ');
