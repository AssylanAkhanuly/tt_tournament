'use client';

/* «Лиги» сезона ✳ (30.12.2026, решение владельца продукта: плотно, как списки прежней системы; до того день простояли карточками) —
   строка на лигу и одна ось дат на все: туры стоят на своих днях, сегодняшний день — красной плашкой в шапке. Точка
   открывает тур, строка — лигу. Проблема тура (состояние решает сервер `tour_state`) — красным. Отбор по розыгрышу — в шапке
   страницы (`SeasonPage`). HeroUI + Tailwind. */

import Image from 'next/image';
import { useState } from 'react';

import { GENDER_LABEL, type DivisionListItem, type SeasonTour } from '@/entities/league';
import { leaguePhoto } from '@/features/league-application';

import { stateText } from './TourCards';

const nameOf = (t: SeasonTour) => ['Тур ' + t.number, t.city].filter(Boolean).join(' · ');

const DAY = 86_400_000;
const noon = (iso: string) => new Date(iso + 'T12:00:00');
const short = (d: Date) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });

/** Ось сезона: от первого тура до последнего. Сегодня попадает на неё, если до туров или после них не больше полутора месяцев. */
const NEAR = 45 * DAY;
type Axis = { at: (d: Date) => number; months: Date[]; today: Date | null };
function axisOf(leagues: DivisionListItem[], today: Date | null): Axis | null {
  const dates = leagues.flatMap((l) => (l.tours ?? []).flatMap((t) => (t.startsOn ? [+noon(t.startsOn)] : [])));
  if (!dates.length) return null;
  let [from, to] = [Math.min(...dates), Math.max(...dates)];
  const shown = today && +today > from - NEAR && +today < to + NEAR ? today : null;
  if (shown) [from, to] = [Math.min(from, +shown), Math.max(to, +shown)];
  // Один день — ось хотя бы в месяц.
  if (to - from < 30 * DAY) to = from + 30 * DAY;
  const months: Date[] = [];
  const m = new Date(from);
  for (let d = new Date(m.getFullYear(), m.getMonth() + 1, 1); +d < to; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(d);
  return { at: (d) => ((+d - from) / (to - from)) * 100, months, today: shown };
}

// Поля оси — половина подписи: крайние туры не обрезаются.
const AXIS = 'relative mx-12';
const ROW = 'grid grid-cols-[5rem_minmax(7rem,10rem)_4.5rem_5rem_minmax(0,1fr)] items-center gap-x-4 px-4 max-lg:grid-cols-[3.5rem_minmax(0,1fr)_auto_auto] max-lg:gap-x-3';

function Tours({ tours, axis, onOpen }: { tours: SeasonTour[]; axis: Axis; onOpen: (id: string) => void }) {
  const dated = tours.filter((t) => t.startsOn).sort((a, b) => a.startsOn!.localeCompare(b.startsOn!));
  const undated = tours.filter((t) => !t.startsOn);
  const places = dated.map((t) => axis.at(noon(t.startsOn!)));
  return (
    <div className="pointer-events-none relative max-lg:col-span-full">
      <div className={AXIS + ' h-16'}>
        {dated.length > 1 && <span aria-hidden className="absolute top-4 h-0.5 bg-neutral-300" style={{ left: places[0] + '%', right: 100 - places[places.length - 1] + '%' }} />}
        {dated.map((t, i) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onOpen(t.id)}
            title={[nameOf(t), short(noon(t.startsOn!)), stateText(t)].join(' · ')}
            className="group pointer-events-auto absolute top-2 flex w-24 -translate-x-1/2 cursor-pointer flex-col items-center text-center outline-none"
            style={{ left: places[i] + '%' }}
            data-testid="league-tour-stop"
            data-state={t.state}
          >
            <span className={'size-4 rounded-full border-[3px] group-hover:ring-4 group-focus-visible:ring-4 ' + (t.state === 'issue' ? 'border-red-500 bg-white ring-red-500/20' : 'border-(--color-brand-600) ring-(--color-brand-600)/20 ' + (t.state === 'done' ? 'bg-(--color-brand-600)' : 'bg-white'))} />
            {/* Подпись соседнего тура ближе своей ширины — остаётся точка, дата в подсказке. */}
            {(i === 0 || places[i] - places[i - 1] > 11) && (
              <span className="mt-1 max-w-full rounded bg-white/85 px-1 text-[12px] leading-tight">
                <span className="block font-semibold whitespace-nowrap tabular-nums group-hover:underline">{short(noon(t.startsOn!))}</span>
                <span className={'block truncate ' + (t.state === 'issue' ? 'text-red-600' : 'text-neutral-600')}>{t.state === 'issue' ? t.problem : t.city || 'Тур ' + t.number}</span>
              </span>
            )}
          </button>
        ))}
        {!tours.length && <span className="absolute top-1/2 left-1/2 -translate-1/2 bg-white px-2 text-[13px] text-neutral-500">Туров нет</span>}
      </div>
      {undated.length > 0 && (
        <div className="flex gap-3 pb-1">
          {undated.map((t) => (
            <button key={t.id} type="button" onClick={() => onOpen(t.id)} className="pointer-events-auto cursor-pointer text-[13px] font-medium hover:underline" data-testid="league-tour-stop" data-state={t.state}>
              {nameOf(t)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function LeagueSummary({ leagues, closed, onOpenLeague, onOpenTour }: { leagues: DivisionListItem[]; /** Сезон завершён — сегодняшний день не отмечаем. */ closed: boolean; onOpenLeague: (divisionId: string) => void; onOpenTour: (tourId: string) => void }) {
  const [now] = useState(() => new Date());
  // Мужчины, потом женщины; внутри — по уровню.
  const rows = [...leagues].sort((a, b) => (a.gender === b.gender ? a.level - b.level : a.gender === 'm' ? -1 : 1));
  const axis = axisOf(leagues, closed ? null : now) ?? { at: () => 0, months: [], today: null };
  const head = 'text-[12px] text-neutral-500';
  return (
    <section className="glass overflow-hidden rounded-3xl max-md:rounded-2xl" data-testid="season-leagues">
      {rows.length === 0 ? (
        <p className="m-0 py-10 text-center text-[13px] text-neutral-500" data-testid="table-empty">Лиг нет</p>
      ) : (
        <>
          <header className={ROW + ' h-10 border-b border-neutral-200 max-lg:h-8'}>
            <span className={head + ' col-span-2 max-lg:hidden'}>Лига</span>
            <span className={head + ' text-right max-lg:hidden'}>Команды</span>
            <span className={head + ' text-right max-lg:hidden'}>Встречи</span>
            <div className="max-lg:col-span-full">
              <div className={AXIS + ' h-5'}>
                {/* Месяц под плашкой сегодняшнего дня не пишем. */}
                {axis.months.filter((m) => !axis.today || Math.abs(axis.at(m) - axis.at(axis.today)) > 9).map((m) => (
                  <span key={+m} className={head + ' absolute -translate-x-1/2'} style={{ left: axis.at(m) + '%' }}>
                    {m.toLocaleDateString('ru-RU', { month: 'short' })}
                  </span>
                ))}
                {axis.today && (
                  <span title="Сегодня" className="absolute z-10 -translate-x-1/2 rounded-full bg-red-500 px-1.5 text-[11px] leading-[1.125rem] font-semibold whitespace-nowrap text-white tabular-nums" style={{ left: axis.at(axis.today) + '%' }} data-testid="season-today">
                    {short(axis.today)}
                  </span>
                )}
              </div>
            </div>
          </header>
          <ul className="m-0 list-none divide-y divide-neutral-200 p-0">
            {rows.map((l) => (
              <li key={l.id} className={ROW + ' relative overflow-hidden py-2'} data-testid="league-row" data-name={l.name}>
                <button type="button" onClick={() => onOpenLeague(l.id)} aria-label={`${l.name}, ${GENDER_LABEL[l.gender].toLowerCase()}`} className="absolute inset-0 cursor-pointer outline-none hover:bg-neutral-50 focus-visible:bg-neutral-100" data-testid="league-open" />
                <span className="pointer-events-none relative h-14 w-full overflow-hidden rounded-xl max-lg:h-10">
                  <Image src={leaguePhoto(l.gender, rows.filter((r) => r.gender === l.gender).indexOf(l))} alt="" fill sizes="5rem" className="object-cover object-[50%_30%]" />
                </span>
                <span className="pointer-events-none relative min-w-0">
                  <span className="block truncate text-[15px] font-semibold">{l.name}</span>
                  <span className="block text-[13px] text-neutral-600">{GENDER_LABEL[l.gender]}</span>
                </span>
                {[
                  { id: 'league-teams', label: 'команд', value: String(l.teamsCount) },
                  { id: 'league-matches', label: 'встреч', value: l.finished && l.finished < l.matches ? `${l.finished} / ${l.matches}` : String(l.matches) },
                ].map((f) => (
                  <span key={f.id} className={'pointer-events-none relative text-right text-[15px] whitespace-nowrap tabular-nums ' + (f.value === '0' ? 'text-neutral-500' : 'font-semibold')} data-testid={f.id}>
                    {f.value}
                    <span className="block text-[11px] font-normal text-neutral-500 lg:sr-only"> {f.label}</span>
                  </span>
                ))}
                <Tours tours={l.tours ?? []} axis={axis} onOpen={onOpenTour} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
