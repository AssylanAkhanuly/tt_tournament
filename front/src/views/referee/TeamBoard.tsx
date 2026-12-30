'use client';

/* Командная встреча за столом ✳ (30.12.2026): расстановки (`TeamStart`), потом личные встречи по партиям на обычном табло
   (`TeamBoard`). Одна у тура Лиги и командного турнира — отличается только то, куда уходит запрос. */

import { Button } from '@heroui/react';
import { Play } from 'lucide-react';
import { useState } from 'react';

import type { LiveAction } from '@/entities/league';
import type { ScoringPlayer } from '@/entities/tournament';
import { shortName } from '@/shared/lib/name';
import { LineupFields } from '@/widgets/league';

import { Center, ScoreBoard, type BoardMatch } from './ScoreBoard';
import { ScoreStage, StageTab, type Pair } from './ScoreStage';

export type TeamBoardPerson = { id: string; name: string; avatar: string | null; region: string; sex: string | null };
export type TeamBoardMatch = {
  /** Свой у каждой встречи: по нему хранятся очки идущей партии. */
  key: string;
  teamA: { name: string };
  teamB: { name: string };
  squadA: TeamBoardPerson[];
  squadB: TeamBoardPerson[];
  lineupA: string[];
  lineupB: string[];
  /** Пары индексов расстановки: [0, 0] — A против X. */
  order: [number, number][];
  rules: { players: number; winsNeeded: number; gamesToWin: number };
  points: [number, number][][];
  rubbers: [number, number][];
  rubbersA: number;
  rubbersB: number;
  table: number | null;
  /** Лига дивизиона или группа и круг турнира — подпись на табло. */
  divisionName: string;
  finished: boolean;
  canLive: boolean;
};
type Act = (b: LiveAction) => Promise<TeamBoardMatch | null>;

const player = (p: TeamBoardPerson | undefined): ScoringPlayer => ({ id: p?.id ?? '', name: p?.name ?? '—', avatar: p?.avatar ?? null, region: p?.region ?? '', sex: (p?.sex as ScoringPlayer['sex']) ?? '', figure: null });

/** Личная встреча матчем для табло; номер в ключе — свой черновик очков у каждой. */
function rubberOf(m: TeamBoardMatch, i: number): BoardMatch {
  const [a, b] = m.order[i];
  const games = m.points[i] ?? [];
  const [score1, score2] = games.length || !m.rubbers[i] ? [games.filter(([x, y]) => x > y).length, games.filter(([x, y]) => x < y).length] : m.rubbers[i];
  return {
    id: `${m.key}-${i}`, gamesToWin: m.rules.gamesToWin, games, score1, score2,
    player1: player(m.squadA.find((p) => p.id === m.lineupA[a])), player2: player(m.squadB.find((p) => p.id === m.lineupB[b])),
  };
}

const solved = (m: TeamBoardMatch) => Math.max(m.rubbersA, m.rubbersB) >= m.rules.winsNeeded;
/** Личная встреча, которая сейчас на столе; у решённой командной — последняя сыгранная. */
const liveIndex = (m: TeamBoardMatch) => Math.max(0, m.rubbers.length - (solved(m) ? 1 : 0));

function Rubbers({ m, selected, onSelect }: { m: TeamBoardMatch; selected: number; onSelect: (i: number) => void }) {
  const last = liveIndex(m);
  return (
    <ol className="m-0 flex shrink-0 list-none gap-2 overflow-x-auto p-3 pb-0 [scrollbar-width:none] max-md:pl-18 md:px-6 md:pt-6" data-testid="league-rubbers">
      {m.order.map((_, i) => {
        const r = rubberOf(m, i);
        const on = i === selected;
        return (
          <li key={i} className="min-w-44 flex-1">
            <button
              type="button"
              disabled={i > last}
              aria-current={on || undefined}
              onClick={() => onSelect(i)}
              className={'flex w-full cursor-pointer items-center gap-3 rounded-2xl border bg-white px-4 py-2.5 text-left text-neutral-900 outline-none focus-visible:border-(--color-brand-600) disabled:cursor-default disabled:opacity-55 ' + (on ? 'border-(--color-brand-600)' : 'border-transparent hover:border-neutral-300')}
              data-testid="league-rubber"
              data-index={i}
            >
              <span className="min-w-0 flex-1 text-[12px] leading-snug">
                <span className="block truncate">{shortName(r.player1.name)}</span>
                <span className="block truncate">{shortName(r.player2.name)}</span>
              </span>
              {i <= last && (
                <span className="text-right text-[14px] leading-tight font-semibold tabular-nums">
                  <span className="block">{r.score1}</span>
                  <span className="block">{r.score2}</span>
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function TeamStart({ m, act }: { m: TeamBoardMatch; act: Act }) {
  const n = m.rules.players;
  const [a, setA] = useState<string[]>(() => Array(n).fill(''));
  const [b, setB] = useState<string[]>(() => Array(n).fill(''));
  return (
    <div className="glass m-auto flex w-full max-w-2xl flex-col gap-6 rounded-3xl p-6 max-md:p-4" data-testid="league-start">
      <LineupFields match={m} lineupA={a} lineupB={b} onA={setA} onB={setB} canEdit />
      <Button size="lg" className="h-14 w-full rounded-xl" isDisabled={[...a, ...b].some((v) => !v)} onPress={() => void act({ action: 'start', lineup_a: a, lineup_b: b })} data-testid="league-start-submit">
        <Play size={18} /> Начать встречу
      </Button>
    </div>
  );
}

export function TeamBoard({ m, act, home }: { m: TeamBoardMatch; act: Act; home: () => void }) {
  const [sel, setSel] = useState(() => liveIndex(m));
  const [game, setGame] = useState<number | null>(null);
  const r = rubberOf(m, sel);
  const title = `${m.teamA.name} ${m.rubbersA} : ${m.rubbersB} ${m.teamB.name}`;
  const caption = [m.table && `Стол ${m.table}`, m.divisionName, `личная встреча ${sel + 1}`].filter(Boolean).join(' · ');
  const select = (i: number) => {
    setSel(i);
    setGame(null);
  };
  const g = game ?? Math.max(0, r.games.length - 1);
  return (
    <div className="flex min-h-full w-full flex-col">
      <Rubbers m={m} selected={sel} onSelect={select} />
      <div className="min-h-0 flex-1">
        {m.finished || !m.canLive ? (
          <ScoreStage
            player1={r.player1}
            player2={r.player2}
            points={(r.games[g] as Pair | undefined) ?? [r.score1 ?? 0, r.score2 ?? 0]}
            center={<Center score={`${r.score1} : ${r.score2}`} testId="score-total" />}
            title={title}
            caption={caption}
            games={r.games}
            rows={r.games.length}
            live={null}
            draft={[0, 0]}
            selected={g}
            onSelect={setGame}
            tab={<StageTab onPress={home} testId="result-back">К моему столу</StageTab>}
          />
        ) : (
          <ScoreBoard
            key={sel}
            m={r}
            title={title}
            caption={caption}
            totalMode={false}
            doneLabel={solved(m) ? 'Подтвердить результат' : 'Следующая встреча'}
            act={async (body) => {
              if (body.action === 'submit') {
                if (solved(m)) await act({ action: 'submit' });
                else select(liveIndex(m));
                return null;
              }
              if (body.action !== 'game' && body.action !== 'set_game') return null;
              const fresh = await act({ action: 'game', rubber: sel, index: body.action === 'game' ? r.games.length : body.index, a: body.a, b: body.b });
              return fresh && rubberOf(fresh, sel);
            }}
          />
        )}
      </div>
    </div>
  );
}
