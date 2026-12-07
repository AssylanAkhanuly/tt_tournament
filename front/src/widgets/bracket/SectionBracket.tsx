'use client';

/* Сетка «до двух поражений» по разделам ✳ (04.12.2026, ENGINE.md «Двойное выбывание»): верхняя сетка, нижняя,
   встречи за места — каждый раздел своими деревьями (`entities/bracket/sections` раскладывает), встреча — карточка
   с номером федерации, двумя сторонами и счётом. Сторона без игрока пишет, откуда он придёт: «Победитель № 9»,
   «Проигравший № 6». Линии — от встречи, чей победитель идёт дальше; проигравшие верхней в нижнюю приходят
   подписью на карточке, а не линией: линия через всю сетку читалась бы хуже. Два вида: `light` — кабинет, как
   плакат `BracketPoster` (серое поле, белые строки, красные линии); `dark` — сайт, как `SiteBracket`. */

import type { Section, SectionFrom, SectionMatch } from '@/server/tournaments/bracketGraph';
import { layoutSections, type SectionTree } from '@/entities/bracket/sections';

export type BracketPerson = { id: string; name: string; avatar?: string | null };
type Tone = 'light' | 'dark';

export const SECTION_TITLE: Record<Section, string> = { upper: 'Верхняя сетка', lower: 'Нижняя сетка', places: 'Места' };

const CARD_W = 220;
const GAP = 44;
const ROW = 96;
const CARD_H = 84; // подпись 16 + две строки по 34
const MID = 16 + 34; // от верха карточки до черты между строками

const when = (iso: string) =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' }).format(new Date(iso)).replace('.', '');

const fromText = (f: SectionFrom) => (!f ? '—' : 'winner' in f ? `Победитель № ${f.winner}` : `Проигравший № ${f.loser}`);

const placesText = (m: SectionMatch<unknown>) =>
  m.winnerPlace !== null && m.loserPlace !== null ? `Места ${m.winnerPlace}–${m.loserPlace}` : m.winnerPlace !== null ? `Место ${m.winnerPlace}` : '';

export function SectionBracket({ matches, tone, only }: { matches: SectionMatch<BracketPerson>[]; tone: Tone; only?: Section[] }) {
  const layout = layoutSections(matches).filter((s) => !only || only.includes(s.section));
  const dark = tone === 'dark';
  // Без нижней сетки («до одного поражения», лист 32-1 ✳ 07.12.2026) верхняя — «Основная сетка».
  const lower = matches.some((m) => m.section === 'lower');
  const title = (section: Section) => (section === 'upper' && !lower ? 'Основная сетка' : SECTION_TITLE[section]);
  return (
    <div className="flex flex-col gap-8" data-testid="double-bracket">
      {layout.map((s) => (
        <section key={s.section} className="flex flex-col gap-4" data-testid="double-section" data-section={s.section}>
          {(!only || only.length > 1) && (
            <h3 className={'m-0 text-[15px] font-extrabold tracking-wide uppercase ' + (dark ? 'text-white' : 'text-neutral-900')}>{title(s.section)}</h3>
          )}
          <div className="flex flex-col gap-6">
            {s.trees.map((tree) => (
              <div key={tree.cells[0].match.number} className="flex flex-col gap-2" data-testid="double-tree">
                {/* Полоса мест — над деревом из нескольких встреч; у одной встречи места и так на карточке. */}
                {s.section === 'places' && tree.cells.length > 1 && (
                  <p className={'m-0 text-[12px] font-semibold ' + (dark ? 'text-white/60' : 'text-neutral-500')} data-testid="double-tree-places">
                    {tree.placeLo}–{tree.placeHi}
                  </p>
                )}
                <Tree tree={tree} dark={dark} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Tree({ tree, dark }: { tree: SectionTree<BracketPerson>; dark: boolean }) {
  const width = tree.cols * CARD_W + (tree.cols - 1) * GAP;
  const height = tree.rows * ROW;
  const pos = new Map(tree.cells.map((c) => [c.match.number, { x: c.col * (CARD_W + GAP), top: c.y * ROW - CARD_H / 2 }]));
  return (
    <div className="relative shrink-0" style={{ width, height }}>
      <svg className="pointer-events-none absolute inset-0" width={width} height={height} aria-hidden>
        {tree.links.map(([from, to]) => {
          const a = pos.get(from)!;
          const b = pos.get(to)!;
          const [x1, y1, x2, y2] = [a.x + CARD_W, a.top + MID, b.x, b.top + MID];
          const mx = x1 + GAP / 2;
          return (
            <path
              key={`${from}-${to}`}
              d={`M${x1} ${y1}H${mx}V${y2}H${x2}`}
              fill="none"
              className={dark ? 'stroke-white/25' : 'stroke-red-600'}
              strokeWidth={1.5}
            />
          );
        })}
      </svg>
      {tree.cells.map((c) => {
        const p = pos.get(c.match.number)!;
        return (
          <div key={c.match.number} className="absolute" style={{ left: p.x, top: p.top, width: CARD_W }}>
            <Card m={c.match} dark={dark} />
          </div>
        );
      })}
    </div>
  );
}

function Card({ m, dark }: { m: SectionMatch<BracketPerson>; dark: boolean }) {
  const live = m.status === 'live';
  const note = live ? 'Идёт' : m.at ? when(m.at) : '';
  return (
    <div data-testid="double-match" data-number={m.number} data-status={m.status} data-section={m.section}>
      <p className={'m-0 flex h-4 items-center gap-2 text-[11px] ' + (dark ? 'text-white/55' : 'text-neutral-500')}>
        <span className={'font-bold ' + (dark ? 'text-white/85' : 'text-neutral-800')} data-testid="double-match-number">
          № {m.number}
        </span>
        {live && <span className={'size-1.5 rounded-full ' + (dark ? 'animate-pulse bg-qtt-coral' : 'bg-red-600')} aria-hidden />}
        <span className="truncate">{note}</span>
        <span className="ml-auto shrink-0">{placesText(m)}</span>
      </p>
      <div className={dark ? 'overflow-hidden rounded-lg border border-white/10 bg-white/[0.07]' : 'overflow-hidden rounded-[4px] border border-neutral-200 shadow-[0_1px_2px_rgb(16_24_40_/_.05)]'}>
        <Row side={m.a} score={m.score1} won={m.winner === 'a'} lost={m.winner === 'b'} dark={dark} />
        <span className={'block h-px ' + (dark ? 'bg-white/10' : 'bg-neutral-200')} aria-hidden />
        <Row side={m.b} score={m.score2} won={m.winner === 'b'} lost={m.winner === 'a'} dark={dark} />
      </div>
    </div>
  );
}

function Row({ side, score, won, lost, dark }: { side: SectionMatch<BracketPerson>['a']; score: number | null; won: boolean; lost: boolean; dark: boolean }) {
  const p = side.player;
  const name = p ? p.name : fromText(side.from);
  const tone = dark
    ? !p ? 'text-white/35' : won ? 'font-semibold text-white' : lost ? 'text-white/45' : 'text-white/85'
    : !p ? 'font-semibold text-neutral-400' : lost ? 'text-neutral-500' : 'text-neutral-900';
  return (
    <div
      className={'flex h-[34px] items-center gap-2 px-2.5 text-[13px] ' + (dark ? 'border-l-2 ' + (won ? 'border-l-brand-500' : 'border-l-transparent') : 'bg-white')}
      data-testid="double-row"
      data-won={won ? 'true' : 'false'}
    >
      {!dark && p && (p.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.avatar} alt="" className="size-5 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="size-5 shrink-0 rounded-full bg-neutral-200" />
      ))}
      <span className={'min-w-0 flex-1 truncate ' + tone}>{name}</span>
      <span className={'w-4 shrink-0 text-right tabular-nums ' + (won ? (dark ? 'font-semibold text-brand-400' : 'font-bold text-red-600') : dark ? 'text-white/50' : 'text-neutral-400')}>
        {score ?? ''}
      </span>
    </div>
  );
}
