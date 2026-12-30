'use client';

/* Заявка спортсмена на турнир ✳ (30.11.2026, flows/14 Э14.3–Э14.4; ADMISSION.md «Спортсмен сам») — полоса
   внизу страницы турнира в кабинете спортсмена, как заявка на судейство у судьи. В полосе — что со мной на
   этом турнире и одно действие:

   - не заявлен, приём открыт и турнир принимает заявку от самого спортсмена — «Подать заявку»; отказ
     допуска (возраст, пол, ценз, предел, квота) — текстом в полосе, причины сервера как есть;
   - заявлен сам — «Заявка подана» (или решение врача) и «Отозвать заявку» с подтверждением, пока приём
     открыт и турнир не начат;
   - заявлен тренером — кто заявил; отзывает тот, кто заявил;
   - заявку подаёт не спортсмен или приём закрыт — причина текстом, кнопки нет.

   Что можно, решает сервер (`GET …/my-entry/`), полоса правил не повторяет. HeroUI + Tailwind. */

import { AlertDialog, Button, Chip, toast } from '@heroui/react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import {
  ApplicationRefused,
  applySelf,
  recruitmentLabel,
  useMyEntry,
  withdrawApplication,
  type MyEntry,
} from '@/entities/tournament';
import { SideAvatar } from '@/shared/ui/SideAvatar';
import { AlertSheet } from '@/shared/ui/ModalSheet';

import { SelfSideDialog } from './SelfSideDialog';

function EntryState({ entry }: { entry: NonNullable<MyEntry['entry']> }) {
  const medical = entry.medical;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 text-[14px]" data-testid="self-entry">
      {entry.side && (
        <span className="flex min-w-0 items-center gap-2.5 font-medium" data-testid="self-entry-side">
          <SideAvatar person={{ id: '', ...entry.side }} max={5} /> <span className="truncate">{entry.side.name}</span>
        </span>
      )}
      {medical.required && medical.status === 'admitted' ? (
        <Chip size="sm" variant="soft" color="success" data-testid="self-entry-state" data-state="admitted">
          Допущен
        </Chip>
      ) : medical.required && medical.status === 'denied' ? (
        <Chip size="sm" variant="soft" color="danger" data-testid="self-entry-state" data-state="denied">
          Не допущен
        </Chip>
      ) : null}
      {/* («Заявка подана» значком не показывается ✳ 30.11.2026 — тост при подаче, решение владельца продукта.) */}
      {medical.status === 'denied' && medical.note && <span className="text-red-600" data-testid="self-entry-note">{medical.note}</span>}
      {!entry.byMe && entry.enteredBy && (
        <span className="text-neutral-600" data-testid="self-entry-by">
          Заявил: {entry.enteredBy.name}
        </span>
      )}
    </div>
  );
}

/** `apply` ✳ (30.12.2026) — у турнира с несколькими разрядами: одна заявка на все вместо кнопки этого разряда. */
export function SelfApplicationBar({ tournamentId, userId, onChanged, apply }: { tournamentId: string; userId: string; onChanged?: () => void; apply?: ReactNode }) {
  const mine = useMyEntry(tournamentId);
  const [busy, setBusy] = useState(false);
  // Отказ «не оплачен регистрационный взнос» ✳ (08.12.2026, решение совещания 04.11.2026; FEES.md) — рядом «Оплатить».
  const [feeDue, setFeeDue] = useState(false);

  async function run(action: () => Promise<unknown>, done?: string) {
    setBusy(true);
    try {
      await action();
      if (done) toast.success(done);
      mine.reload();
      onChanged?.();
    } catch (e) {
      // Отказ — тостом ✳ (01.12.2026), с причинами по строкам, если сервер их назвал.
      const reasons = e instanceof ApplicationRefused ? [...new Set(e.errors.map((x) => x.detail))] : [];
      toast.danger(reasons.length ? reasons.join(' · ') : (e as Error).message);
      setFeeDue(reasons.some((r) => r.includes('регистрационный взнос')));
    } finally {
      setBusy(false);
    }
  }

  const m = mine.data;
  if (!m) {
    return mine.error ? (
      <p className="text-[13px] text-red-600" data-testid="self-error">
        {mine.error}
      </p>
    ) : null;
  }
  // Приём без срока виден по самой кнопке; срок и «закрыт» — подписью.
  const term = m.recruitment.active && !m.recruitment.until ? null : recruitmentLabel({ ...m.recruitment, open: m.recruitment.active });
  const why = m.entry ? null : !m.selfAllowed ? `Заявку подаёт: ${m.applicantsLabel || 'никто — приём не настроен'}` : m.closed;
  // Сказать и сделать нечего (заявлен, отозвать уже нельзя) — полосы нет ✳ 31.12.2026: оставалась пустая плашка.
  const e = m.entry;
  const says = e ? !!e.side || (e.medical.required && e.medical.status === 'admitted') || e.medical.status === 'denied' || (!e.byMe && !!e.enteredBy) : !!term || !!why;
  if (!says && !m.canApply && !apply && !e?.canWithdraw) return null;

  return (
    <div
      className="flex w-full flex-wrap items-center gap-3"
      data-testid="self-application"
      data-state={m.entry ? 'entered' : m.canApply ? 'open' : 'closed'}
    >
      {m.entry && <EntryState entry={m.entry} />}
      {!m.entry && term && (
        <span className="text-[14px] text-neutral-600" data-testid="self-recruitment">
          {term}
        </span>
      )}
      {why && why !== term && (
        <span className="text-[14px] text-neutral-600" data-testid="self-closed">
          {why}
        </span>
      )}

      <div className="ml-auto flex gap-2 max-md:w-full">
        {m.canApply && feeDue && (
          <Link href="/player/fees" className="inline-flex h-10 items-center rounded-xl border border-solid border-neutral-300 px-4 text-[14px] font-medium max-md:h-12 max-md:w-full max-md:justify-center" data-testid="self-pay">
            Оплатить
          </Link>
        )}
        {m.canApply && !apply && m.discipline !== 'singles' && (
          <SelfSideDialog
            tournamentId={tournamentId}
            userId={userId}
            discipline={m.discipline}
            onDone={() => {
              mine.reload();
              onChanged?.();
            }}
          />
        )}
        {m.canApply && !apply && m.discipline === 'singles' && (
          <Button
            variant="primary"
            className="rounded-xl max-md:h-12 max-md:w-full max-md:rounded-2xl max-md:text-[15px]"
            isDisabled={busy}
            onPress={() => void run(() => applySelf(tournamentId, userId), 'Заявка подана')}
            data-testid="self-apply"
          >
            Подать заявку
          </Button>
        )}
        {apply}
        {m.entry?.canWithdraw && (
          <AlertDialog>
            <Button variant="tertiary" className="rounded-xl max-md:w-full" isDisabled={busy} data-testid="self-withdraw">
              Отозвать заявку
            </Button>
            <AlertSheet className="rounded-xl" testId="self-withdraw-confirm">
              <AlertDialog.Header>
                <AlertDialog.Icon status="danger" />
                <AlertDialog.Heading>Отозвать заявку?</AlertDialog.Heading>
              </AlertDialog.Header>
              <AlertDialog.Footer>
                <Button slot="close" variant="tertiary" className="rounded-xl">
                  Отмена
                </Button>
                <Button
                  slot="close"
                  variant="danger"
                  className="rounded-xl"
                  onPress={() => void run(() => withdrawApplication(tournamentId, userId), 'Заявка отозвана')}
                  data-testid="self-withdraw-ok"
                >
                  Отозвать
                </Button>
              </AlertDialog.Footer>
            </AlertSheet>
          </AlertDialog>
        )}
      </div>
    </div>
  );
}
