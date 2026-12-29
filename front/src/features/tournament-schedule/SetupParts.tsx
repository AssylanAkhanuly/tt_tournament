'use client';

/* Части настройки расписания, общие у турнира и тура Лиги ✳ (30.12.2026, просьба владельца продукта): каркас шагов
   (кружки сверху, содержимое, «Назад» и «Далее» внизу), белая карточка, строка настройки, число с «−»/«+» и сводка. */

import { Button, NumberField } from '@heroui/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';

import type { PlayDay } from '@/entities/tournament';
import { Stepper } from '@/shared/ui/Stepper';

/** Белая карточка шага мастера. */
export const CARD = 'rounded-3xl glass px-6 py-5 max-md:px-4';
/** Строки внутри карточки — через черту. */
export const ROWS = 'divide-y divide-neutral-200 *:first:pt-0 *:last:pb-0';

/** Строка настройки: подпись слева, поле справа. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-4 py-3">
      <span className="text-[14px] font-medium">{label}</span>
      {children}
    </div>
  );
}

export function Count({ label, value, onChange, min, step, testId }: { label: string; value: number; onChange: (v: number) => void; min: number; step?: number; testId: string }) {
  return (
    <NumberField aria-label={label} value={value} onChange={(v) => !Number.isNaN(v) && onChange(v)} minValue={min} step={step} className="w-40">
      <NumberField.Group className="rounded-xl">
        <NumberField.DecrementButton />
        <NumberField.Input data-testid={testId} />
        <NumberField.IncrementButton />
      </NumberField.Group>
    </NumberField>
  );
}

const minutesOf = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
/** Сколько матчей помещается в игровой день на всех столах. */
export const slotsIn = (d: PlayDay, minutes: number, tables: number) => (minutes > 0 ? Math.max(0, Math.floor((minutesOf(d.end) - minutesOf(d.start)) / minutes)) * tables : 0);

const dayName = (v: string) => new Date(v + 'T00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', weekday: 'short' });

/** Шаг «Проверка»: параметры строками и дни с часами. */
export function SetupReview({ facts, days, minutes, tables, testId }: { facts: [string, string][]; days: PlayDay[]; minutes: number; tables: number; testId: string }) {
  return (
    <div className="flex flex-col gap-3" data-testid={testId}>
      <div className={CARD + ' ' + ROWS}>
        {facts.map(([k, v]) => (
          <Row key={k} label={k}>
            <span className="text-[15px] font-semibold text-sky-950 tabular-nums">{v}</span>
          </Row>
        ))}
      </div>
      <div className={CARD + ' ' + ROWS}>
        {days.map((d) => (
          <div key={d.date} className="flex items-center justify-between gap-4 py-3 text-[14px]">
            <span className="font-medium first-letter:uppercase">{dayName(d.date)}</span>
            <span className="text-neutral-500 tabular-nums">
              {d.start} – {d.end} · {slotsIn(d, minutes, tables)} слотов
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SetupSteps({
  steps,
  current,
  onStep,
  fill,
  backTestId = 'schedule-back',
  canNext = true,
  submit,
  children,
}: {
  steps: string[];
  current: number;
  onStep: (i: number) => void;
  /** Содержимое шага — во всю ширину и высоту области. */
  fill?: boolean;
  backTestId?: string;
  canNext?: boolean;
  /** Главная кнопка последнего шага. */
  submit: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={'mx-auto flex w-full flex-col gap-8 p-6 max-md:gap-6 max-md:p-4 ' + (fill ? 'box-border min-h-full' : 'max-w-5xl')}>
          <div className="mx-auto w-full max-w-md">
            <Stepper steps={steps} current={current} onPick={onStep} testId="schedule-steps" />
          </div>
          {children}
        </div>
      </div>
      {/* Кнопки шагов — внизу ✳ (01.12.2026). */}
      <footer className="flex items-center justify-between gap-3 px-6 py-3 max-md:px-4">
        {current > 0 ? (
          <Button variant="tertiary" className="rounded-xl" onPress={() => onStep(current - 1)} data-testid={backTestId}>
            <ArrowLeft size={15} /> Назад
          </Button>
        ) : (
          <span />
        )}
        {current < steps.length - 1 ? (
          <Button variant="primary" className="rounded-xl" isDisabled={!canNext} onPress={() => onStep(current + 1)} data-testid="schedule-next">
            Далее <ArrowRight size={15} />
          </Button>
        ) : (
          submit
        )}
      </footer>
    </>
  );
}
