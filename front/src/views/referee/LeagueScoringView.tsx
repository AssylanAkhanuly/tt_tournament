'use client';

/* Счёт встречи Лиги со стола ✳ (30.12.2026, LEAGUE.md «Счёт со стола»): расстановки → личные встречи по партиям на том же табло,
   что у турнира (`ScoreBoard`) → «Подтвердить результат». Полоса сверху — личные встречи по порядку: сыгранную открывают и
   правят, пока результат не подтверждён; дальше табло только показывает. */

import { Button, Spinner, toast } from '@heroui/react';
import { ChevronLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { fetchTeamMatch, scoreTeamMatch, type LiveAction, type TeamMatchDetail } from '@/entities/league';
import { useLoad } from '@/shared/lib/useLoad';

import { RefereeShell } from './RefereeShell';
import { TeamBoard, TeamStart, type TeamBoardMatch } from './TeamBoard';

const board = (m: TeamMatchDetail): TeamBoardMatch => ({ ...m, key: 'league-' + m.id, finished: m.status === 'finished' });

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
        return board(d);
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
            <TeamBoard m={board(m)} act={act} home={home} />
          ) : m.canLive ? (
            <TeamStart m={board(m)} act={act} />
          ) : (
            <p className="m-auto text-[14px] text-neutral-600">Счёт этой встречи ведёт назначенный судья</p>
          )}
        </div>
      )}
    </RefereeShell>
  );
}
