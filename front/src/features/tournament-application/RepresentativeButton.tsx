'use client';

/* «Представитель» ✳ (30.12.2026, просьба федерации: пары и команды заявляет старший тренер или тренер, который едет с командой):
   старший тренер региона назначает его на этот турнир — кнопкой с фото и именем в полосе внизу; окно — список тренеров с
   поиском, один на регион; снять — снять отметку. */

import { Button, Modal, SearchField, Spinner, toast } from '@heroui/react';
import { UserRoundPlus } from 'lucide-react';
import { useEffect, useState } from 'react';

import { findRepresentatives, setRepresentative, useRepresentative, type RepresentativePerson } from '@/entities/tournament';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { PeopleList } from '@/shared/ui/PeopleList';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

export function RepresentativeButton({ tournamentId }: { tournamentId: string }) {
  const now = useRepresentative(tournamentId);
  const [open, setOpen] = useState(false);
  if (!now.data) return null;
  const who = now.data.representative;
  return (
    <>
      <Button variant="tertiary" className="rounded-xl max-md:h-12 max-md:w-full max-md:rounded-2xl" onPress={() => setOpen(true)} data-testid="representative-open" data-person={who?.name}>
        {who ? <PersonAvatar name={who.name} src={who.avatar} id={who.id} /> : <UserRoundPlus size={16} />}
        {who ? `Представитель: ${who.name}` : 'Назначить представителя'}
      </Button>
      {open && <Dialog id={tournamentId} who={who} onClose={() => setOpen(false)} onSaved={now.reload} />}
    </>
  );
}

function Dialog({ id, who, onClose, onSaved }: { id: string; who: RepresentativePerson | null; onClose: () => void; onSaved: () => void }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<RepresentativePerson[] | null>(null);
  const [picked, setPicked] = useState(who);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      findRepresentatives(id, q).then((list) => live && setFound(list), (e: Error) => live && (setFound([]), setError(e.message)));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [id, q]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await setRepresentative(id, picked?.id ?? null);
      toast.success(picked ? 'Представитель назначен' : 'Представитель снят');
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  // Отмеченный — всегда в списке, первым: поиск его не прячет.
  const people = [...(picked ? [picked] : []), ...(found ?? []).filter((p) => p.id !== picked?.id)];
  return (
    <ModalSheet isOpen onOpenChange={(o) => !o && onClose()} size="md" testId="representative" tall>
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Представитель</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-3 pt-3">
        <SearchField aria-label="Поиск тренеров" value={q} onChange={setQ}>
          <SearchField.Group className="rounded-xl">
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Фамилия или имя" data-testid="representative-search" />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        <div className="h-72 overflow-y-auto max-md:h-auto max-md:min-h-0 max-md:flex-1">
          {!found ? <Spinner className="mx-auto my-6 block" /> : (
            <PeopleList
              label="Тренеры"
              people={people}
              selected={new Set(picked ? [picked.id] : [])}
              // Представитель один: новая отметка снимает прежнюю.
              onChange={(ids) => setPicked(people.find((p) => ids.has(p.id) && p.id !== picked?.id) ?? (picked && ids.has(picked.id) ? picked : null))}
              details={() => ''}
              testId="representative"
            />
          )}
        </div>
        {error && <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="representative-error">{error}</p>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" className="rounded-xl" onPress={onClose}>Отмена</Button>
        <Button variant="primary" className="rounded-xl" isDisabled={busy || picked?.id === who?.id} onPress={() => void save()} data-testid="representative-save">Сохранить</Button>
      </Modal.Footer>
    </ModalSheet>
  );
}
