/* Шаги ✳ (01.12.2026, решение владельца продукта; образец — «Step name 1 · 2 · 3»): кружки с номером, линия между
   ними. Пройденный — светлый фирменный с галочкой, текущий — залит фирменным с номером, будущий — светло-серый
   с номером; линия до текущего — фирменная, дальше — серая; подпись под кружком, у текущего — фирменного цвета.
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
  return (
    <ol className="flex items-start" data-testid={testId} data-step={current}>
      {steps.map((label, i) => {
        const done = i < current, on = i === current;
        return (
          <Fragment key={label}>
            {i > 0 && <li aria-hidden className={(steps.length > 3 ? '-mx-[20px] ' : '-mx-[28px] ') + 'mt-[17px] h-0.5 flex-1 rounded-full ' + (i <= current ? 'bg-brand-600' : 'bg-neutral-200')} />}
            <li className={'relative z-[1] flex shrink-0 flex-col items-center gap-1.5 text-center ' + (steps.length > 3 ? 'w-16' : 'w-24')} aria-current={on ? 'step' : undefined}>
              <button
                type="button"
                disabled={!done || !onPick}
                onClick={() => onPick?.(i)}
                aria-label={label}
                className={
                  'flex size-9 items-center justify-center rounded-full text-[14px] font-semibold transition-colors ' +
                  (on ? 'bg-brand-600 text-white shadow-[0_4px_12px_-4px] shadow-brand-600/60' : done ? 'bg-brand-100 text-brand-700 hover:bg-brand-200' : 'bg-neutral-100 text-neutral-500')
                }
                data-testid={testId + '-' + i}
              >
                {done ? <Check size={16} strokeWidth={2.5} /> : i + 1}
              </button>
              <span className={'text-[12.5px] leading-tight font-medium ' + (on ? 'text-brand-700' : 'text-neutral-600')}>{label}</span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
