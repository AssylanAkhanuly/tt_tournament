'use client';

/* «Исправить счёт» ✳ (24.11.2026 — на «Столах»; 30.11.2026 — общий для «Расписания» и «Столов», с основанием;
   flows/06 Э6.6–Э6.7, TZ §4.8). Подтверждённый результат правит тот, у кого полномочия главного судьи, а после
   закрытия итогового протокола — только главный судья (`canCorrect` с сервера). Итогом в партиях: у
   победителя ровно N, у проигравшего меньше — проверяет сервер. Основание обязательно — оно уходит в журнал
   счёта и в список правок протокола. В сетке плей-офф смена победителя переносит его в следующий матч, пока
   тот не начат; в группе после начала плей-офф правка не может менять вышедших — отказ показывает сервер. */

import { Button, Label, Modal, NumberField, TextArea, TextField, toast } from '@heroui/react';
import { useState } from 'react';

import { scoreMatch, type ScheduledMatch } from '@/entities/tournament';
import { shortName } from '@/shared/lib/name';
import { ModalSheet } from '@/shared/ui/ModalSheet';

export function CorrectScoreDialog({
  tournamentId,
  match,
  gamesToWin,
  onClose,
  onDone,
}: {
  tournamentId: string;
  /** Какой матч правим; `null` — окно закрыто. */
  match: ScheduledMatch | null;
  gamesToWin: number;
  onClose: () => void;
  onDone: () => void;
}) {
  return (
    <ModalSheet isOpen={match !== null} onOpenChange={(open) => !open && onClose()} size="sm" testId="correct-dialog">
      {match && <CorrectForm key={match.id} tournamentId={tournamentId} match={match} gamesToWin={gamesToWin} onClose={onClose} onDone={onDone} />}
    </ModalSheet>
  );
}

function CorrectForm({
  tournamentId,
  match: m,
  gamesToWin,
  onClose,
  onDone,
}: {
  tournamentId: string;
  match: ScheduledMatch;
  gamesToWin: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [a, setA] = useState(m.score1 ?? 0);
  const [b, setB] = useState(m.score2 ?? 0);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  // Несыгранный матч — «Внести счёт» ✳ (07.12.2026; 27.12.2026 — у любого турнира, и администратор): итог без судьи стола,
  // основание не нужно — это не правка, а сам результат.
  const entering = m.status !== 'finished';
  const decided = Math.max(a, b) === gamesToWin && Math.min(a, b) < gamesToWin;
  const save = async () => {
    setBusy(true);
    try {
      await scoreMatch(tournamentId, m.id, entering ? { action: 'submit', score1: a, score2: b } : { action: 'correct', score1: a, score2: b, reason: reason.trim() });
      onClose();
      onDone();
    } catch (e) {
      toast.danger((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const step = (name: string, value: number, set: (v: number) => void, testId: string) => (
    <NumberField value={value} onChange={(v) => set(Number.isNaN(v) ? 0 : v)} minValue={0} maxValue={gamesToWin} className="flex w-full flex-row items-center justify-between gap-3">
      <Label className="min-w-0 truncate text-[14px]">{name}</Label>
      <NumberField.Group className="h-9 w-32 rounded-xl">
        <NumberField.DecrementButton aria-label={'Меньше: ' + name} />
        <NumberField.Input className="text-center" data-testid={testId} />
        <NumberField.IncrementButton aria-label={'Больше: ' + name} />
      </NumberField.Group>
    </NumberField>
  );
  return (
    <>
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">{entering ? 'Внести счёт' : 'Исправить счёт'}</Modal.Heading>
        <p className="m-0 text-[13px] text-neutral-500" data-testid="correct-match">
          {m.groupName}
          {m.round ? ' · круг ' + m.round : ''}
        </p>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-3">
        {step(shortName(m.player1.name), a, setA, 'correct-score1')}
        {step(shortName(m.player2.name), b, setB, 'correct-score2')}
        {!entering && (
          <TextField value={reason} onChange={setReason} isRequired>
            <Label>Основание</Label>
            <TextArea className="rounded-xl" rows={2} data-testid="correct-reason" />
          </TextField>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" className="rounded-xl" onPress={onClose}>
          Отмена
        </Button>
        <Button variant="primary" className="rounded-xl" isPending={busy} isDisabled={entering ? !decided : !reason.trim()} onPress={() => void save()} data-testid="correct-save">
          Сохранить
        </Button>
      </Modal.Footer>
    </>
  );
}
