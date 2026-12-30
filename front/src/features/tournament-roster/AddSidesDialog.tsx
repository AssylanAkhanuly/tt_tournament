'use client';

/* «Добавить» у парного и командного турнира ✳ (30.12.2026): пары или команды из учёток, сколько нужно за один раз. */

import { Button, Modal, useOverlayState } from '@heroui/react';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';

import { addSide, DISCIPLINE_SIDES, fetchCandidates, NO_SIDES, SidesBuilder, sidesOf } from '@/entities/tournament';
import type { Discipline } from '@/shared/lib/side';
import { ModalSheet } from '@/shared/ui/ModalSheet';

export function AddSidesDialog({ tournamentId, discipline, onAdded }: { tournamentId: string; discipline: Discipline; onAdded: () => void }) {
  const [value, setValue] = useState(NO_SIDES);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = useOverlayState({
    onOpenChange: (open) => {
      if (open) return;
      setValue(NO_SIDES);
      setError(null);
    },
  });
  const ready = sidesOf(discipline, value);

  async function submit() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    // Добавленные уходят из окна сразу: отказ на третьей не заставит собирать первые две заново.
    let left = ready;
    try {
      for (const s of ready) {
        await addSide(tournamentId, s.title, s.athletes.map((a) => a.id));
        left = left.slice(1);
      }
      state.close();
    } catch (e) {
      setError((e as Error).message);
      setValue({ done: left.slice(0, -1), draft: left[left.length - 1] });
    } finally {
      onAdded();
      setBusy(false);
    }
  }

  return (
    <Modal state={state}>
      <Button variant="primary" size="sm" className="rounded-xl" data-testid="roster-add-side">
        <UserPlus size={16} /> Добавить
      </Button>
      <ModalSheet size="md" className="rounded-xl" testId="roster-dialog" tall>
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">Добавить {DISCIPLINE_SIDES[discipline].toLowerCase()}</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-3">
          <SidesBuilder discipline={discipline} value={value} onChange={setValue} find={(q) => fetchCandidates(tournamentId, 'player', q)} details={(p) => p.email ?? ''} />
          {error && <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="roster-error">{error}</p>}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={state.close}>Отмена</Button>
          <Button variant="primary" className="rounded-xl" isDisabled={!ready || busy} onPress={() => void submit()} data-testid="roster-submit">
            {ready && ready.length > 1 ? `Добавить (${ready.length})` : 'Добавить'}
          </Button>
        </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}
