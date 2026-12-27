'use client';

/* Заявка на судейство ✳ (29.10.2026, Э0.10) — действие на баннере турнира ✳ (27.12.2026, переделка
   страницы по просьбе владельца продукта; до того — полоса внизу, 01.11.2026): своя заявка и кнопка. «Подать заявку»
   открывает окно: турнир и должности, одну или несколько. Пока решения нет,
   заявку можно отозвать; после отказа, пока приём открыт, подаётся заново.
   Правила — на сервере (`back/tournaments/recruitment.py`). HeroUI + Tailwind. */

import { Button, Checkbox, CheckboxGroup, Label, Modal, useOverlayState } from '@heroui/react';
import { useState } from 'react';

import {
  applyAsReferee,
  placeLabel,
  recruitmentLabel,
  APPLY_POSITIONS,
  REFEREE_POSITIONS,
  tournamentDate,
  useMyRefereeApplication,
  withdrawRefereeApplication,
  type RefereeApplication,
  type RefereePosition,
  type TournamentSummary,
} from '@/entities/tournament';
import { ModalSheet } from '@/shared/ui/ModalSheet';

const LABEL = Object.fromEntries(REFEREE_POSITIONS.map((p) => [p.id, p.label])) as Record<string, string>;

/** Приём заявок судей словом — строка «Приём судей»: какие должности ищут и до какого дня. */
export function refereeIntake(t: TournamentSummary): string {
  const until = (d: string | null) => (d ? ' до ' + d.split('-').reverse().join('.') : '');
  const brigade = APPLY_POSITIONS.filter((p) => t.brigadeRecruitment.active.includes(p.id)).map((p) => p.label + until(t.brigadeRecruitment.until));
  const table = t.refereeRecruitment.active ? [LABEL.referee + until(t.refereeRecruitment.until)] : [];
  return [...brigade, ...table].join('\n') || 'Закрыт';
}

export function ApplicationPanel({ tournament, initial }: { tournament: TournamentSummary; initial?: RefereeApplication | null }) {
  const tournamentId = tournament.id;
  // Приёмы раздельны ✳ (07.12.2026): судья стола — по приёму судей стола, остальные должности — по приёму бригады.
  const table = tournament.refereeRecruitment.active ? tournament.refereeRecruitment : null;
  const brigade = tournament.brigadeRecruitment.active;
  const recruitment = table ?? (brigade.length ? { open: true, until: tournament.brigadeRecruitment.until, active: true } : tournament.refereeRecruitment);
  const positions = APPLY_POSITIONS.filter((p) => (p.id === 'referee' ? !!table : brigade.includes(p.id)));
  const mine = useMyRefereeApplication(tournamentId, initial);
  const dialog = useOverlayState();
  const [picked, setPicked] = useState<RefereePosition[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Удалось ли: окно закрывается только после ответа сервера. */
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setPicked([]);
      mine.reload();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const a = mine.data;
  // Пока своей заявки не знаем, подать не предлагаем ✳ (27.12.2026): кнопка сменялась на «Назначен».
  const known = !!mine.data || !mine.loading;
  const canApply = known && positions.length > 0 && (!a || a.status === 'rejected');
  const failure = mine.error ?? (dialog.isOpen ? null : error);
  const where = [placeLabel(tournament), tournament.venue].filter(Boolean).join(', ');
  const term = recruitment.active && !recruitment.until ? null : recruitmentLabel(recruitment);

  // Делать и сообщать нечего — на баннере пусто; состояние приёма — строкой списка (`refereeIntake`).
  if (!canApply && !a && !failure) return null;

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 max-md:justify-start" data-testid="application-panel" data-status={a?.status ?? 'none'}>
      {a && a.status !== 'pending' && (
        <span data-testid="application-mine" className={'rounded-full px-3 py-1.5 text-[13px] font-semibold ' + (a.status === 'accepted' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700')}>
          {a.status === 'accepted' ? 'Назначен: ' + LABEL[a.position ?? ''] : 'Заявка отклонена'}
        </span>
      )}
      {failure && (
        <p className="m-0 rounded-full bg-red-100 px-3 py-1.5 text-[13px] text-red-700" data-testid="application-error">
          {failure}
        </p>
      )}
      {a?.status === 'pending' && (
        <Button size="lg" className="bg-white text-sky-950 max-md:w-full" isDisabled={busy} onPress={() => void run(() => withdrawRefereeApplication(tournamentId))} data-testid="application-withdraw">
          Отозвать заявку
        </Button>
      )}
      {canApply && (
        <Button
          size="lg"
          className="bg-white text-sky-950 max-md:w-full"
          onPress={() => {
            setError(null);
            dialog.open();
          }}
          data-testid="application-apply"
        >
          Подать заявку
        </Button>
      )}

      {/* Без `Modal`-обёртки: окно открывает кнопка полосы, состояние ведём сами. */}
      <ModalSheet isOpen={dialog.isOpen} onOpenChange={dialog.setOpen} size="md" className="rounded-xl" testId="application-dialog">
            <Modal.CloseTrigger aria-label="Закрыть" />
            <Modal.Header>
              <Modal.Heading className="text-lg font-semibold">Заявка на судейство</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-5">
              <div className="border-b border-neutral-200 pb-4 text-[14px]" data-testid="application-tournament">
                <p className="font-semibold">{tournament.name}</p>
                <p className="mt-1 text-neutral-600">
                  {[tournament.startsAt ? tournamentDate(tournament.startsAt) : 'Без даты', where].filter(Boolean).join(' · ')}
                </p>
                {term && <p className="mt-1 text-neutral-600">{term}</p>}
              </div>
              <CheckboxGroup
                aria-label="Должности"
                value={picked}
                onChange={(v) => setPicked(v as RefereePosition[])}
                data-testid="application-pick"
              >
                <Label>Должности</Label>
                {positions.map((p) => (
                  <Checkbox key={p.id} value={p.id}>
                    <Checkbox.Content>
                      <Checkbox.Control>
                        <Checkbox.Indicator />
                      </Checkbox.Control>
                      <Label>{p.label}</Label>
                    </Checkbox.Content>
                  </Checkbox>
                ))}
              </CheckboxGroup>
              {error && (
                <p className="text-[13px] text-red-600" data-testid="application-error">
                  {error}
                </p>
              )}
            </Modal.Body>
            <Modal.Footer className="flex justify-end gap-2">
              <Button variant="tertiary" className="rounded-xl" onPress={dialog.close}>
                Отмена
              </Button>
              <Button
                variant="primary"
                className="rounded-xl"
                isDisabled={busy || picked.length === 0}
                onPress={() =>
                  void run(() => applyAsReferee(tournamentId, picked)).then((done) => {
                    if (done) dialog.close();
                  })
                }
                data-testid="application-submit"
              >
                Подать заявку
              </Button>
            </Modal.Footer>
          </ModalSheet>
    </div>
  );
}
