'use client';

/* Состав на тур ✳ (29.12.2026; Положение ЕЛНТ п. 3.3.7): в каждом туре команда отмечает от трёх до пяти игроков своего состава.
   До дня тура — сама, потом — Лига (решает сервер, `canEdit`). Таблица туров, отмеченные — стопкой фото; строка открывает окно
   с составом (просьба владельца продукта), отдельной кнопки нет. HeroUI + Tailwind. */

import { Modal } from '@heroui/react';
import { useState } from 'react';

import { birthOf, setTourSquad, type TeamCard, type TeamPlayer, type TeamTour } from '@/entities/league';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { FormDialog } from '@/shared/ui/FormDialog';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { PeopleList } from '@/shared/ui/PeopleList';
import { PeopleStack } from '@/shared/ui/PeopleStack';
import { PersonName } from '@/shared/ui/PersonName';

import { Empty } from './parts';

const details = (m: TeamPlayer) => [birthOf(m.birthDate), m.region, m.rank].filter(Boolean).join(' · ');
const place = (t: TeamTour) => [t.city, birthOf(t.startsOn)].filter(Boolean).join(' · ');
const marked = (team: TeamCard, t: TeamTour) => team.members.filter((m) => t.playerIds.includes(m.id));

function PickDialog({ team, tour, onClose, onChanged }: { team: TeamCard; tour: TeamTour; onClose: () => void; onChanged: () => void }) {
  const [picked, setPicked] = useState(() => new Set(tour.playerIds));
  const { tourMin, tourMax } = team.limits;
  return (
    <FormDialog
      title={`Тур ${tour.number} · ${picked.size} из ${tourMax}`}
      submit="Сохранить"
      size="md"
      testId="tour-squad"
      ready={picked.size >= tourMin && picked.size <= tourMax}
      onClose={onClose}
      onSubmit={async () => {
        await setTourSquad(team.id, tour.id, [...picked]);
        onChanged();
      }}
    >
      <PeopleList label="Игроки тура" people={team.members} selected={picked} onChange={setPicked} details={details} full={picked.size >= tourMax} testId="tour-squad" />
    </FormDialog>
  );
}

/** Отметки закрыты — то же окно только посмотреть. */
function ViewDialog({ team, tour, onClose }: { team: TeamCard; tour: TeamTour; onClose: () => void }) {
  const people = marked(team, tour);
  return (
    <ModalSheet isOpen onOpenChange={(open) => !open && onClose()} size="md" testId="tour-squad-view">
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Тур {tour.number}</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="pb-6">
        {people.length ? (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {people.map((m) => (
              <li key={m.id}>
                <PersonName name={m.name} src={m.avatar} id={m.id} sex={m.sex ?? team.division.gender} sub={details(m)} />
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Игроки не отмечены</Empty>
        )}
      </Modal.Body>
    </ModalSheet>
  );
}

function Stack({ team, tour }: { team: TeamCard; tour: TeamTour }) {
  const people = marked(team, tour);
  if (!people.length) return <>—</>;
  return <PeopleStack people={people} sex={team.division.gender} testId="tour-squad-stack" />;
}

export function TeamTours({ team, onChanged }: { team: TeamCard; onChanged: () => void }) {
  const [open, setOpen] = useState<TeamTour | null>(null);
  const narrow = useNarrow();
  // На телефоне город и дата — под номером тура: отдельными колонками они не помещаются.
  const columns: DataColumn<TeamTour>[] = [
    {
      id: 'tour',
      label: 'Тур',
      rowHeader: true,
      sortValue: (t) => t.number,
      render: (t) => (
        <span className="block font-medium whitespace-nowrap">
          Тур {t.number}
          {narrow && <span className="block text-[12px] font-normal text-neutral-500">{place(t)}</span>}
        </span>
      ),
    },
    { id: 'city', label: 'Город', sortValue: (t) => t.city, render: (t) => t.city || '—' },
    { id: 'date', label: 'Дата', sortValue: (t) => t.startsOn, render: (t) => <span className="whitespace-nowrap">{birthOf(t.startsOn) || '—'}</span> },
    { id: 'players', label: 'Игроки', render: (t) => <Stack team={team} tour={t} /> },
  ];
  return (
    <>
      <DataTable
        ariaLabel="Туры"
        testId="team-tours"
        rows={team.tours}
        columns={narrow ? columns.filter((c) => c.id === 'tour' || c.id === 'players') : columns}
        getId={(t) => t.id}
        empty="Туров нет"
        defaultSort={{ column: 'tour', direction: 'ascending' }}
        onRowAction={setOpen}
        rowProps={(t) => ({ 'data-testid': 'team-tour', 'data-number': String(t.number) })}
      />
      {open && (open.canEdit ? <PickDialog team={team} tour={open} onClose={() => setOpen(null)} onChanged={onChanged} /> : <ViewDialog team={team} tour={open} onClose={() => setOpen(null)} />)}
    </>
  );
}
