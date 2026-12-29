'use client';

/* «Лига» кабинета судьи ✳ (19.11.2026, LEAGUE.md «Расписание тура»): встречи
   Евразийской лиги, на которые его посадили судьёй стола, — из отправленных
   расписаний туров. Карточка тура ведёт на «Мой стол» ✳ (30.12.2026).

   ✳ (30.11.2026, LEAGUE.md «Протокол тура») Если он главный судья туров —
   сверху их список; строка открывает тур (`RefereeChiefTourView`): встречи,
   счёт и «Закрыть протокол». */

import { Chip, Spinner } from '@heroui/react';
import { useRouter } from 'next/navigation';

import { fetchMyLeague, TOUR_PROTOCOL_LABEL, useLoad, type ChiefTour } from '@/entities/league';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { ParticipantSchedule } from '@/widgets/league';

import { RefereeShell } from './RefereeShell';

const CHIEF_COLUMNS: DataColumn<ChiefTour>[] = [
  { id: 'date', label: 'Дата', sortValue: (t) => t.startsOn, render: (t) => (t.startsOn ? t.startsOn.split('-').reverse().join('.') : '—') },
  {
    id: 'tour',
    label: 'Тур',
    rowHeader: true,
    sortValue: (t) => t.number,
    render: (t) => <span className="font-medium">{'Тур ' + t.number + (t.city ? ' · ' + t.city : '')}</span>,
  },
  { id: 'league', label: 'Лига', sortValue: (t) => t.divisionName, render: (t) => t.divisionName },
  { id: 'season', label: 'Сезон', sortValue: (t) => t.seasonName, render: (t) => t.seasonName },
  {
    id: 'state',
    label: 'Протокол',
    sortValue: (t) => t.state,
    render: (t) => (
      <Chip size="sm" variant="soft" data-testid="referee-chief-tour-state" data-state={t.state}>
        {TOUR_PROTOCOL_LABEL[t.state]}
      </Chip>
    ),
  },
];

export function RefereeLeagueView() {
  const router = useRouter();
  const my = useLoad(fetchMyLeague, 'my');
  return (
    <RefereeShell active="Лига" bleed>
      {my.error ? (
        <p className="p-6 text-[13px] text-red-600">{my.error}</p>
      ) : !my.data ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-auto [&>*]:shrink-0">
          {my.data.chiefTours.length > 0 && (
            <>
              <h2 className="m-0 px-6 pt-5 text-[15px] font-semibold">Главный судья</h2>
              <DataTable
                ariaLabel="Туры, где вы главный судья"
                testId="referee-chief-tours"
                rows={my.data.chiefTours}
                columns={CHIEF_COLUMNS}
                getId={(t) => t.id}
                defaultSort={{ column: 'date', direction: 'ascending' }}
                onRowAction={(t) => router.push(`/referee/league/tours/${t.id}/matches`)}
                rowProps={(t) => ({ 'data-testid': 'referee-chief-tour', 'data-tour': t.id })}
              />
              <h2 className="m-0 px-6 pt-5 text-[15px] font-semibold">Встречи</h2>
            </>
          )}
          <ParticipantSchedule matches={my.data.judging} testId="referee-league" empty="Назначений на встречи Лиги нет" onOpenTour={(id) => router.push(`/referee/league/tours/${id}/my-table`)} />
        </div>
      )}
    </RefereeShell>
  );
}
