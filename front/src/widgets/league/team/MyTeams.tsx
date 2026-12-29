'use client';

/* «Лига» спортсмена ✳ (29.12.2026, LEAGUE.md «Игрок»): команды, в составе которых он заявлен, отметка на каждый тур и встречи
   команды. Только смотреть: состав ведут представитель и тренер. HeroUI + Tailwind. */

import { Chip } from '@heroui/react';

import { birthOf, fetchMyLeague, useLoad } from '@/entities/league';
import { Loading } from '@/shared/ui/Loading';
import { Panel } from '@/shared/ui/StatTile';

import { ParticipantSchedule } from '../ParticipantSchedule';
import { Empty, Fault, TeamStatusChip } from './parts';

export function MyTeams() {
  const my = useLoad(fetchMyLeague, 'my');
  if (my.error) return <Fault text={my.error} />;
  if (!my.data) return <Loading />;
  const { played, matches } = my.data;
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-6 max-md:p-3 max-md:pb-24" data-testid="my-teams">
      {!played.length && (
        <Panel title="Мои команды">
          <Empty>В составе команд вас нет</Empty>
        </Panel>
      )}
      {played.map((t) => (
        <Panel key={t.id} testId="my-team" title={`${t.name} · ${t.divisionName} · ${t.seasonName}`} actions={<TeamStatusChip status={t.status} />}>
          {t.tours.length ? (
            <ul className="m-0 list-none divide-y divide-neutral-200 p-0">
              {t.tours.map((v) => (
                <li key={v.id} className="flex items-center gap-3 px-4 py-3 text-[14px]" data-testid="my-team-tour">
                  <span className="min-w-0 flex-1 truncate">{[`Тур ${v.number}`, v.city, birthOf(v.startsOn)].filter(Boolean).join(' · ')}</span>
                  <Chip size="sm" variant="soft" color={v.marked ? 'success' : 'default'}>
                    {v.marked === null ? 'Состав не отмечен' : v.marked ? 'В составе' : 'Не в составе'}
                  </Chip>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Туров нет</Empty>
          )}
        </Panel>
      ))}
      {matches.length > 0 && <ParticipantSchedule matches={matches} testId="player-league" empty="Расписания пока нет" />}
    </div>
  );
}
