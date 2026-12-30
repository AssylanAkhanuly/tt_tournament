'use client';

/* Правка разрядов турнира ✳ (30.12.2026) — из строки «Разряд» в «Сведениях»: те же карточки, что при заведении. Разряд с
   заявками сервер убрать не даст — причина в окне. */

import { Button, Modal, useOverlayState } from '@heroui/react';
import { Pencil } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { EventPicker, saveEvents, type TournamentSummary } from '@/entities/tournament';
import { eventKey } from '@/shared/lib/events';
import { ModalSheet } from '@/shared/ui/ModalSheet';

export function EventsDialog({ t, onSaved }: { t: TournamentSummary; onSaved: () => void }) {
  const state = useOverlayState();
  return (
    <Modal state={state}>
      <Button isIconOnly size="sm" variant="ghost" aria-label="Изменить разряды" className="rounded-xl" data-testid="events-edit">
        <Pencil size={15} />
      </Button>
      <ModalSheet size="lg" className="rounded-xl sm:max-w-[min(64rem,calc(100vw-2rem))]" testId="events-dialog">
        <Body t={t} onClose={state.close} onSaved={onSaved} />
      </ModalSheet>
    </Modal>
  );
}

function Body({ t, onClose, onSaved }: { t: TournamentSummary; onClose: () => void; onSaved: () => void }) {
  const router = useRouter();
  const path = usePathname();
  const now = t.events.map(({ discipline, sex }) => ({ discipline, sex }));
  const [value, setValue] = useState(now);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const same = value.map(eventKey).join() === now.map(eventKey).join();

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const saved = await saveEvents(t.id, value);
      onClose();
      // Открытый разряд убран — открываем главный.
      if (saved.id !== t.id) router.replace(path.replace(t.id, saved.id));
      else onSaved();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Разряды</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-4 pt-3">
        <EventPicker value={value} onChange={(v) => { setValue(v); setError(null); }} />
        {error && <p role="alert" className="m-0 text-[13px] text-red-600" data-testid="events-error">{error}</p>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" className="rounded-xl" onPress={onClose}>Отмена</Button>
        <Button variant="primary" className="rounded-xl" isDisabled={!value.length || same || busy} onPress={() => void save()} data-testid="events-save">Сохранить</Button>
      </Modal.Footer>
    </>
  );
}
