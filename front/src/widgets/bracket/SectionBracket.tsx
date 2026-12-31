'use client';

/* Сетка «до двух поражений» по разделам ✳ (04.12.2026, ENGINE.md «Двойное выбывание»): верхняя сетка, нижняя,
   встречи за места — каждый раздел своими деревьями (`entities/bracket/sections` раскладывает), встреча — карточка
   с номером федерации, двумя сторонами и счётом. Сторона без игрока пишет, откуда он придёт: «Победитель № 9»,
   «Проигравший № 6». Линии — от встречи, чей победитель идёт дальше; проигравшие верхней в нижнюю приходят
   подписью на карточке, а не линией: линия через всю сетку читалась бы хуже. Два вида: `light` — кабинет (белое
   поле на всю область, белые строки, тонкие серые линии ✳ 07.12.2026); `dark` — сайт, как `SiteBracket`.
   Раскладка ✳ (07.12.2026, просьба владельца продукта; образцы — сетки WTT, Challonge, ESPN): над колонками —
   круги («1/8 финала … Финал»), пустые встречи (проход без соперника, места, куда никто не пришёл) не рисуются,
   встречи за места — блоками в ряд со своей полосой мест. */

import type { Section, SectionFrom, SectionMatch } from '@/server/tournaments/bracketGraph';
import { layoutSections, type SectionTree } from '@/entities/bracket/sections';
import { shortName } from '@/shared/lib/name';
import { PeopleStack } from '@/shared/ui/PeopleStack';
import { placeholderFigure } from '@/shared/lib/figure';

export type BracketPerson = { id: string; name: string; avatar?: string | null; sex?: string; members?: { id: string; name: string; avatar: string | null; sex?: string }[] };
type Tone = 'light' | 'dark';

export const SECTION_TITLE: Record<Section, string> = { upper: 'Верхняя сетка', lower: 'Нижняя сетка', places: 'Места' };

export const CARD_W = 240;
export const GAP = 44;
const ROW = 104;
const CARD_H = 84; // подпись 16 + две строки по 34
const MID = 16 + 34; // от верха карточки до черты между строками

const when = (iso: string) =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' }).format(new Date(iso)).replace('.', '');

const fromText = (f: SectionFrom) => {
  if (!f) return '—';
  const text = 'winner' in f ? `обедитель № ${f.winner}` : `роигравший № ${f.loser}`;
  return f.pool === undefined ? 'П' + text : `Подгр. ${f.pool}: п${text}`;
};

const placesText = (m: SectionMatch<unknown>) =>
  m.winnerPlace !== null && m.loserPlace !== null ? `Места ${m.winnerPlace}–${m.loserPlace}` : m.winnerPlace !== null ? `Место ${m.winnerPlace}` : '';

/** Пустая встреча — сыграна без счёта и без одного из игроков: проход без соперника на листе 32-1 или встреча за
    места, куда никто не пришёл. На экране её нет ✳ (07.12.2026, просьба владельца продукта). */
const isEmpty = (m: SectionMatch<BracketPerson>) => m.status === 'done' && m.score1 === null && m.score2 === null && (!m.a.player || !m.b.player);

const ROUND_FROM_FINAL = ['Финал', 'Полуфинал', '1/4 финала', '1/8 финала', '1/16 финала'];

const bandText = (lo: number, hi: number) => (lo === hi ? `Место ${lo}` : `Места ${lo}–${hi}`);

export function SectionBracket({ matches, tone, only }: { matches: SectionMatch<BracketPerson>[]; tone: Tone; only?: Section[] }) {
  const layout = layoutSections(matches, isEmpty).filter((s) => !only || only.includes(s.section));
  const dark = tone === 'dark';
  // Без нижней сетки («до одного поражения», лист 32-1 ✳ 07.12.2026) верхняя — «Основная сетка», круги — от финала.
  const lower = matches.some((m) => m.section === 'lower');
  const title = (section: Section) => (section === 'upper' && !lower ? 'Основная сетка' : SECTION_TITLE[section]);
  const roundName = (section: Section, col: number, cols: number) =>
    section === 'upper' && !lower ? (ROUND_FROM_FINAL[cols - 1 - col] ?? `Круг ${col + 1}`) : `Круг ${col + 1}`;
  const heading = 'm-0 text-[13px] font-extrabold tracking-wide uppercase ' + (dark ? 'text-white' : 'text-neutral-900');
  return (
    <div className="flex w-max flex-col gap-10" data-testid="double-bracket">
      {layout.map((s) => (
        <section key={s.section} className="flex flex-col gap-3" data-testid="double-section" data-section={s.section}>
          {(!only || only.length > 1) && <h3 className={heading}>{title(s.section)}</h3>}
          {/* Встречи за места — блоками в ряд, у каждого своя полоса мест; деревья сетки — друг под другом. */}
          <div className={s.section === 'places' ? 'flex max-w-[1200px] flex-wrap gap-x-12 gap-y-6' : 'flex flex-col gap-6'}>
            {s.trees.map((tree) => (
              <div key={tree.cells[0].match.number} className="flex flex-col gap-2" data-testid="double-tree">
                {s.section === 'places' ? (
                  <p className={'m-0 h-5 text-[12px] font-bold ' + (dark ? 'text-white/70' : 'text-neutral-600')} data-testid="double-tree-places">
                    {bandText(tree.placeLo, tree.placeHi)}
                  </p>
                ) : (
                  <Rounds cols={tree.cols} name={(c) => roundName(s.section, c, tree.cols)} dark={dark} />
                )}
                <Tree tree={tree} dark={dark} bandOnCard={s.section !== 'places' || tree.cells.length > 1} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Шапка кругов над колонками дерева, как у сеток WTT и Challonge: «1/8 финала · 1/4 финала · Полуфинал · Финал». */
function Rounds({ cols, name, dark }: { cols: number; name: (col: number) => string; dark: boolean }) {
  return (
    <div className="flex" style={{ gap: GAP }} data-testid="double-rounds">
      {Array.from({ length: cols }, (_, c) => (
        <p
          key={c}
          className={'m-0 shrink-0 border-b pb-1.5 text-[11px] font-semibold tracking-wide uppercase ' + (dark ? 'border-white/15 text-white/55' : 'border-neutral-200 text-neutral-500')}
          style={{ width: CARD_W }}
          data-testid="double-round"
        >
          {name(c)}
        </p>
      ))}
    </div>
  );
}

function Tree({ tree, dark, bandOnCard }: { tree: SectionTree<BracketPerson>; dark: boolean; bandOnCard: boolean }) {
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
              className={dark ? 'stroke-white/25' : 'stroke-neutral-300'}
              strokeWidth={1.5}
            />
          );
        })}
      </svg>
      {tree.cells.map((c) => {
        const p = pos.get(c.match.number)!;
        return (
          <div key={c.match.number} className="absolute" style={{ left: p.x, top: p.top, width: CARD_W }}>
            <Card m={c.match} dark={dark} band={bandOnCard} />
          </div>
        );
      })}
    </div>
  );
}

function Card({ m, dark, band }: { m: SectionMatch<BracketPerson>; dark: boolean; band: boolean }) {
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
        {band && <span className="ml-auto shrink-0">{placesText(m)}</span>}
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
  // Пара — фамилиями с инициалами: два полных имени в клетку не входят.
  const name = p ? (p.members ? shortName(p.name) : p.name) : fromText(side.from);
  const tone = dark
    ? !p ? 'text-white/35' : won ? 'font-semibold text-white' : lost ? 'text-white/45' : 'text-white/85'
    : !p ? 'font-semibold text-neutral-400' : lost ? 'text-neutral-500' : 'text-neutral-900';
  return (
    <div
      className={'flex h-[34px] items-center gap-2 px-2.5 text-[13px] ' + (dark ? 'border-l-2 ' + (won ? 'border-l-brand-500' : 'border-l-transparent') : 'bg-white')}
      data-testid="double-row"
      data-won={won ? 'true' : 'false'}
    >
      {/* Без снимка — лицо фигуры-заглушки на белом градиенте, как `PersonAvatar` в таблицах ✳ (07.12.2026). */}
      {!dark && p && (p.members ? (
        <PeopleStack people={p.members} max={3} size="xs" />
      ) : p.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.avatar} alt="" className="size-6 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="block size-6 shrink-0 overflow-hidden rounded-full bg-[linear-gradient(180deg,var(--card),var(--color-neutral-100))] ring-1 ring-neutral-200" data-testid="double-avatar-placeholder">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={placeholderFigure(p.id, p.sex)} alt="" className="size-full origin-top scale-[1.2] object-cover object-top" />
        </span>
      ))}
      <span className={'min-w-0 flex-1 truncate ' + tone}>{name}</span>
      <span className={'w-4 shrink-0 text-right tabular-nums ' + (won ? (dark ? 'font-semibold text-brand-400' : 'font-bold text-red-600') : dark ? 'text-white/50' : 'text-neutral-400')}>
        {score ?? ''}
      </span>
    </div>
  );
}
