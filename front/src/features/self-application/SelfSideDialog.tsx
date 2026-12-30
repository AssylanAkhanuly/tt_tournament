'use client';

/* «Подать заявку» в парный или командный турнир ✳ (30.12.2026, TZ.md §5: заявку подаёт сама пара): выбрать напарника, у
   команды — название и игроков. Себя выбирать не надо. Отказ — причины сервера в окне. */

import { Button, Modal, toast, useOverlayState } from '@heroui/react';
import { useState } from 'react';

import { num2 } from '@/entities/rating/lib/format';
import { ApplicationRefused, fetchApplicationCandidates, NO_SIDES, SidesBuilder, sidesOf, submitSides } from '@/entities/tournament';
import type { Discipline } from '@/shared/lib/side';
import { ModalSheet } from '@/shared/ui/ModalSheet';

export function SelfSideDialog({ tournamentId, userId, discipline, onDone }: { tournamentId: string; userId: string; discipline: Discipline; onDone: () => void }) {
  const [value, setValue] = useState(NO_SIDES);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<Error | null>(null);
  const state = useOverlayState({
    onOpenChange: (open) => {
      if (open) return;
      setValue(NO_SIDES);
      setRefusal(null);
    },
  });
  const side = sidesOf(discipline, value, true)?.[0];
  const errors = refusal instanceof ApplicationRefused ? refusal.errors : [];
  // Причина у напарника подписана под ним; своя и общая — под списком.
  const reasons = new Map(errors.filter((e) => e.athleteId && e.athleteId !== userId).map((e) => [e.athleteId!, e.detail]));
  const common = errors.filter((e) => !e.athleteId || e.athleteId === userId).map((e) => e.detail);

  async function submit() {
    if (!side) return;
    setBusy(true);
    setRefusal(null);
    try {
      await submitSides(tournamentId, 'self', [{ title: side.title, athleteIds: [userId, ...side.athletes.map((a) => a.id)] }]);
      toast.success('Заявка подана');
      state.close();
      onDone();
    } catch (e) {
      setRefusal(e as Error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal state={state}>
      <Button variant="primary" className="rounded-xl max-md:h-12 max-md:w-full max-md:rounded-2xl max-md:text-[15px]" data-testid="self-apply">
        Подать заявку
      </Button>
      <ModalSheet size="md" className="rounded-xl" testId="self-side-dialog" tall>
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">{discipline === 'doubles' ? 'Напарник' : 'Команда'}</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-3">
          <SidesBuilder
            me
            discipline={discipline}
            value={value}
            onChange={(v) => {
              setValue(v);
              setRefusal(null);
            }}
            find={(q) => fetchApplicationCandidates(tournamentId, 'self', q)}
            details={(a) => [a.birthYear, a.region, a.rating === null ? null : num2(a.rating)].filter((x) => x !== null && x !== '').join(' · ')}
            reasons={reasons}
          />
          {(common.length || reasons.size ? common : refusal ? [refusal.message] : []).map((text) => (
            <p key={text} className="m-0 text-[13px] text-red-600" role="alert" data-testid="self-error">{text}</p>
          ))}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={state.close}>Отмена</Button>
          <Button variant="primary" className="rounded-xl" isDisabled={!side || busy} onPress={() => void submit()} data-testid="self-side-submit">Подать заявку</Button>
        </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}
