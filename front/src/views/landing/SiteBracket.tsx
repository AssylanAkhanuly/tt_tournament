'use client';

import { ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { CompetitionBracketMatch, CompetitionGroup } from '@/server/site/competition';
import type { Section, SectionMatch } from '@/server/tournaments/bracketGraph';
import { SectionBracket } from '@/widgets/bracket/SectionBracket';

import { matchTime } from './format';

/* Сетка соревнования на сайте ✳ (04.12.2026, образец владельца продукта — сетка ЧМ-2026 с Pinterest, pin 858709853996422582).
   Сверху — полоса этапов («Группы», «1/8», «1/4», «1/2», «Финал»); показанные этапы выделены окном со стрелками,
   окно двигается стрелками и нажатием на этап. Этапы — колонками: группы таблицами, круги плей-офф карточками матча
   (время по расписанию, два игрока, счёт; победитель ярко, проигравший приглушён), пары кругов соединены линиями.
   Сколько колонок помещается — по ширине блока (одна на телефоне, до трёх на широком экране); «Вся сетка» — все
   этапы сразу, карточки компактнее. Плакат `BracketPoster` остаётся у кабинетов платформы.

   Сетка «до двух поражений» ✳ (04.12.2026): этапы — разделы («Верхняя», «Нижняя», «Места»), в окне — один раздел
   деревьями карточек с номерами федерации и линиями (`widgets/bracket/SectionBracket`, вид `dark`); «Вся сетка» —
   все разделы друг под другом. */

type Stage = { key: string; short: string; round: number | null };

const shortLabel = (label: string) => (label === 'Финал' ? 'Финал' : label === 'Полуфинал' ? '1/2' : label.replace(' финала', ''));

/** Высота ячейки матча: обычная — с подписью времени, сжатая — без неё. */
const CELL = { full: 7.25, compact: 4.25 };

type Person = { id: string; name: string };

export function SiteBracket({ matches, groups, sections }: { matches: CompetitionBracketMatch[]; groups: CompetitionGroup[]; sections?: SectionMatch<Person>[] }) {
  if (sections?.length) return <SiteSections sections={sections} />;
  return <SingleBracket matches={matches} groups={groups} />;
}

const SECTION_SHORT: Record<Section, string> = { upper: 'Верхняя', lower: 'Нижняя', places: 'Места' };

/** Сетка «до двух поражений»: окно в один раздел, «Вся сетка» — все разделы. */
function SiteSections({ sections }: { sections: SectionMatch<Person>[] }) {
  const stages = (['upper', 'lower', 'places'] as Section[]).filter((s) => sections.some((m) => m.section === s));
  const [all, setAll] = useState(false);
  const [at, setAt] = useState(0);
  const pick = Math.min(at, stages.length - 1);
  const shown = all ? stages : [stages[pick]];
  return (
    <div className="overflow-hidden rounded-2xl bg-[linear-gradient(170deg,var(--color-brand-600),var(--color-brand-950))] text-white" data-testid="competition-bracket" data-kind="double">
      <div className="flex items-center gap-2 border-b border-white/10 p-3">
        <button type="button" onClick={() => setAt(Math.max(0, pick - 1))} disabled={pick === 0 || all} aria-label="Раньше" className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 disabled:opacity-30" data-testid="bracket-prev">
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <div className="flex min-w-0 flex-1 overflow-x-auto rounded-xl bg-white/5 p-1" role="tablist" aria-label="Этапы">
          {stages.map((s, i) => {
            const on = all || i === pick;
            return (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => (all ? undefined : setAt(i))}
                className={`h-10 min-w-[3.75rem] flex-1 rounded-lg px-2 text-xs font-semibold whitespace-nowrap transition-colors md:text-sm ${on ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white/80'}`}
                data-testid="bracket-stage"
                data-shown={on ? 'yes' : 'no'}
              >
                {SECTION_SHORT[s]}
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => setAt(Math.min(stages.length - 1, pick + 1))} disabled={pick >= stages.length - 1 || all} aria-label="Дальше" className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 disabled:opacity-30" data-testid="bracket-next">
          <ChevronRight className="size-4" aria-hidden />
        </button>
        {stages.length > 1 && (
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/20 px-3 text-xs font-medium text-white/80 hover:bg-white/10 sm:inline-flex"
            data-testid="bracket-all"
          >
            {all ? <Minimize2 className="size-3.5" aria-hidden /> : <Maximize2 className="size-3.5" aria-hidden />}
            {all ? 'По этапам' : 'Вся сетка'}
          </button>
        )}
      </div>
      <div className="overflow-x-auto p-5 md:p-6">
        <SectionBracket matches={sections} tone="dark" only={shown} />
      </div>
    </div>
  );
}

function SingleBracket({ matches, groups }: { matches: CompetitionBracketMatch[]; groups: CompetitionGroup[] }) {
  const rounds = useMemo(() => {
    const byRound = new Map<number, CompetitionBracketMatch[]>();
    for (const m of matches) byRound.set(m.round, [...(byRound.get(m.round) ?? []), m]);
    return [...byRound.entries()].sort((a, b) => a[0] - b[0]).map(([round, list]) => ({ round, list: list.sort((a, b) => a.slot - b.slot) }));
  }, [matches]);
  const stages: Stage[] = useMemo(
    () => [
      ...(groups.length ? [{ key: 'groups', short: 'Группы', round: null }] : []),
      ...rounds.map((r) => ({ key: `r${r.round}`, short: shortLabel(r.list[0]?.label ?? ''), round: r.round })),
    ],
    [groups.length, rounds],
  );

  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(3);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setFit(e.contentRect.width >= 960 ? 3 : e.contentRect.width >= 600 ? 2 : 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [all, setAll] = useState(false);
  const [from, setFrom] = useState(0);
  // «Вся сетка» — только на широком экране: на телефоне колонка одна.
  const whole = all && fit > 1;
  const span = whole ? stages.length : Math.min(fit, stages.length);
  const start = Math.min(from, stages.length - span);
  const shown = stages.slice(start, start + span);
  const move = (by: number) => setFrom(Math.max(0, Math.min(stages.length - span, start + by)));
  const compact = whole && stages.length > 3;

  // Высота дерева — по первому показанному кругу: в нём больше всего матчей.
  const firstRound = shown.find((s) => s.round !== null);
  const cells = firstRound ? (rounds.find((r) => r.round === firstRound.round)?.list.length ?? 1) : 0;
  const height = `${Math.max(cells, 1) * (compact ? CELL.compact : CELL.full)}rem`;

  return (
    <div ref={box} className="overflow-hidden rounded-2xl bg-[linear-gradient(170deg,var(--color-brand-600),var(--color-brand-950))] text-white" data-testid="competition-bracket">
      <div className="flex items-center gap-2 border-b border-white/10 p-3">
        <button type="button" onClick={() => move(-1)} disabled={start === 0 || whole} aria-label="Раньше" className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 disabled:opacity-30" data-testid="bracket-prev">
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <div className="flex min-w-0 flex-1 overflow-x-auto rounded-xl bg-white/5 p-1" role="tablist" aria-label="Этапы">
          {stages.map((s, i) => {
            const on = i >= start && i < start + span;
            const edgeL = on && i === start;
            const edgeR = on && i === start + span - 1;
            return (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => (whole ? undefined : setFrom(Math.min(i, stages.length - span)))}
                className={`h-10 min-w-[3.75rem] flex-1 px-2 text-xs font-semibold whitespace-nowrap transition-colors md:text-sm ${on ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white/80'} ${edgeL ? 'rounded-l-lg' : ''} ${edgeR ? 'rounded-r-lg' : ''}`}
                data-testid="bracket-stage"
                data-shown={on ? 'yes' : 'no'}
              >
                {s.short}
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => move(1)} disabled={start + span >= stages.length || whole} aria-label="Дальше" className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 disabled:opacity-30" data-testid="bracket-next">
          <ChevronRight className="size-4" aria-hidden />
        </button>
        {stages.length > fit && (
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/20 px-3 text-xs font-medium text-white/80 hover:bg-white/10 sm:inline-flex"
            data-testid="bracket-all"
          >
            {all ? <Minimize2 className="size-3.5" aria-hidden /> : <Maximize2 className="size-3.5" aria-hidden />}
            {all ? 'По этапам' : 'Вся сетка'}
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <div className="flex gap-12 p-5 md:p-6" style={{ minWidth: whole ? `${stages.length * (compact ? 11 : 15)}rem` : undefined }}>
          {shown.map((s, i) => {
            if (s.round === null) return <Groups key={s.key} groups={groups} />;
            const list = rounds.find((r) => r.round === s.round)?.list ?? [];
            const prevIsRound = i > 0 && shown[i - 1].round !== null;
            const nextIsRound = i < shown.length - 1;
            return (
              <div key={s.key} className="flex min-w-0 flex-1 flex-col" style={{ height }} data-testid="bracket-round">
                {list.map((m) => (
                  <div key={m.slot} className="relative flex flex-1 items-center">
                    {prevIsRound && (
                      <>
                        <span className="absolute top-1/4 bottom-1/4 -left-6 w-px bg-white/25" aria-hidden />
                        <span className="absolute top-1/2 -left-6 h-px w-6 bg-white/25" aria-hidden />
                      </>
                    )}
                    {nextIsRound && <span className="absolute top-1/2 -right-6 h-px w-6 bg-white/25" aria-hidden />}
                    <MatchCard m={m} compact={compact} />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MatchCard({ m, compact }: { m: CompetitionBracketMatch; compact: boolean }) {
  return (
    <div className="w-full" data-testid="bracket-match" data-status={m.status} data-match={`${m.round}-${m.slot}`}>
      {!compact && (
        <p className="m-0 mb-1.5 flex items-center gap-2 text-[11px] text-white/55">
          {m.status === 'live' && <span className="size-1.5 animate-pulse rounded-full bg-qtt-coral" aria-hidden />}
          {m.status === 'live' ? 'Идёт' : m.at ? matchTime(m.at) : m.label}
        </p>
      )}
      <div className="overflow-hidden rounded-lg border border-white/10 bg-white/[0.07] backdrop-blur-sm">
        <Side p={m.a} score={m.score1} win={m.winner === 'a'} lose={m.winner === 'b'} compact={compact} />
        <span className="block h-px bg-white/10" aria-hidden />
        <Side p={m.b} score={m.score2} win={m.winner === 'b'} lose={m.winner === 'a'} compact={compact} />
      </div>
    </div>
  );
}

function Side({ p, score, win, lose, compact }: { p: CompetitionBracketMatch['a']; score: number | null; win: boolean; lose: boolean; compact: boolean }) {
  return (
    <div className={`flex items-center gap-2 border-l-2 px-2.5 ${compact ? 'h-7 text-xs' : 'h-9 text-sm'} ${win ? 'border-l-brand-500' : 'border-l-transparent'}`} data-testid="bracket-row" data-won={win ? 'true' : 'false'}>
      <span className={`min-w-0 flex-1 truncate ${!p ? 'text-white/35' : win ? 'font-semibold text-white' : lose ? 'text-white/45' : 'text-white/85'}`}>{p?.name ?? '—'}</span>
      <span className={`shrink-0 tabular-nums ${win ? 'font-semibold text-brand-400' : 'text-white/50'}`}>{score ?? ''}</span>
    </div>
  );
}

/** Этап «Группы»: таблица каждой группы — место, игрок, очки. */
function Groups({ groups }: { groups: CompetitionGroup[] }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4" data-testid="bracket-groups">
      {groups.map((g) => (
        <div key={g.name} className="overflow-hidden rounded-lg border border-white/10 bg-white/[0.07]">
          <div className="flex items-center justify-between px-3 py-2 text-[11px] text-white/55">
            <span>{g.name}</span>
            <span>О</span>
          </div>
          <ol className="m-0 list-none p-0">
            {g.rows.map((r, i) => (
              <li key={r.id} className="flex h-8 items-center gap-2.5 border-t border-white/10 px-3 text-sm">
                <span className="w-3 text-xs text-white/45 tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-white/90">{r.name}</span>
                <span className="text-white/70 tabular-nums">{r.points}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
