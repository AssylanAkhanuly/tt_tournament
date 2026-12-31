'use client';

import { ChevronLeft, ChevronRight, Maximize2, Medal, Minimize2, Trophy } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { CompetitionBracketMatch, CompetitionGroup, CompetitionPlacing } from '@/server/site/competition';
import type { Section, SectionMatch } from '@/server/tournaments/bracketGraph';
import { firstPool, layoutSections, ofPool, poolChoices, poolsOf } from '@/entities/bracket/sections';
import { matchTime } from '@/shared/lib/matchTime';
import { T } from '@/shared/i18n/Site';

import { CARD_W, GAP, SectionBracket } from './SectionBracket';


/* Сетка соревнования на сайте и у спортсмена (вкладка «Сетка», ✳ 31.12.2026 — поэтому в `widgets`) ✳ (04.12.2026, образец владельца продукта — сетка ЧМ-2026 с Pinterest, pin 858709853996422582).
   Сверху — полоса этапов («Группы», «1/8», «1/4», «1/2», «Финал»); показанные этапы выделены окном со стрелками,
   окно двигается стрелками и нажатием на этап. Этапы — колонками: группы таблицами, круги плей-офф карточками матча
   (время по расписанию, два игрока, счёт; победитель ярко, проигравший приглушён), пары кругов соединены линиями.
   Сколько колонок помещается — по ширине блока (одна на телефоне, до трёх на широком экране); «Вся сетка» — все
   этапы сразу, карточки компактнее. Плакат `BracketPoster` остаётся у кабинетов платформы.

   Сетка «до двух поражений» ✳ (04.12.2026): этапы — разделы («Верхняя», «Нижняя», «Места»), в окне — один раздел
   деревьями карточек с номерами федерации и линиями (`SectionBracket`, вид `light` ✳ 31.12.2026: на светлом сайте вид `dark` был не виден); «Вся сетка» —
   все разделы друг под другом.

   ✳ 11.12.2026 (просьбы владельца продукта): подписи этапов — как у образца (GS, R32, R16, QF, SF, F; у «до двух
   поражений» — UB, LB), раздела «Места» в полосе нет; итоговые места — не этап сетки, а своя таблица `SitePlacings`
   (вкладка «Результаты» страницы соревнования). */

type Stage = { key: string; short: string; full: string; round: number | null };

/** Подпись этапа над значком — как у образца ЧМ-2026: F, SF, QF, R16, R32, R64; иное («Круг 2») — как есть; полное —
    в подсказке. */
const ROUND_SHORT: Record<string, string> = { Финал: 'F', Полуфинал: 'SF', '1/4 финала': 'QF', '1/8 финала': 'R16', '1/16 финала': 'R32', '1/32 финала': 'R64' };
const shortLabel = (label: string) => ROUND_SHORT[label] ?? label;

/** Высота ячейки матча: обычная — с подписью времени, сжатая — без неё. */
const CELL = { full: 7.25, compact: 4.25 };

type Person = { id: string; name: string };

/** Цвета сетки ✳ (11.12.2026, просьба владельца продукта: «без обёртки и фона, во всю ширину»): подложки у сетки нет —
    она лежит прямо на странице соревнования. ✳ 20.12.2026 — новый вид сайта: карточки матча белые, победитель отмечен
    чертой цвета палитры. */
const t = {
  text: 'text-sky-950', strong: 'text-sky-950', body: 'text-sky-950', mid: 'text-neutral-700', muted: 'text-neutral-700', dim: 'text-neutral-600', faint: 'text-neutral-500',
  border: 'border-sky-950/12', card: 'bg-white', line: 'bg-sky-950/25', divider: 'bg-sky-950/12', score: 'text-sky-950', link: 'hover:underline',
  track: 'bg-white', window: 'bg-sky-950/8 ring-1 ring-sky-950/20', handle: 'bg-sky-950 text-white', iconOn: 'text-sky-950', iconOff: 'text-neutral-600 hover:text-sky-950',
  labelOn: 'text-sky-950', labelOff: 'text-neutral-600', toggle: 'text-neutral-700 hover:bg-sky-950/8 hover:text-sky-950', ring: 'focus-visible:[&>span:last-child]:ring-sky-950',
} as const;

export function SiteBracket({ matches, groups, sections, pool }: {
  matches: CompetitionBracketMatch[];
  groups: CompetitionGroup[];
  sections?: SectionMatch<Person>[];
  /** Подгруппа уже выбрана снаружи (меню турнира спортсмена) — выбора на странице нет. */
  pool?: string;
}) {
  // «Подгруппы и финал» ✳ (30.12.2026): финал или одна подгруппа. ✳ 31.12.2026 (просьба владельца продукта: «список неудобен») —
  // прямоугольными карточками в ряд, одно нажатие; под ними — полоса кругов, её окно идёт за прокруткой (`PoolSheet`).
  const [asked, setAsked] = useState<string | null>(null);
  if (sections && poolsOf(sections).length) {
    if (pool && poolChoices(sections).some((c) => c.id === pool)) return <PoolSheet key={pool} matches={ofPool(sections, pool)} />;
    const at = asked ?? firstPool(sections);
    return (
      <div className="flex flex-col gap-4" data-testid="competition-pools" data-pool={at}>
        <div className="-mx-4 grid auto-cols-[minmax(max-content,1fr)] grid-flow-col gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:auto-cols-[10rem] md:px-0" role="group" aria-label="Подгруппа">
          {poolChoices(sections).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === at}
              onClick={() => setAsked(id)}
              className={'h-12 cursor-pointer rounded-md border-0 px-3 whitespace-nowrap text-[0.9375rem] font-medium -outline-offset-4 outline-current focus-visible:outline-1 ' + (id === at ? 'bg-qtt-teal text-white' : 'bg-white text-sky-950')}
              data-testid="competition-pool"
              data-value={id}
            >
              <T>{label}</T>
            </button>
          ))}
        </div>
        <PoolSheet key={at} matches={ofPool(sections, at)} />
      </div>
    );
  }
  return <SiteSheet matches={matches} groups={groups} sections={sections} />;
}

/** Сетка подгруппы или финала: верхняя и нижняя друг под другом, прокрутка вбок общая. Полоса кругов над ней показывает
    окном, какие круги на экране; нажатие на круг и стрелки прокручивают к нему ✳ 31.12.2026 (просьба владельца продукта). */
function PoolSheet({ matches }: { matches: SectionMatch<Person>[] }) {
  const stages = useMemo(() => {
    const layout = layoutSections(matches, emptySheetMatch).filter((s) => s.section !== 'places');
    const trees = layout.flatMap((s) => s.trees);
    const n = Math.max(1, ...trees.map((x) => x.cols));
    const single = !layout.some((s) => s.section === 'lower');
    return Array.from({ length: n }, (_, c) => {
      const full = (single && ROUND_FROM_FINAL[n - 1 - c]) || `Круг ${c + 1}`;
      return {
        key: String(c), short: shortLabel(full), full,
        icon: full === 'Финал' ? <StageIcon kind="final" /> : <StageIcon kind="round" lines={linesFor(trees.flatMap((x) => x.cells).filter((x) => x.col === c).length)} />,
      };
    });
  }, [matches]);
  const n = stages.length;
  const scroller = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ start: 0, span: 1 });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const read = () => {
      const seen = Array.from({ length: n }, (_, c) => c).filter((c) => {
        const mid = c * (CARD_W + GAP) + CARD_W / 2;
        return mid >= el.scrollLeft && mid <= el.scrollLeft + el.clientWidth;
      });
      if (seen.length) setView({ start: seen[0], span: seen.length });
    };
    read();
    el.addEventListener('scroll', read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', read);
      ro.disconnect();
    };
  }, [n]);
  const go = (c: number) => scroller.current?.scrollTo({ left: Math.max(0, Math.min(n - 1, c)) * (CARD_W + GAP), behavior: 'smooth' });
  return (
    <div className={t.text} data-testid="competition-bracket" data-kind="pool">
      <div className="-mx-4 overflow-x-auto px-4 pb-4 [scrollbar-width:none] md:mx-0 md:px-0">
        <StageStrip stages={stages} start={view.start} span={view.span} onPick={go} onMove={(by) => go(by < 0 ? view.start - 1 : view.start + view.span)} />
      </div>
      <div ref={scroller} className="-mx-4 overflow-x-auto px-4 pb-3 [scrollbar-width:thin] md:mx-0 md:px-0">
        <SectionBracket matches={matches} tone="light" only={['upper', 'lower']} />
      </div>
    </div>
  );
}

function SiteSheet({ matches, groups, sections }: { matches: CompetitionBracketMatch[]; groups: CompetitionGroup[]; sections?: SectionMatch<Person>[] }) {
  // Лист без нижней сетки («до одного поражения») — обычная олимпийская сетка: круги колонками, полоса R16 · QF · SF · F.
  const sheet = !!sections?.length && !sections.some((m) => m.section === 'lower');
  return sections?.length && !sheet ? <SiteSections sections={sections} /> : <SingleBracket matches={sheet ? sheetRounds(sections!) : matches} groups={groups} />;
}

const ROUND_FROM_FINAL = ['Финал', 'Полуфинал', '1/4 финала', '1/8 финала', '1/16 финала', '1/32 финала'];
/** Пустая встреча листа — проход без соперника: не рисуется (как в `SectionBracket`). */
const emptySheetMatch = (m: SectionMatch<Person>) => m.status === 'done' && m.score1 === null && m.score2 === null && (!m.a.player || !m.b.player);

/** Основная сетка листа «до одного поражения» кругами: колонка раскладки (`layoutSections`) — круг, порядок сверху
    вниз — место в круге; подпись круга — от финала. Встречи за места сюда не входят (на сайте их нет ✳ 11.12.2026). */
function sheetRounds(sections: SectionMatch<Person>[]): CompetitionBracketMatch[] {
  const upper = layoutSections(sections, emptySheetMatch).find((s) => s.section === 'upper');
  if (!upper) return [];
  return upper.trees.flatMap((tree) => {
    const cols = new Map<number, typeof tree.cells>();
    for (const c of tree.cells) cols.set(c.col, [...(cols.get(c.col) ?? []), c]);
    return [...cols.entries()].flatMap(([col, cells]) =>
      cells
        .sort((a, b) => a.y - b.y)
        .map((c, slot): CompetitionBracketMatch => ({
          round: col,
          slot,
          a: c.match.a.player,
          b: c.match.b.player,
          score1: c.match.score1,
          score2: c.match.score2,
          winner: c.match.winner,
          status: c.match.status,
          label: ROUND_FROM_FINAL[tree.cols - 1 - col] ?? `Круг ${col + 1}`,
          at: c.match.at,
        })),
    );
  });
}

/** Разделы «до двух поражений» в полосе — верхняя и нижняя сетки (UB, LB); «Места» сняты ✳ 11.12.2026. */
const SECTION_SHORT: Record<'upper' | 'lower', string> = { upper: 'UB', lower: 'LB' };
const SECTION_FULL: Record<'upper' | 'lower', string> = { upper: 'Верхняя сетка', lower: 'Нижняя сетка' };

/** Сетка «до двух поражений»: окно в один раздел, «Вся сетка» — оба. */
function SiteSections({ sections }: { sections: SectionMatch<Person>[] }) {
  const stages = (['upper', 'lower'] as const).filter((s) => sections.some((m) => m.section === s));
  const [all, setAll] = useState(false);
  const [at, setAt] = useState(0);
  const pick = Math.min(at, stages.length - 1);
  const brackets: Section[] = all ? [...stages] : [stages[pick]];
  return (
    <div className={t.text} data-testid="competition-bracket" data-kind="double">
      <div className="pb-3">
        <StageStrip
          stages={stages.map((st) => ({
            key: st,
            short: SECTION_SHORT[st],
            full: SECTION_FULL[st],
            icon: <StageIcon kind="round" lines={st === 'upper' ? 4 : 3} />,
          }))}
          start={all ? 0 : pick}
          span={all ? stages.length : 1}
          locked={all}
          onPick={(i) => (all ? undefined : setAt(i))}
          onMove={(by) => setAt(Math.max(0, Math.min(stages.length - 1, pick + by)))}
        />
        {stages.length > 1 && <WholeToggle all={all} onToggle={() => setAll((v) => !v)} />}
      </div>
      <div className="-mx-4 flex flex-col gap-8 overflow-x-auto px-4 pt-4 [scrollbar-width:thin] md:mx-0 md:px-0">
        <SectionBracket matches={sections} tone="light" only={brackets} />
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
      ...(groups.length ? [{ key: 'groups', short: 'GS', full: 'Группы', round: null }] : []),
      ...rounds.map((r) => ({ key: `r${r.round}`, short: shortLabel(r.list[0]?.label ?? ''), full: r.list[0]?.label ?? '', round: r.round })),
    ],
    [groups.length, rounds],
  );

  // Сетка — картой: все круги рядом, линии между ними, прокрутка вбок ✳ 11.12.2026 (просьба владельца продукта: «картой,
  // как раньше, не списком»). Окно полосы этапов идёт за прокруткой: в нём — круги, что сейчас на экране; нажатие на
  // этап и стрелки прокручивают карту к нему.
  const scroller = useRef<HTMLDivElement>(null);
  const cols = useRef<(HTMLDivElement | null)[]>([]);
  const [view, setView] = useState({ start: 0, span: Math.min(1, stages.length) });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const read = () => {
      const left = el.scrollLeft;
      const right = left + el.clientWidth;
      const seen = cols.current.map((c, i) => (c && c.offsetLeft + c.offsetWidth / 2 >= left && c.offsetLeft + c.offsetWidth / 2 <= right ? i : -1)).filter((i) => i >= 0);
      setView(seen.length ? { start: seen[0], span: seen.length } : { start: 0, span: 1 });
    };
    read();
    el.addEventListener('scroll', read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', read);
      ro.disconnect();
    };
  }, [stages.length]);
  const go = (i: number) => {
    const el = scroller.current;
    const c = cols.current[Math.max(0, Math.min(stages.length - 1, i))];
    if (el && c) el.scrollTo({ left: c.offsetLeft - (cols.current[0]?.offsetLeft ?? 0), behavior: 'smooth' });
  };

  // Высота дерева — по первому кругу: в нём больше всего матчей.
  const cells = rounds[0]?.list.length ?? 1;
  const height = `${Math.max(cells, 1) * CELL.full}rem`;
  const COL = 'w-[15rem] shrink-0 lg:w-auto lg:min-w-[15rem] lg:flex-1';

  return (
    <div className={t.text} data-testid="competition-bracket">
      <div className="pb-3">
        <StageStrip
          stages={stages.map((st) => ({
            key: st.key,
            short: st.short,
            full: st.full,
            icon:
              st.key === 'groups' ? <StageIcon kind="groups" />
              : st.full === 'Финал' ? <StageIcon kind="final" />
              : <StageIcon kind="round" lines={linesFor(rounds.find((r) => r.round === st.round)?.list.length ?? 1)} />,
          }))}
          start={view.start}
          span={view.span}
          onPick={go}
          onMove={(by) => go(by < 0 ? view.start - 1 : view.start + view.span)}
        />
      </div>
      <div ref={scroller} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:thin] md:mx-0 md:px-0">
        <div className="flex gap-12 pt-4 pb-3">
          {stages.map((s, i) => {
            if (s.round === null)
              return (
                <div key={s.key} ref={(el) => { cols.current[i] = el; }} className={`flex ${COL}`}>
                  <Groups groups={groups} />
                </div>
              );
            const list = rounds.find((r) => r.round === s.round)?.list ?? [];
            const prevIsRound = i > 0 && stages[i - 1].round !== null;
            const nextIsRound = i < stages.length - 1 && stages[i + 1].round !== null;
            return (
              <div key={s.key} ref={(el) => { cols.current[i] = el; }} className={`flex flex-col ${COL}`} style={{ height }} data-testid="bracket-round">
                {list.map((m) => (
                  <div key={m.slot} className="relative flex flex-1 items-center">
                    {prevIsRound && (
                      <>
                        <span className={`absolute top-1/4 bottom-1/4 -left-6 w-px ${t.line}`} aria-hidden />
                        <span className={`absolute top-1/2 -left-6 h-px w-6 ${t.line}`} aria-hidden />
                      </>
                    )}
                    {nextIsRound && <span className={`absolute top-1/2 -right-6 h-px w-6 ${t.line}`} aria-hidden />}
                    <MatchCard m={m} compact={false} />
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
        <p className={`m-0 mb-1.5 flex items-center gap-2 text-[0.6875rem] ${t.muted}`}>
          {m.status === 'live' && <span className="size-1.5 animate-pulse rounded-full bg-(--pv-second)" aria-hidden />}
          <T>{m.status === 'live' ? 'Идёт' : m.at ? matchTime(m.at) : m.label}</T>
        </p>
      )}
      <div className={`overflow-hidden rounded-lg border ${t.border} ${t.card}`}>
        <Side p={m.a} score={m.score1} win={m.winner === 'a'} lose={m.winner === 'b'} compact={compact} />
        <span className={`block h-px ${t.divider}`} aria-hidden />
        <Side p={m.b} score={m.score2} win={m.winner === 'b'} lose={m.winner === 'a'} compact={compact} />
      </div>
    </div>
  );
}

function Side({ p, score, win, lose, compact }: { p: CompetitionBracketMatch['a']; score: number | null; win: boolean; lose: boolean; compact: boolean }) {
  return (
    <div className={`flex items-center gap-2 border-l-2 px-2.5 ${compact ? 'h-7 text-xs' : 'h-9 text-sm'} ${win ? 'border-l-(--pv-accent)' : 'border-l-transparent'}`} data-testid="bracket-row" data-won={win ? 'true' : 'false'}>
      <span className={`min-w-0 flex-1 truncate ${!p ? t.faint : win ? `font-semibold ${t.strong}` : lose ? t.dim : t.mid}`}>{p?.name ?? '—'}</span>
      <span className={`shrink-0 tabular-nums ${win ? `font-semibold ${t.score}` : t.muted}`}>{score ?? ''}</span>
    </div>
  );
}

/** Этап «Группы»: таблица каждой группы — место, игрок, очки. */
function Groups({ groups }: { groups: CompetitionGroup[] }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4" data-testid="bracket-groups">
      {groups.map((g) => (
        <div key={g.name} className={`overflow-hidden rounded-lg border ${t.border} ${t.card}`}>
          <div className={`flex items-center justify-between px-3 py-2 text-[0.6875rem] ${t.muted}`}>
            <span><T>{g.name}</T></span>
            <span><T>О</T></span>
          </div>
          <ol className="m-0 list-none p-0">
            {g.rows.map((r, i) => (
              <li key={r.id} className={`flex h-8 items-center gap-2.5 border-t px-3 text-sm ${t.border}`}>
                <span className={`w-3 text-xs tabular-nums ${t.dim}`}>{i + 1}</span>
                <span className={`min-w-0 flex-1 truncate ${t.body}`}>{r.name}</span>
                <span className={`tabular-nums ${t.mid}`}>{r.points}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

const MEDAL: Record<number, string> = { 1: 'bg-amber-400 text-amber-950', 2: 'bg-zinc-300 text-zinc-900', 3: 'bg-orange-300 text-orange-950' };

/** Этап «Итог»: места таблицей в духе групп — место (призёры цветом медали), ФИО ссылкой на рейтинговую карточку и
    регион, справа победы–поражения. */
export function SitePlacings({ rows }: { rows: CompetitionPlacing[] }) {
  // Места записаны протоколом, а матчей нет — побед и поражений не было: столбца «В–П» нет, а не «0–0» в каждой строке.
  const wl = rows.some((r) => r.wins || r.losses);
  return (
    <div className={`min-w-0 flex-1 overflow-hidden rounded-lg border ${t.border} ${t.card}`} data-testid="bracket-places">
      <div className={`flex items-center justify-between px-3 py-2 text-[0.6875rem] ${t.muted}`}>
        <span><T>Итог</T></span>
        {wl && <span><T>В–П</T></span>}
      </div>
      <ol className="m-0 list-none p-0">
        {rows.map((p) => (
          <li key={`${p.place}-${p.id}`} className={`flex min-h-11 items-center gap-3 border-t px-3 py-1.5 text-sm ${t.border}`} data-testid="competition-placing" data-place={p.place}>
            <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${MEDAL[p.place] ?? t.muted}`}>{p.place}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <a href={`/rating/${p.id}`} className={`truncate ${t.link} ${p.place <= 3 ? `font-semibold ${t.strong}` : t.body}`}>
                {p.name}
              </a>
              {p.region && <span className={`truncate text-[0.6875rem] ${t.muted}`}>{p.region}</span>}
            </span>
            {wl && (
              <span className={`shrink-0 tabular-nums ${t.mid}`}>
                {p.wins}–{p.losses}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

type StripStage = { key: string; short: string; full: string; icon: ReactNode };

/** Значок этапа, как у образца: группы — четыре толстые полосы, круг — тонкие линии (чем дальше, тем меньше; больше
    четырёх — двумя пачками), финал — кубок, «Итог» — медаль. */
function StageIcon({ kind, lines = 0 }: { kind: 'groups' | 'round' | 'final' | 'places'; lines?: number }) {
  if (kind === 'final') return <Trophy className="size-5" strokeWidth={1.75} />;
  if (kind === 'places') return <Medal className="size-5" strokeWidth={1.75} />;
  if (kind === 'groups')
    return (
      <span className="flex w-8 flex-col gap-[3px]">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="h-[0.3125rem] rounded-[1px] bg-current" />
        ))}
      </span>
    );
  const packs = lines >= 4 ? [Math.ceil(lines / 2), Math.floor(lines / 2)] : [lines];
  return (
    <span className="flex w-7 flex-col gap-1.5">
      {packs.map((n, k) => (
        <span key={k} className="flex flex-col gap-[3px]">
          {Array.from({ length: n }, (_, i) => (
            <span key={i} className="h-px bg-current" />
          ))}
        </span>
      ))}
    </span>
  );
}

/** Линий у значка круга по числу матчей в нём: 16+ → 8, 8 → 4, 4 → 3, 2 → 2. */
const linesFor = (matches: number) => (matches >= 16 ? 8 : matches >= 8 ? 4 : matches >= 4 ? 3 : Math.max(1, matches));

/** Полоса этапов — как у образца ЧМ-2026 (pin 858709853996422582) один в один: подписи над тёмной дорожкой, в дорожке
    значки этапов; показанные этапы — в светлом окне, по краям окна белые «ручки» со стрелками ‹ › (это и есть «раньше»
    и «дальше»); подписи и значки в окне белые, остальные приглушены. Нажатие на этап двигает окно к нему. */
function StageStrip({ stages, start, span, onPick, onMove, locked }: {
  stages: StripStage[];
  start: number;
  span: number;
  onPick: (i: number) => void;
  onMove: (by: number) => void;
  locked?: boolean;
}) {
  const n = stages.length;
  const left = `${(start / n) * 100}%`;
  const width = `${(span / n) * 100}%`;
  // Сброса стилей у сайта нет — у кнопки браузерные поля и рамка: без `p-0 border-0` стрелка в ручке сжимается в точку.
  const handle = `absolute top-0 bottom-0 z-20 flex w-4 cursor-pointer items-center justify-center border-0 p-0 disabled:cursor-default md:w-5 ${t.handle}`;
  return (
    <div className="relative grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(3.25rem, 1fr))` }} role="tablist" aria-label="Этапы">
      {/* дорожка и окно — под значками, на высоте их ряда */}
      <span className={`pointer-events-none absolute inset-x-0 top-5 bottom-0 rounded-xl ${t.track}`} aria-hidden />
      <span className={`absolute top-5 bottom-0 z-0 rounded-xl transition-[left,width] duration-300 ${t.window}`} style={{ left, width }} aria-hidden />
      <span className="pointer-events-none absolute top-5 bottom-0 z-20 [&_button]:pointer-events-auto transition-[left,width] duration-300" style={{ left, width }}>
        <button type="button" onClick={() => onMove(-1)} disabled={locked || start === 0} aria-label="Раньше" className={`${handle} left-0 rounded-l-xl`} data-testid="bracket-prev">
          <ChevronLeft className="size-4 shrink-0" strokeWidth={3} aria-hidden />
        </button>
        <button type="button" onClick={() => onMove(1)} disabled={locked || start + span >= n} aria-label="Дальше" className={`${handle} right-0 rounded-r-xl`} data-testid="bracket-next">
          <ChevronRight className="size-4 shrink-0" strokeWidth={3} aria-hidden />
        </button>
      </span>
      {stages.map((s, i) => {
        const on = i >= start && i < start + span;
        return (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onPick(i)}
            className={`z-10 flex cursor-pointer flex-col items-center border-0 bg-transparent p-0 outline-none focus-visible:[&>span:last-child]:ring-2 ${t.ring}`}
            title={s.full}
            data-testid="bracket-stage"
            data-shown={on ? 'yes' : 'no'}
          >
            <span className={`flex h-5 items-start text-[0.6875rem] font-semibold tracking-wider whitespace-nowrap uppercase transition-colors ${on ? t.labelOn : t.labelOff}`}>{s.short}</span>
            <span className={`flex h-14 w-full items-center justify-center rounded-xl transition-colors ${on ? t.iconOn : t.iconOff}`} aria-hidden>
              {s.icon}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** «Вся сетка» — под полосой (у образца её нет; на телефоне колонка одна, кнопки нет). */
function WholeToggle({ all, onToggle }: { all: boolean; onToggle: () => void }) {
  return (
    <div className="mt-3 hidden justify-end sm:flex">
      <button
        type="button"
        onClick={onToggle}
        className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-transparent px-2.5 text-xs font-medium ${t.toggle}`}
        data-testid="bracket-all"
      >
        {all ? <Minimize2 className="size-3.5" aria-hidden /> : <Maximize2 className="size-3.5" aria-hidden />}
        <T>{all ? 'По этапам' : 'Вся сетка'}</T>
      </button>
    </div>
  );
}
