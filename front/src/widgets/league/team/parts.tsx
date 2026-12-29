'use client';

/* Мелочи карточки команды ЕЛНТ ✳ (29.12.2026): значки состояний и действие с ошибкой. HeroUI + Tailwind. */

import { Chip } from '@heroui/react';
import { useState, type ReactNode } from 'react';

import { CHECK_LABEL, PAYMENT_LABEL, TEAM_STATUS_LABEL, type PaymentStatus, type PlayerCheck, type TeamStatus } from '@/entities/league';

type Tone = 'default' | 'warning' | 'success' | 'danger';
const STATUS_TONE: Record<TeamStatus, Tone> = { draft: 'default', submitted: 'warning', accepted: 'success', rejected: 'danger' };
const PAYMENT_TONE: Record<PaymentStatus | 'free', Tone> = { none: 'default', review: 'warning', confirmed: 'success', returned: 'danger', free: 'default' };
const CHECK_TONE: Record<PlayerCheck, Tone> = { pending: 'warning', confirmed: 'success', rejected: 'danger' };

/** Состояние заявки команды — значком. */
export const TeamStatusChip = ({ status }: { status: TeamStatus }) => (
  <Chip size="sm" variant="soft" color={STATUS_TONE[status]} data-testid="team-status" data-status={status}>
    {TEAM_STATUS_LABEL[status]}
  </Chip>
);
export const PaymentChip = ({ status }: { status: PaymentStatus | 'free' }) => (
  <Chip size="sm" variant="soft" color={PAYMENT_TONE[status]} data-testid="team-payment" data-status={status}>
    {PAYMENT_LABEL[status]}
  </Chip>
);
export const CheckChip = ({ status }: { status: PlayerCheck }) => (
  <Chip size="sm" variant="soft" color={CHECK_TONE[status]} data-testid="player-check" data-status={status}>
    {CHECK_LABEL[status]}
  </Chip>
);
export const SquadChip = ({ ok }: { ok: boolean }) => (
  <Chip size="sm" variant="soft" color={ok ? 'success' : 'default'} data-testid="team-squad-check" data-ok={ok ? 'yes' : 'no'}>
    {ok ? 'Проверен' : 'Не проверен'}
  </Chip>
);

/** Действие по кнопке: сервер отказал — текст отказа, удалось — перечитать. */
export function useAct(onDone: () => void) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function act(work: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await work();
      onDone();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { act, error, busy };
}

export const Fault = ({ text }: { text: string | null }) =>
  text ? (
    <p role="alert" className="m-0 text-[13px] text-red-600" data-testid="team-error">
      {text}
    </p>
  ) : null;

export const Empty = ({ children }: { children: ReactNode }) => <p className="m-0 px-4 py-4 text-[13px] text-neutral-500">{children}</p>;

/** Строка «подпись — значение». */
export const Fact = ({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) => (
  <div className="flex items-center justify-between gap-4 border-b border-neutral-200 px-4 py-2.5 text-[14px] last:border-b-0" data-testid={testId}>
    <span className="shrink-0 text-neutral-500">{label}</span>
    <span className="min-w-0 text-right font-medium break-words">{children}</span>
  </div>
);
