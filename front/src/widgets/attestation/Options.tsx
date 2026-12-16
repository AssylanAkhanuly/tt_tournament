'use client';

/* Варианты ответа ✳ (08.12.2026, просьбы владельца продукта) — одни на тест и на разбор, чтобы разбор выглядел как тест:

   - есть картинка хоть у одного варианта — плитки в сетку (картинка сверху, подпись снизу, буква в углу); только текст —
     длинные строки во всю ширину, буква (А–Г) слева;
   - в тесте выбранный вариант подсвечен акцентом и нажимается;
   - в разборе (`correct`) — верный зелёным, свой неверный красным, остальные приглушены; не нажимаются. */

import { Check, X } from 'lucide-react';

import type { ExamQuestion } from '@/entities/attestation';

const LETTER = ['А', 'Б', 'В', 'Г'];

type Mark = 'picked' | 'right' | 'wrong' | 'idle';

const TONE: Record<Mark, string> = {
  picked: 'border-brand-600 bg-brand-50',
  right: 'border-emerald-500 bg-emerald-50',
  wrong: 'border-qtt-coral bg-[color-mix(in_srgb,var(--color-qtt-coral)_20%,transparent)]',
  idle: 'border-neutral-200 bg-white',
};
const BADGE: Record<Mark, string> = {
  picked: 'border-brand-600 bg-brand-600 text-white',
  right: 'border-emerald-500 bg-emerald-500 text-white',
  wrong: 'border-qtt-coral bg-qtt-coral text-white',
  idle: 'border-neutral-200 bg-white text-neutral-500',
};

function Badge({ k, mark }: { k: number; mark: Mark }) {
  return (
    <span className={'grid size-7 shrink-0 place-items-center rounded-md border text-[12px] font-semibold ' + BADGE[mark]}>
      {mark === 'right' ? <Check size={14} /> : mark === 'wrong' ? <X size={14} /> : (LETTER[k] ?? k + 1)}
    </span>
  );
}

export function Options({
  q,
  picked,
  onPick,
  correct,
}: {
  q: Pick<ExamQuestion, 'options' | 'optionImages'>;
  picked: number | undefined | null;
  onPick?: (k: number) => void;
  /** Разбор: номер верного варианта. */
  correct?: number;
}) {
  const review = correct !== undefined;
  const markOf = (k: number): Mark => (review ? (k === correct ? 'right' : k === picked ? 'wrong' : 'idle') : k === picked ? 'picked' : 'idle');
  const tiles = (q.optionImages ?? []).some(Boolean);
  const base = 'border-2 border-solid transition-colors ' + (review ? 'cursor-default' : 'cursor-pointer hover:border-neutral-300');
  if (tiles) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-layout="tiles">
        {q.options.map((o, k) => {
          const mark = markOf(k);
          const img = q.optionImages?.[k];
          return (
            <button
              key={k}
              type="button"
              disabled={review}
              onClick={onPick ? () => onPick(k) : undefined}
              aria-pressed={picked === k}
              data-testid={'quiz-option-' + k}
              data-mark={mark}
              className={'relative flex flex-col overflow-hidden rounded-xl text-left ' + base + ' ' + TONE[mark]}
            >
              <span className="relative block aspect-[4/3] w-full bg-neutral-50">
                {/* eslint-disable-next-line @next/next/no-img-element -- картинка варианта из своего хранилища */}
                {img ? <img src={img} alt="" className="absolute inset-0 size-full object-contain p-3" /> : null}
              </span>
              <span className="px-3 py-2.5 text-[14px]">{o}</span>
              <span className="absolute top-2 left-2">
                <Badge k={k} mark={mark} />
              </span>
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3" data-layout="rows">
      {q.options.map((o, k) => {
        const mark = markOf(k);
        return (
          <button
            key={k}
            type="button"
            disabled={review}
            onClick={onPick ? () => onPick(k) : undefined}
            aria-pressed={picked === k}
            data-testid={'quiz-option-' + k}
            data-mark={mark}
            className={'flex w-full items-center gap-4 rounded-xl px-4 py-4 text-left text-[15px] ' + base + ' ' + TONE[mark]}
          >
            <Badge k={k} mark={mark} />
            <span className="min-w-0 flex-1">{o}</span>
          </button>
        );
      })}
    </div>
  );
}
