'use client';

/* Сыгранные турниры спортсмена ✳ (13.12.2026, просьба владельца продукта; образец — экран «Matches» с Pinterest:
   полоса карточек сверху, переключатель периода «‹ Today ›», ниже строки матчей со счётом справа). У нас:

   - сверху — последние турниры карточками в горизонтальной полосе, последний — цветом акцента;
   - переключатель сезона «‹ 2026 ›» — календарный год, как в «Аналитике»;
   - строки турниров сезона: дата плашкой, название, победы и поражения, справа — счёт «В : П» и изменение рейтинга.

   Строка и карточка открывают турнир. Данные — те же, что у «Аналитики» (`useAnalytics`, вся история одним запросом),
   экран их только раскладывает: сезон турнира — год его даты. Места в турнире в данных нет — не показываем. */

import { Spinner } from '@heroui/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { num2, signed2, useAnalytics, type AnalyticsTournament } from '@/entities/rating';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const day = (iso: string) => Number(iso.slice(8, 10));
const month = (iso: string) => MONTHS[Number(iso.slice(5, 7)) - 1] ?? '';
const tone = (v: number) => (v > 0 ? 'text-green-700' : v < 0 ? 'text-red-600' : 'text-neutral-500');
const winsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'победа' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'победы' : 'побед');
const lossesWord = (n: number) =>
  n % 10 === 1 && n % 100 !== 11 ? 'поражение' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'поражения' : 'поражений';

/** Карточка последнего турнира в полосе сверху. */
function RecentCard({ t, accent, href }: { t: AnalyticsTournament; accent: boolean; href: string }) {
  return (
    <Link
      href={href}
      className={
        'flex w-44 shrink-0 snap-start flex-col gap-3 rounded-2xl p-4 ' +
        (accent ? 'bg-brand-600 text-white' : 'bg-shell-side text-shell-ink ring-1 ring-shell-line')
      }
      data-testid="played-recent"
      data-tournament={t.id}
    >
      <span className={'text-[12px] tabular-nums ' + (accent ? 'text-white/75' : 'text-shell-muted')}>
        {day(t.date)} {month(t.date)} {t.date.slice(0, 4)}
      </span>
      <span className="line-clamp-2 min-h-10 text-[14px] leading-tight font-semibold">{t.name}</span>
      <span className="flex items-end justify-between gap-2">
        <span className="text-[26px] leading-none font-bold tabular-nums">
          {t.wins}:{t.losses}
        </span>
        <span className={'text-[13px] font-semibold tabular-nums ' + (accent ? 'text-white' : tone(t.delta))}>{signed2(t.delta)}</span>
      </span>
    </Link>
  );
}

export function PlayedTournaments({ userId, tournamentHref }: { userId: string; tournamentHref: (id: string) => string }) {
  const loaded = useAnalytics(userId, null);
  const a = loaded.data;
  const [picked, setPicked] = useState<number | null>(null);

  if (!a)
    return loaded.error ? <p className="m-0 p-6 text-[13px] text-neutral-500">{loaded.error}</p> : <Spinner className="m-auto" />;

  const all = [...a.tournaments].sort((x, y) => y.date.localeCompare(x.date));
  if (all.length === 0)
    return (
      <p className="m-0 py-16 text-center text-[14px] text-neutral-500" data-testid="played-empty">
        Турниров нет
      </p>
    );

  // Сезоны — новые первыми; по умолчанию — последний сыгранный.
  const seasons = a.seasons.length ? a.seasons : [...new Set(all.map((t) => Number(t.date.slice(0, 4))))];
  const season = picked !== null && seasons.includes(picked) ? picked : seasons[0];
  const at = seasons.indexOf(season);
  const rows = all.filter((t) => t.date.startsWith(String(season)));

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-shell-page pb-28 md:pb-6" data-testid="played">
      <div className="flex snap-x gap-3 overflow-x-auto px-4 pt-4 pb-2 [scrollbar-width:none]" data-testid="played-strip">
        {all.slice(0, 6).map((t, i) => (
          <RecentCard key={t.id} t={t} accent={i === 0} href={tournamentHref(t.id)} />
        ))}
      </div>

      <div className="flex items-center justify-between px-2 pt-4 pb-2" data-testid="played-season">
        <button
          type="button"
          aria-label="Предыдущий сезон"
          className="grid size-10 place-items-center rounded-full text-shell-muted enabled:hover:bg-shell-side disabled:opacity-30"
          disabled={at >= seasons.length - 1}
          onClick={() => setPicked(seasons[at + 1])}
          data-testid="played-season-prev"
        >
          <ChevronLeft size={20} />
        </button>
        <span className="text-[17px] font-semibold tabular-nums" data-testid="played-season-value">
          {season}
        </span>
        <button
          type="button"
          aria-label="Следующий сезон"
          className="grid size-10 place-items-center rounded-full text-shell-muted enabled:hover:bg-shell-side disabled:opacity-30"
          disabled={at <= 0}
          onClick={() => setPicked(seasons[at - 1])}
          data-testid="played-season-next"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      <ul className="m-0 list-none divide-y divide-shell-line border-y border-shell-line p-0">
        {rows.map((t) => (
          <li key={t.id}>
            <Link href={tournamentHref(t.id)} className="flex items-center gap-3 px-4 py-3" data-testid="played-row" data-tournament={t.id}>
              <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-shell-side ring-1 ring-shell-line">
                <span className="text-[17px] leading-none font-bold tabular-nums">{day(t.date)}</span>
                <span className="text-[11px] text-shell-muted">{month(t.date)}</span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-semibold">{t.name}</span>
                <span className="text-[12.5px] text-shell-muted">
                  {t.wins} {winsWord(t.wins)} · {t.losses} {lossesWord(t.losses)} · {num2(t.after)}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                <span className="text-[17px] font-bold tabular-nums">
                  {t.wins} - {t.losses}
                </span>
                <span className={'text-[12.5px] font-semibold tabular-nums ' + tone(t.delta)}>{signed2(t.delta)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
