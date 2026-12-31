'use client';

/* Вкладка «Расписание» страницы соревнования ✳ (10.12.2026; SITE.md «Страница соревнования»). Два образца владельца
   продукта на одной разметке — классы переключаются шириной, тестовые метки не двоятся.

   ✳ 20.12.2026 — новый вид сайта: дни и матчи — белыми карточками, выбранный день тёмно-синий, «Идёт» — меткой палитры.

   ✳ 11.12.2026 (образец страницы — «Sport Tournament Management App», Dribbble; просьба владельца продукта) — светлое
   на всех ширинах: дни — плашками со скруглением (день недели над датой, выбранный залит тёмно-синим QTT). Десктоп
   (от X): блоки «Идут», «Предстоящие», «Сыгранные» — матчи на серой подложке с чертами не до краёв; справа у идущего —
   стол над «Идёт», у предстоящего — группа над столом, за чертой счёт партий столбиком или время. Телефон: каждый
   матч — светлая карточка, над игроками группа и стол мелко, справа счёт столбиком и с краю «Идёт», «Итог» или
   время; у первого блока справа «Таблица ›», если у турнира есть группы.

   Под идущим матчем — «Смотреть», если у турнира идёт трансляция. День — по Алматы, матчи без времени — вкладкой
   «Без времени» последней; в полосе все дни турнира, день без матчей — «Матчей нет». Сразу открыт день с идущими
   матчами, иначе сегодняшний, если в нём есть матчи, иначе первый с несыгранными, иначе последний с матчами. */

import { ChevronRight, Play } from 'lucide-react';
import { useMemo, useState } from 'react';

import type { CompetitionMatch } from '@/server/site/competition';
import { SideAvatar } from '@/shared/ui/SideAvatar';
import { T } from '@/shared/i18n/Site';

import { clock, dayOf, dayTab } from './format';
import { SUBHEADING } from './SiteFrame';

/** Игроки пар и команд по id первого ✳ 30.12.2026. */
export type Sides = Map<string, { sex: string; members: { id: string; name: string; avatar: string | null; sex: string }[] }>;

const NO_TIME = 'none';

const byTime = (a: CompetitionMatch, b: CompetitionMatch) => (a.at ?? '').localeCompare(b.at ?? '') || (a.table ?? 0) - (b.table ?? 0);

function firstDay(days: string[], byDay: Map<string, CompetitionMatch[]>): string {
  const of = (d: string) => byDay.get(d) ?? [];
  const today = dayOf(new Date().toISOString());
  return (
    days.find((d) => of(d).some((m) => m.live)) ??
    (of(today).length ? today : undefined) ??
    days.find((d) => of(d).some((m) => !m.finished)) ??
    [...days].reverse().find((d) => of(d).length) ??
    days[0]
  );
}

/** Дни турнира от `from` до `to` (`ГГГГ-ММ-ДД`), не больше трёх недель: полоса показывает их все, как неделю у образца. */
function rangeDays(from: string | null, to: string | null): string[] {
  if (!from) return [];
  const out: string[] = [];
  const end = new Date(`${to ?? from}T00:00:00Z`);
  for (let d = new Date(`${from}T00:00:00Z`); d <= end && out.length < 21; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}

function Player({ name, id, won, sides }: { name: string | null; id: string | null; won: boolean; sides: Sides }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <SideAvatar person={{ ...sides.get(id ?? ''), id: id ?? '', name: name ?? '—' }} />
      <span className={'min-w-0 truncate text-[0.9375rem] ' + (won ? 'font-semibold' : '')}>{name ?? '—'}</span>
    </span>
  );
}

function Scores({ m }: { m: CompetitionMatch }) {
  const one = (v: number | null, won: boolean) => (
    <span
      className={
        'text-[0.9375rem] leading-8 tabular-nums ' +
        (won ? 'font-semibold' : m.finished ? 'text-neutral-600' : 'font-semibold md:font-normal')
      }
    >
      {v ?? 0}
    </span>
  );
  return (
    <span className="flex w-8 flex-col items-center gap-3" data-testid="competition-score">
      {one(m.score1, m.winner === 1)}
      {one(m.score2, m.winner === 2)}
    </span>
  );
}

function MatchItem({ m, sides, onWatch }: { m: CompetitionMatch; sides: Sides; onWatch?: () => void }) {
  const table = m.table ? `стол ${m.table}` : null;
  const meta = [m.label, table].filter(Boolean).join(' · ');
  return (
    <li
      className="flex flex-col gap-2 rounded-[1.125rem] bg-white px-4 py-3.5 text-sky-950 md:rounded-none md:px-6 md:py-4"
      data-testid="competition-match"
      data-finished={String(m.finished)}
      data-live={String(m.live)}
    >
      {meta && <span className="truncate text-[0.8125rem] text-neutral-700 md:hidden"><T>{meta}</T></span>}
      <span className="flex items-center gap-3">
        <span className="flex min-w-0 flex-1 flex-col gap-3">
          <Player name={m.player1} id={m.player1Id} won={m.winner === 1} sides={sides} />
          <Player name={m.player2} id={m.player2Id} won={m.winner === 2} sides={sides} />
        </span>
        {/* Десктоп: подпись слева от черты. */}
        <span className="hidden min-w-0 shrink-0 flex-col items-end gap-1 text-right text-sm md:flex">
          {m.live ? (
            <>
              <span><T>{table ?? m.label}</T></span>
              <span className="rounded-full bg-(--pv-second) px-2.5 py-1 text-[0.75rem] leading-none font-semibold text-(--pv-on-second)"><T>Идёт</T></span>
            </>
          ) : (
            <>
              <span className="max-w-48 truncate text-neutral-700"><T>{m.label}</T></span>
              {table && <span className="text-neutral-700"><T>{table}</T></span>}
              {m.walkover && <span className="text-neutral-700"><T>неявка</T></span>}
            </>
          )}
        </span>
        <span className="flex items-center justify-center md:min-w-16 md:self-stretch md:border-l md:border-sky-950/12 md:pl-3">
          {m.finished || m.live ? <Scores m={m} /> : <span className="hidden text-[0.9375rem] font-semibold tabular-nums md:inline">{m.at ? clock(m.at) : '—'}</span>}
        </span>
        {/* Телефон: состояние с краю, как FT / Q4 / время у образца. */}
        <span className="flex w-12 shrink-0 justify-end text-right text-xs md:hidden">
          {m.live ? (
            <span className="rounded-full bg-(--pv-second) px-2.5 py-1 text-[0.75rem] leading-none font-semibold text-(--pv-on-second)"><T>Идёт</T></span>
          ) : m.finished ? (
            <span className="text-neutral-700"><T>{m.walkover ? 'неявка' : 'Итог'}</T></span>
          ) : (
            <span className="text-sm font-semibold tabular-nums">{m.at ? clock(m.at) : '—'}</span>
          )}
        </span>
      </span>
      {m.live && onWatch && (
        <span className="flex justify-end">
          <button
            type="button"
            onClick={onWatch}
            className="inline-flex items-center gap-1.5 cursor-pointer rounded-full border-0 bg-(--pv-accent) text-(--pv-on) px-3.5 py-2 text-sm leading-none font-medium hover:bg-[color-mix(in_srgb,var(--pv-accent)_84%,black)]"
            data-testid="competition-match-watch"
          >
            <span className="flex size-4 items-center justify-center rounded-full bg-white text-sky-950">
              <Play className="size-2.5 fill-current" aria-hidden />
            </span>
            <T>Смотреть</T>
          </button>
        </span>
      )}
    </li>
  );
}

function Block({ title, testId, matches, sides, onWatch, onTable }: { title: string; testId: string; matches: CompetitionMatch[]; sides: Sides; onWatch?: () => void; onTable?: () => void }) {
  return (
    <div className="flex flex-col gap-3" data-testid={testId}>
      <div className="flex items-center justify-between gap-3 px-1">
        <h3 className={`${SUBHEADING} m-0`}><T>{title}</T></h3>
        {onTable && (
          <button type="button" onClick={onTable} className="inline-flex items-center gap-0.5 cursor-pointer border-0 bg-transparent p-0 text-[0.9375rem] font-medium text-sky-950 md:hidden">
            <T>Таблица</T>
            <ChevronRight className="size-4" aria-hidden />
          </button>
        )}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 md:block md:overflow-hidden md:rounded-[1.5rem] md:bg-white md:[&>li+li]:relative md:[&>li+li]:before:absolute md:[&>li+li]:before:inset-x-6 md:[&>li+li]:before:top-0 md:[&>li+li]:before:h-px md:[&>li+li]:before:bg-sky-950/12">
        {matches.map((m) => (
          <MatchItem key={m.key} m={m} sides={sides} onWatch={onWatch} />
        ))}
      </ul>
    </div>
  );
}

/** `from`/`to` — даты турнира: полоса дней — все его дни, а не только те, где уже есть матчи. `onWatch` — у турнира
 *  идёт трансляция: «Смотреть» у идущих матчей открывает её. `onTable` — у турнира есть группы: на телефоне у первого
 *  блока «Таблица ›» открывает их. */
export function CompetitionSchedule({
  matches,
  sides,
  from,
  to,
  onWatch,
  onTable,
}: {
  matches: CompetitionMatch[];
  sides: Sides;
  from: string | null;
  to: string | null;
  onWatch?: () => void;
  onTable?: () => void;
}) {
  const { days, byDay } = useMemo(() => {
    const map = new Map<string, CompetitionMatch[]>(rangeDays(from, to).map((d) => [d, []]));
    for (const m of [...matches].sort(byTime)) {
      const k = m.at ? dayOf(m.at) : NO_TIME;
      map.set(k, [...(map.get(k) ?? []), m]);
    }
    const dated = [...map.keys()].filter((k) => k !== NO_TIME).sort();
    return { days: map.has(NO_TIME) ? [...dated, NO_TIME] : dated, byDay: map };
  }, [matches, from, to]);
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked && byDay.has(picked) ? picked : firstDay(days, byDay);
  const list = byDay.get(day) ?? [];
  const blocks = [
    { title: 'Идут', testId: 'competition-matches-live', matches: list.filter((m) => m.live) },
    { title: 'Предстоящие', testId: 'competition-matches-upcoming', matches: list.filter((m) => !m.live && !m.finished) },
    { title: 'Сыгранные', testId: 'competition-matches-done', matches: list.filter((m) => m.finished) },
  ].filter((b) => b.matches.length);

  return (
    <div className="flex flex-col gap-6">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Дни соревнования">
        {days.map((d) => {
          const on = d === day;
          const tab = d === NO_TIME ? null : dayTab(d);
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setPicked(d)}
              className={
                'flex min-w-16 shrink-0 flex-col items-center gap-0.5 rounded-[1.125rem] px-3 py-2.5 cursor-pointer border-0 outline-offset-2 outline-sky-950 transition-colors focus-visible:outline-2 md:min-w-20 ' +
                (on ? 'bg-(--pv-accent) text-(--pv-on)' : 'bg-white text-sky-950 hover:bg-neutral-100')
              }
              data-testid="competition-day"
              data-day={d}
            >
              {tab ? (
                <>
                  <span className="text-[0.9375rem] font-semibold"><T>{tab.weekday}</T></span>
                  <span className="text-[0.8125rem] opacity-80"><T>{tab.date}</T></span>
                </>
              ) : (
                <span className="py-1.5 text-[0.875rem] font-medium"><T>Без времени</T></span>
              )}
            </button>
          );
        })}
      </div>
      {!list.length && (
        <p className="m-0 py-10 text-center text-neutral-700" data-testid="competition-day-empty">
          <T>Матчей нет</T>
        </p>
      )}
      {blocks.map((b, i) => (
        <Block sides={sides} key={b.testId} {...b} onWatch={b.testId === 'competition-matches-live' ? onWatch : undefined} onTable={i === 0 ? onTable : undefined} />
      ))}
    </div>
  );
}
