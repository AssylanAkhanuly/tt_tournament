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
export function FilterChips({ label, name, options, base, params, testId, dark = false }: {
  label: string;
  name: string;
  options: [string, string][];
  base: string;
  params: Params;
  testId: string;
  /** Тёмная страница ✳ 16.12.2026: выбранный — жёлтым, остальные — полупрозрачными. */
  dark?: boolean;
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
        className={`rounded-full px-3 py-1.5 text-[13px] font-medium ring-1 ring-inset transition-colors ${
          dark
            ? on ? 'bg-yellow-400 text-sky-950 ring-yellow-400' : 'bg-white/10 text-white/85 ring-white/10 hover:bg-white/20'
            : on ? 'bg-neutral-900 text-white ring-neutral-900' : 'bg-white text-neutral-700 ring-neutral-200 hover:bg-neutral-50'
        }`}
        data-testid={testId}
        data-value={value ?? ''}
      >
        {text}
      </Link>
    );
  };
  return (
    <div className="flex min-w-0 flex-col gap-2.5" aria-label={label} role="group">
      <span className={`text-sm font-semibold ${dark ? 'text-white' : 'text-neutral-900'}`}>{label}</span>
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

/** Снимок зала по id — тот же выбор и порядок, что `tournamentPhoto` (`entities/tournament`) у страницы соревнования:
    сущность клиентская, серверной странице её не импортировать. */
const PHOTOS = ['hall', 'arena', 'club', 'court'];
export function hallPhoto(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `/tournament/${PHOTOS[h % PHOTOS.length]}.webp`;
}

/** Снимок карточки во всю рамку (`/competitions`, `/calendar`): зал. Приближается при наведении на карточку (`group`). */
export function ItemPhoto({ item }: { item: Pick<CalendarItem, 'id'> }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- снимок зала из public/tournament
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
