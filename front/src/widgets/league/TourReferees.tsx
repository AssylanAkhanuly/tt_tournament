'use client';

/* «Судьи» тура Лиги ✳ (19.11.2026, LEAGUE.md «Расписание тура») — судьи стола,
   из которых «Сформировать» сажает судью на каждую встречу, как коллегия
   турнира. Кандидаты — учётки с ролью «судья», кроме игроков составов этого
   сезона (их отсекает сервер). Убрать судью — его встречи в черновике
   остаются без судьи до правки или нового «Сформировать». После отправки
   расписания судей не меняют. Над таблицей — главный судья тура ✳ (30.11.2026,
   LEAGUE.md «Протокол тура»): назначает федерация, пока протокол не закрыт;
   кандидаты — те же «судьи, не игроки сезона». HeroUI + Tailwind. */

import { Button, ListBox, Modal, SearchField, Spinner, useOverlayState } from '@heroui/react';
import { Gavel, Plus, UserMinus, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import {
  addTourReferee,
  fetchChiefCandidates,
  fetchTourRefereeCandidates,
  removeTourReferee,
  setTourChief,
  type TourDetail,
} from '@/entities/league';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { PageCorner } from '@/widgets/app-shell';

import { TourSettings } from './TourSettings';

type Ref = { id: string; name: string };

/** Выбор судьи из кандидатов сервера: поиск по имени, щелчок — назначить. */
function PickReferee({
  title,
  trigger,
  testId,
  ids,
  closeOnPick,
  search,
  onPick,
}: {
  title: string;
  trigger: ReactNode;
  testId: string;
  /** Начало `data-testid` поиска и строк кандидатов. */
  ids: string;
  closeOnPick?: boolean;
  search: (q: string) => Promise<Ref[]>;
  onPick: (id: string) => Promise<unknown>;
}) {
  const state = useOverlayState();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Ref[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!state.isOpen) return;
    let live = true;
    const t = setTimeout(() => {
      search(q)
        .then((list) => live && setFound(list))
        .catch(() => live && setFound([]));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [state.isOpen, search, q]);

  async function pick(id: string) {
    setError(null);
    try {
      await onPick(id);
      setFound((list) => (list ?? []).filter((r) => r.id !== id));
      if (closeOnPick) state.close();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Modal state={state}>
      {trigger}
      <ModalSheet size="sm" testId={testId}>
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">{title}</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-3">
          <SearchField aria-label="Поиск судей" value={q} onChange={setQ}>
            <SearchField.Group className="rounded-xl">
              <SearchField.SearchIcon />
              <SearchField.Input placeholder="Фамилия или имя" data-testid={ids + '-search'} />
              <SearchField.ClearButton />
            </SearchField.Group>
          </SearchField>
          <div className="max-h-72 overflow-y-auto">
            {!found ? (
              <Spinner className="mx-auto my-4 block" />
            ) : (
              <ListBox
                aria-label="Кандидаты в судьи"
                renderEmptyState={() => <p className="py-4 text-center text-[13px] text-neutral-500">Никого не найдено</p>}
                onAction={(id) => void pick(String(id))}
              >
                {found.map((r) => (
                  <ListBox.Item key={r.id} id={r.id} textValue={r.name} className="rounded-xl" data-testid={ids + '-candidate'} data-name={r.name}>
                    <span className="flex items-center gap-2">
                      <UserPlus size={15} className="text-brand-600" />
                      {r.name}
                    </span>
                  </ListBox.Item>
                ))}
              </ListBox>
            )}
          </div>
          {error && <p className="text-[13px] text-red-600">{error}</p>}
        </Modal.Body>
      </ModalSheet>
    </Modal>
  );
}

/** Главный судья тура: имя и — федерации, пока протокол не закрыт, — выбор. */
function ChiefReferee({ tour, onChanged }: { tour: TourDetail; onChanged: () => void }) {
  const { chief, canAssign } = tour.protocol;
  const search = useCallback((q: string) => fetchChiefCandidates(tour.id, q), [tour.id]);
  const label = (
    <>
      <Gavel size={15} /> {chief ? chief.name : 'Главный судья'}
    </>
  );
  if (!canAssign) {
    return chief ? (
      <span className="flex items-center gap-1.5 text-[13px] font-medium" data-testid="tour-chief" data-name={chief.name}>
        {label}
      </span>
    ) : null;
  }
  return (
    <PickReferee
      title="Главный судья тура"
      testId="tour-chief-pick"
      ids="tour-chief"
      closeOnPick
      search={search}
      onPick={async (id) => {
        await setTourChief(tour.id, id);
        onChanged();
      }}
      trigger={
        <Button variant="outline" size="sm" className="rounded-xl" data-testid="tour-chief" data-name={chief?.name ?? ''}>
          {label}
        </Button>
      }
    />
  );
}

export function TourReferees({ tour, onChanged }: { tour: TourDetail; onChanged: () => void }) {
  const { referees, canEdit, noTableReferees } = tour.schedule;
  const [error, setError] = useState<string | null>(null);
  const load = (r: Ref) => tour.matches.filter((m) => m.referee?.id === r.id).length;
  const searchTable = useCallback((q: string) => fetchTourRefereeCandidates(tour.id, q), [tour.id]);

  async function remove(id: string) {
    setError(null);
    try {
      await removeTourReferee(tour.id, id);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const columns: DataColumn<Ref>[] = [
    { id: 'name', label: 'Судья стола', rowHeader: true, sortValue: (r) => r.name, render: (r) => <span className="font-medium">{r.name}</span> },
    { id: 'load', label: 'Встреч', align: 'right', sortValue: load, render: load },
    {
      id: 'remove',
      label: '',
      sortable: false,
      align: 'right',
      render: (r) =>
        canEdit ? (
          <Button
            isIconOnly
            size="sm"
            variant="ghost"
            aria-label="Убрать из тура"
            className="rounded-xl text-red-600"
            onPress={() => void remove(r.id)}
            data-testid="tour-referee-remove"
          >
            <UserMinus size={16} />
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      {canEdit && (
        <PageCorner>
          <TourSettings tour={tour} onChanged={onChanged} />
        </PageCorner>
      )}
    <DataTable
      ariaLabel="Судьи стола тура"
      testId="tour-referees"
      rows={referees}
      columns={columns}
      getId={(r) => r.id}
      empty={noTableReferees ? 'Без судей стола' : 'Судей стола нет'}
      actions={
        <>
          {error && <span className="text-[13px] text-red-600">{error}</span>}
          <ChiefReferee tour={tour} onChanged={onChanged} />
          {canEdit && !noTableReferees && (
            <PickReferee
              title="Судья стола"
              testId="tour-referee-add"
              ids="tour-referee"
              search={searchTable}
              onPick={async (id) => {
                await addTourReferee(tour.id, id);
                onChanged();
              }}
              trigger={
                <Button variant="primary" size="sm" className="rounded-xl" data-testid="tour-referee-add-open">
                  <Plus size={16} /> Добавить
                </Button>
              }
            />
          )}
        </>
      }
      rowProps={(r) => ({ 'data-testid': 'tour-referee-row', 'data-name': r.name })}
    />
    </>
  );
}
