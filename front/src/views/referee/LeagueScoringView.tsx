'use client';

/* Счёт встречи Лиги со стола ✳ (30.12.2026, LEAGUE.md «Счёт со стола»): расстановки → личные встречи по партиям на том же табло,
   что у турнира (`ScoreBoard`) → «Подтвердить результат». Полоса сверху — личные встречи по порядку: сыгранную открывают и
   правят, пока результат не подтверждён; дальше табло только показывает. */

import { Button, Spinner, toast } from '@heroui/react';
import { ChevronLeft, Play } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { fetchTeamMatch, scoreTeamMatch, type LeaguePerson, type LiveAction, type TeamMatchDetail } from '@/entities/league';
import type { ScoringPlayer } from '@/entities/tournament';
import { shortName } from '@/shared/lib/name';
import { useLoad } from '@/shared/lib/useLoad';
import { LineupFields } from '@/widgets/league';

import { ScoreStage, StageTab, type Pair } from './ScoreStage';
import { RefereeShell } from './RefereeShell';
import { Center, ScoreBoard, type BoardMatch } from './TableViews';

const player = (p: LeaguePerson | undefined): ScoringPlayer => ({ id: p?.id ?? '', name: p?.name ?? '—', avatar: p?.avatar ?? null, region: p?.region ?? '', sex: (p?.sex as ScoringPlayer['sex']) ?? '', figure: null });

/** Личная встреча матчем для табло; номер в ключе — свой черновик очков у каждой. */
function rubberOf(m: TeamMatchDetail, i: number): BoardMatch {
  const [a, b] = m.order[i];
  const games = m.points[i] ?? [];
  const [score1, score2] = games.length || !m.rubbers[i] ? [games.filter(([x, y]) => x > y).length, games.filter(([x, y]) => x < y).length] : m.rubbers[i];
  return {
    id: `league-${m.id}-${i}`, gamesToWin: m.rules.gamesToWin, games, score1, score2,
    player1: player(m.squadA.find((p) => p.id === m.lineupA[a])), player2: player(m.squadB.find((p) => p.id === m.lineupB[b])),
  };
}

const solved = (m: TeamMatchDetail) => Math.max(m.rubbersA, m.rubbersB) >= m.rules.winsNeeded;
/** Личная встреча, которая сейчас на столе; у решённой командной — последняя сыгранная. */
const liveIndex = (m: TeamMatchDetail) => Math.max(0, m.rubbers.length - (solved(m) ? 1 : 0));

function Rubbers({ m, selected, onSelect }: { m: TeamMatchDetail; selected: number; onSelect: (i: number) => void }) {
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

function Start({ m, act }: { m: TeamMatchDetail; act: (b: LiveAction) => Promise<TeamMatchDetail | null> }) {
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

function Board({ m, act, home }: { m: TeamMatchDetail; act: (b: LiveAction) => Promise<TeamMatchDetail | null>; home: () => void }) {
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
        {m.status === 'finished' || !m.canLive ? (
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

export function LeagueScoringView({ matchId }: { matchId: string }) {
  const router = useRouter();
  const loaded = useLoad(() => fetchTeamMatch(Number(matchId)), `league-match:${matchId}`);
  const [fresh, setFresh] = useState<TeamMatchDetail | null>(null);
  const m = fresh ?? loaded.data;
  const tour = m ? `/referee/league/tours/${m.tour.id}` : '/referee/league';
  const home = () => router.push(m ? tour + '/my-table' : tour);
  const act = (body: LiveAction) =>
    scoreTeamMatch(Number(matchId), body).then(
      (d) => {
        setFresh(d);
        return d;
      },
      (e: Error) => {
        toast.danger(e.message);
        return null;
      },
    );
  const tabs = [['Мой стол', 'my-table'], ['Встречи', 'matches'], ['Расписание', 'schedule'], ['Столы', 'tables']].map(([label, s]) => ({ label, href: `${tour}/${s}` }));
  return (
    <RefereeShell active="Календарь" bleed phoneBare sections={m ? tabs : []} section="Мой стол">
      {loaded.error ? (
        <p className="p-6 text-[13px] text-red-600">{loaded.error}</p>
      ) : !m ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <div className="relative flex h-full min-h-0 w-full flex-col overflow-y-auto" data-testid="league-scoring" data-status={m.status}>
          <Button isIconOnly variant="tertiary" aria-label="Мой стол" className="absolute top-4 left-4 z-30 size-10 rounded-full bg-white/90 text-brand-900 shadow-md md:hidden" onPress={home} data-testid="score-back">
            <ChevronLeft size={20} />
          </Button>
          {m.status !== 'pending' ? (
            <Board m={m} act={act} home={home} />
          ) : m.canLive ? (
            <Start m={m} act={act} />
          ) : (
            <p className="m-auto text-[14px] text-neutral-600">Счёт этой встречи ведёт назначенный судья</p>
          )}
        </div>
      )}
    </RefereeShell>
  );
}
