'use client';

/* Общие части экранов аттестации ✳ (08.12.2026; образец владельца продукта — поток Uxcel «Completing an assessment»,
   mobbin.com/explore/flows/4f332a92-958d-4eec-82f1-532b1a20787b): верхняя полоса теста — выход крестиком, прогресс
   отрезками с отметкой «N/M», время кольцом; одна на «Перед началом» и на сам тест, чтобы переход между ними не
   прыгал. */

import { Chip } from '@heroui/react';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';

import { CLEARANCE_LABEL, type ClearanceState } from '@/entities/attestation';

export const STATE_TONE: Record<ClearanceState, 'default' | 'success' | 'warning' | 'danger'> = {
  none: 'default',
  valid: 'success',
  expiring: 'warning',
  expired: 'danger',
};

export const StateChip = ({ state }: { state: ClearanceState }) => (
  <Chip size="sm" variant="soft" color={STATE_TONE[state]} data-testid="attestation-state" data-state={state}>
    {CLEARANCE_LABEL[state]}
  </Chip>
);

/** Итог попытки для судьи — только «Сдан» или «Не сдан» ✳ (08.12.2026, просьба владельца продукта): сгоревшая попытка —
    тоже непрохождение (правило «вернулся — сгорела»), отдельной подписи у неё нет. */
export const outcome = (status: string) => (status === 'passed' ? 'Сдан' : 'Не сдан');

export const CARD = 'flex min-w-0 flex-col rounded-2xl border border-neutral-200/80 bg-white';

export const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};


/** Время кольцом: доля оставшегося, в последнюю минуту — красным. */
export function TimerRing({ share, hot, size = 'sm' }: { share: number; hot: boolean; size?: 'sm' | 'lg' }) {
  const r = 8;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 20 20" className={(size === 'lg' ? 'size-12' : 'size-5') + ' shrink-0 -rotate-90'} aria-hidden>
      <circle cx="10" cy="10" r={r} fill="none" strokeWidth="3" className="stroke-neutral-200" />
      <circle
        cx="10"
        cy="10"
        r={r}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={`${c * Math.max(0, Math.min(1, share))} ${c}`}
        className={hot ? 'stroke-red-500' : 'stroke-amber-400'}
      />
    </svg>
  );
}

/** Верхняя полоса теста: крестик, прогресс (`progress` — отрезки или полоса), время, справа — действие. */
export function ExamTop({ onClose, progress, clock, action }: { onClose: () => void; progress: ReactNode; clock?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-16 shrink-0 items-center gap-4 border-b border-neutral-100 px-6 max-md:gap-3 max-md:px-4">
      <button type="button" onClick={onClose} aria-label="Выйти из теста" className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100">
        <X size={18} />
      </button>
      <div className="min-w-0 flex-1">{progress}</div>
      {clock && <div className="flex shrink-0 items-center gap-2 text-[14px] font-semibold tabular-nums">{clock}</div>}
      {action}
    </div>
  );
}

/** Нижняя полоса: слева — состояние, справа — решения. */
export const ExamBottom = ({ left, children }: { left?: ReactNode; children: ReactNode }) => (
  <div className="flex shrink-0 items-center justify-between gap-3 border-t border-neutral-100 px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] max-md:px-4">
    <div className="min-w-0 text-[13px] text-neutral-500">{left}</div>
    <div className="flex shrink-0 items-center gap-2">{children}</div>
  </div>
);
