'use client';

/* Встреча командного турнира за столом ✳ (30.12.2026): как у тура Лиги (`TeamBoard`), своя ручка — `…/group-matches/<id>/team/`.
   `total` — чем показать встречу, внесённую одним итогом: личных встреч у неё нет. */

import { Spinner, toast } from '@heroui/react';
import { useState, type ReactNode } from 'react';

import { fetchTeamScoring, scoreTeam, type TeamScoring } from '@/entities/tournament';
import { useLoad } from '@/shared/lib/useLoad';

import { TeamBoard, TeamStart, type TeamBoardMatch } from './TeamBoard';

const board = (m: TeamScoring): TeamBoardMatch => ({
  ...m,
  key: 'tournament-' + m.id,
  divisionName: [m.group.length > 2 ? m.group : 'Группа ' + m.group, m.round && 'круг ' + m.round].filter(Boolean).join(' · '),
});

export function TeamMatchScoring({ tournamentId, matchId, home, total }: { tournamentId: string; matchId: string; home: () => void; total: ReactNode }) {
  const loaded = useLoad(() => fetchTeamScoring(tournamentId, matchId), `team:${tournamentId}:${matchId}`);
  const [fresh, setFresh] = useState<TeamScoring | null>(null);
  const m = fresh ?? loaded.data;
  if (loaded.error) return <p className="p-6 text-[13px] text-red-600">{loaded.error}</p>;
  if (!m) return <Spinner className="m-auto self-center" />;
  const act: Parameters<typeof TeamBoard>[0]['act'] = (body) =>
    scoreTeam(tournamentId, matchId, body).then(
      (d) => {
        setFresh(d);
        return board(d);
      },
      (e: Error) => {
        toast.danger(e.message);
        return null;
      },
    );
  if (m.started) return <TeamBoard m={board(m)} act={act} home={home} />;
  if (m.finished) return total;
  return m.canLive ? <TeamStart m={board(m)} act={act} /> : <p className="m-auto text-[14px] text-neutral-600">Счёт этой встречи ведёт назначенный судья</p>;
}
