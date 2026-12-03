import { ArrowUpRight, CalendarPlus, MapPin } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { SITE_CATEGORY_LABEL, type CalendarItem } from '@/server/site/calendarModel';

import { dateRange } from './format';
import { NUM } from './SiteFrame';

/* Общие части страниц «Соревнования», «Календарь», «Результаты» ✳ (03.12.2026, SITE.md «Соревнования,
   календарь, результаты, сборные»): ссылка с отбором, ряд чипов отбора, строка календаря, ссылка на .ics.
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

/** Ряд чипов одного отбора: «Все» и значения; выбранный — залит. */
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
        className={
          'shrink-0 border px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors ' +
          (on ? 'border-brand-600 bg-brand-600 text-white' : 'border-neutral-200 bg-white text-neutral-700 hover:border-brand-400 hover:text-brand-600')
        }
        data-testid={testId}
        data-value={value ?? ''}
      >
        {text}
      </Link>
    );
  };
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="hidden w-24 shrink-0 text-xs font-semibold tracking-widest text-neutral-500 uppercase md:block">{label}</span>
      <div className="-mx-4 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pb-0" aria-label={label} role="group">
        {chip(undefined, 'Все')}
        {options.map(([v, t]) => chip(v, t))}
      </div>
    </div>
  );
}

export function CategoryTag({ item, inverse }: { item: Pick<CalendarItem, 'category'>; inverse?: boolean }) {
  return (
    <span
      className={'px-1.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase ' + (inverse ? 'bg-white/10 text-brand-200' : 'bg-brand-50 text-brand-700')}
      data-testid="calendar-category"
      data-category={item.category}
    >
      {SITE_CATEGORY_LABEL[item.category]}
    </span>
  );
}

const STATUS_MARK: Record<string, { label: string; tone: string }> = {
  live: { label: 'Идёт', tone: 'bg-green-600 text-white' },
  finished: { label: 'Завершён', tone: 'bg-neutral-100 text-neutral-600' },
};

export function StatusMark({ item }: { item: Pick<CalendarItem, 'status' | 'cancelled'> }) {
  if (item.cancelled) return <span className="bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white" data-testid="calendar-cancelled">Отменён</span>;
  const s = STATUS_MARK[item.status];
  return s ? <span className={'px-1.5 py-0.5 text-[11px] font-semibold ' + s.tone} data-testid="calendar-status" data-status={item.status}>{s.label}</span> : null;
}

/** Ссылка строки: своя страница у турнира платформы, внешняя — у события со ссылкой, иначе без ссылки. */
export function ItemLink({ item, className, children, testId }: { item: CalendarItem; className: string; children: ReactNode; testId?: string }) {
  const data = { 'data-testid': testId, 'data-key': item.key, 'data-source': item.source };
  if (item.href) return <Link href={item.href} className={className} {...data}>{children}</Link>;
  if (item.url) return <a href={item.url} target="_blank" rel="noreferrer" className={className} {...data}>{children}</a>;
  return <div className={className} {...data}>{children}</div>;
}

/** Место строкой: место события и регион, без повтора («Астана · Астана»). */
export const whereOf = (i: Pick<CalendarItem, 'place' | 'region'>) =>
  [i.place, i.region].filter((v, k, a) => v && a.indexOf(v) === k && !(k === 1 && a[0].startsWith(v + ','))).join(' · ');

/** Строка списка: дата плашкой, название, место; справа — категория и состояние. */
export function CalendarRow({ item, testId = 'calendar-row' }: { item: CalendarItem; testId?: string }) {
  const where = whereOf(item);
  const day = item.startsOn ? Number(item.startsOn.slice(8, 10)) : null;
  return (
    <li className="border-b border-neutral-200 last:border-0">
      <ItemLink item={item} testId={testId} className="group flex gap-4 px-1 py-4 hover:bg-brand-50/60 md:items-center md:gap-6 md:px-4">
        <span className={'flex w-14 shrink-0 flex-col items-center justify-center py-2 text-white ' + (item.cancelled ? 'bg-neutral-400' : item.source === 'event' ? 'bg-brand-500' : 'bg-brand-600')}>
          <span className={`${NUM} text-3xl`}>{day ?? '—'}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <CategoryTag item={item} />
            <StatusMark item={item} />
          </span>
          <span className={'font-semibold leading-snug text-neutral-900 group-hover:text-brand-600 ' + (item.cancelled ? 'line-through decoration-neutral-400' : '')} data-testid="calendar-title">
            {item.title}
          </span>
          <span className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-neutral-500">
            <span data-testid="calendar-dates">{dateRange(item.startsOn, item.endsOn)}</span>
            {where && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5 shrink-0" aria-hidden />
                {where}
              </span>
            )}
          </span>
        </span>
        {item.source === 'event' && item.url && <ArrowUpRight className="hidden size-4 shrink-0 text-neutral-400 md:block" aria-label="Внешняя ссылка" />}
      </ItemLink>
    </li>
  );
}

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

/** «Добавить в календарь» — файл .ics с тем же отбором. */
export function IcsLink({ href, testId, inverse, children = 'В календарь .ics' }: { href: string; testId: string; inverse?: boolean; children?: ReactNode }) {
  return (
    <a
      href={href}
      download
      className={
        'inline-flex shrink-0 items-center gap-1.5 border px-3 py-1.5 text-[13px] font-semibold ' +
        (inverse ? 'border-white/30 text-white hover:border-brand-300 hover:text-brand-200' : 'border-brand-600 text-brand-600 hover:bg-brand-600 hover:text-white')
      }
      data-testid={testId}
    >
      <CalendarPlus className="size-4" aria-hidden /> {children}
    </a>
  );
}
