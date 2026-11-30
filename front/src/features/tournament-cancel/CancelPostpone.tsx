'use client';

/* «Отменить / перенести» турнир ✳ (30.11.2026; flows/01 Э1.9, TZ.md §4.3; сервер — `cancellation.ts`).
   Кнопка на «Сведениях» рядом с публикацией — у тех, кому сервер разрешил (`canCancel`: председатель ГСК,
   администратор федерации). Окно с двумя видами — «Перенести» (новые даты) и «Отменить» — у них разные
   формы. Причина обязательна в обоих: без неё главная кнопка не нажимается. Отказ сервера — красным над
   кнопками, окно остаётся открытым. У отменённого турнира вместо кнопки — отметка с причиной
   (`CancelledNote`). HeroUI + Tailwind. */

import { Button, Chip, Label, Modal, TextArea, TextField, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { CalendarX2 } from 'lucide-react';
import { useState } from 'react';

import { cancelTournament, postponeTournament, type TournamentSummary } from '@/entities/tournament';
import { DateInput } from '@/shared/ui/DateInput';
import { ModalSheet } from '@/shared/ui/ModalSheet';

type Mode = 'postpone' | 'cancel';

const dayOf = (d: Date | null) =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null;

export function CancelledNote({ t }: { t: Pick<TournamentSummary, 'status' | 'cancelReason'> }) {
  if (t.status !== 'cancelled') return null;
  return (
    <span className="flex min-w-0 items-center gap-2" data-testid="tournament-cancelled">
      <Chip size="sm" variant="soft" color="danger">
        Отменён
      </Chip>
      {t.cancelReason && <span className="truncate text-[13px] text-neutral-600">{t.cancelReason}</span>}
    </span>
  );
}

export function CancelPostpone({ t, onChanged }: { t: TournamentSummary; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('postpone');
  const [startsOn, setStartsOn] = useState<string | null>(dayOf(t.startsAt));
  const [endsOn, setEndsOn] = useState<string | null>(t.endsAt);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!t.canCancel) return null;

  function close() {
    setOpen(false);
    setError(null);
    setReason('');
  }

  function start() {
    setStartsOn(dayOf(t.startsAt));
    setEndsOn(t.endsAt);
    setMode('postpone');
    setOpen(true);
  }

  const datesBad = !startsOn || (!!endsOn && endsOn < startsOn);
  const ready = reason.trim().length > 0 && (mode === 'cancel' || !datesBad);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'cancel') await cancelTournament(t.id, reason.trim());
      else await postponeTournament(t.id, startsOn!, endsOn, reason.trim());
      close();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="sm" variant="outline" className="rounded-xl" onPress={start} data-testid="cancel-open">
        <CalendarX2 size={15} /> Отменить / перенести
      </Button>
      <ModalSheet isOpen={open} onOpenChange={(v) => !v && close()} testId="cancel-dialog">
        <Modal.CloseTrigger aria-label="Закрыть" />
        <Modal.Header>
          <Modal.Heading>{t.name}</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-4">
          <ToggleButtonGroup
            size="sm"
            aria-label="Действие"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[mode]}
            onSelectionChange={(keys) => {
              const v = [...keys][0] as Mode | undefined;
              if (v) setMode(v);
            }}
            className="self-start"
          >
            <ToggleButton id="postpone" data-testid="cancel-mode-postpone">
              Перенести
            </ToggleButton>
            <ToggleButton id="cancel" data-testid="cancel-mode-cancel">
              Отменить
            </ToggleButton>
          </ToggleButtonGroup>
          {mode === 'postpone' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <DateInput label="Начало" value={startsOn} onChange={setStartsOn} testId="postpone-start" />
              <DateInput label="Окончание" value={endsOn} onChange={setEndsOn} testId="postpone-end" />
            </div>
          )}
          {mode === 'cancel' && t.status === 'in_progress' && (
            <p className="m-0 bg-amber-50 px-3 py-2 text-[13px] text-amber-800" data-testid="cancel-live">
              Часть матчей сыграна
            </p>
          )}
          <TextField value={reason} onChange={setReason} isRequired>
            <Label>Причина</Label>
            <TextArea className="rounded-xl" rows={3} maxLength={500} data-testid="cancel-reason" />
          </TextField>
          {error && (
            <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="cancel-error">
              {error}
            </p>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={close}>
            Закрыть
          </Button>
          <Button
            variant={mode === 'cancel' ? 'danger' : 'primary'}
            className="rounded-xl"
            isDisabled={busy || !ready}
            onPress={() => void submit()}
            data-testid="cancel-submit"
          >
            {mode === 'cancel' ? 'Отменить соревнование' : 'Перенести'}
          </Button>
        </Modal.Footer>
      </ModalSheet>
    </>
  );
}
