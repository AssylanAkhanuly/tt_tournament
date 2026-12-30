'use client';

/* Правка разрядов турнира ✳ (30.12.2026) — из списка разрядов в левом верхнем углу, пункт «Добавить разряд»: те же карточки, что при заведении. Разряд с
   заявками сервер убрать не даст — причина в окне. */

import { Button, Modal } from '@heroui/react';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { EventPicker, saveEvents, type TournamentSummary } from '@/entities/tournament';
import { eventKey } from '@/shared/lib/events';
import { ModalSheet } from '@/shared/ui/ModalSheet';

type Props = { t: Pick<TournamentSummary, 'id' | 'events'>; onSaved: () => void };

export function EventsDialog({ t, onSaved, isOpen, onOpenChange }: Props & { isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <ModalSheet isOpen={isOpen} onOpenChange={onOpenChange} size="lg" className="rounded-xl sm:max-w-[min(64rem,calc(100vw-2rem))]" testId="events-dialog">
      <Body t={t} onClose={() => onOpenChange(false)} onSaved={onSaved} />
    </ModalSheet>
  );
}

function Body({ t, onClose, onSaved }: Props & { onClose: () => void }) {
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
