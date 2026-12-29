/* Шаги ✳ (01.12.2026, решение владельца продукта; образец — «Step name 1 · 2 · 3»): кружки с номером, линия между
   ними. Цвета — под песочный фон ✳ 27.12.2026: текущий залит бирюзовым, пройденный — белый с бирюзовым
   кольцом и галочкой, будущий — белый с номером; линия до текущего — бирюзовая.
   Пройденный шаг можно нажать — вернуться к нему (`onPick`). */

import { Check } from 'lucide-react';
import { Fragment } from 'react';

export function Stepper({
  steps,
  current,
  onPick,
  testId = 'stepper',
}: {
  steps: string[];
  current: number;
  onPick?: (i: number) => void;
  testId?: string;
}) {
  // Больше пяти на телефоне не помещаются с подписями — там подписан только текущий ✳ 29.12.2026.
  const tight = steps.length > 5;
  return (
    <ol className="m-0 flex list-none items-start p-0" data-testid={testId} data-step={current}>
      {steps.map((label, i) => {
        const done = i < current, on = i === current;
        return (
          <Fragment key={label}>
            {i > 0 && <li aria-hidden className={(steps.length > 3 ? '-mx-[1.25rem] ' : '-mx-[1.75rem] ') + (tight ? 'max-md:-mx-1 ' : '') + 'mt-[1.0625rem] h-0.5 flex-1 rounded-full ' + (i <= current ? 'bg-qtt-teal' : 'bg-sky-950/15')} />}
            <li className={'relative z-[1] flex shrink-0 flex-col items-center gap-1.5 text-center ' + (steps.length > 3 ? 'w-16' : 'w-24') + (tight ? ' max-md:w-11' : '')} aria-current={on ? 'step' : undefined}>
              <button
                type="button"
                disabled={!done || !onPick}
                onClick={() => onPick?.(i)}
                aria-label={label}
                className={
                  'flex size-9 items-center justify-center rounded-full text-[0.875rem] font-semibold transition-colors ' +
                  (on ? 'bg-qtt-teal text-white' : done ? 'bg-white text-qtt-teal ring-2 ring-qtt-teal ring-inset hover:bg-(--elevated)' : 'bg-white text-neutral-600 ring-1 ring-sky-950/15 ring-inset')
                }
                data-testid={testId + '-' + i}
              >
                {done ? <Check size="1rem" strokeWidth={2.5} /> : i + 1}
              </button>
              <span className={'text-[0.78125rem] leading-tight font-medium ' + (on ? 'whitespace-nowrap text-qtt-teal' : 'text-neutral-700' + (tight ? ' max-md:hidden' : ''))}>{label}</span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
