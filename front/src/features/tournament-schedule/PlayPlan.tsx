'use client';

/* Игровые дни, часы, столы и минуты ✳ (30.12.2026, выбор владельца продукта из трёх вариантов: «календарь»): слева месяц (щелчок по дате включает или
   выключает день), справа часы каждого дня и строки `rows`. Один блок у «Сведений» и у шага «Дни» расписания ✳ (31.12.2026). `onDays` нет — только видно. */

import { Calendar, I18nProvider, Popover } from '@heroui/react';
import { parseDate, type CalendarDate } from '@internationalized/date';
import type { ReactNode } from 'react';

import type { PlayDay } from '@/entities/tournament';

import { PlayHours } from './PlayDays';

const DEFAULT_DAY = { start: '10:00', end: '18:00' };
const dayLabel = (iso: string) => new Date(iso + 'T00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
const weekday = (iso: string) => new Date(iso + 'T00:00').toLocaleDateString('ru-RU', { weekday: 'short' });

/** Дни после щелчка в календаре: прежние — со своими часами, новый берёт часы предыдущего. */
function daysFor(dates: string[], days: PlayDay[]): PlayDay[] {
  const own = new Map(days.map((d) => [d.date, d]));
  return [...dates].sort().map((date) => {
    const near = [...days].filter((d) => d.date < date).pop() ?? days[0] ?? DEFAULT_DAY;
    return own.get(date) ?? { date, start: near.start, end: near.end };
  });
}

/** Часы дня ✳ (30.12.2026, просьба владельца продукта): щелчок по ним открывает тот же «рельс» часов, что в шагах расписания. */
function DayHours({ day, onChange }: { day: PlayDay; onChange: (patch: Partial<PlayDay>) => void }) {
  return (
    <Popover>
      <Popover.Trigger
        aria-label={'Часы, ' + dayLabel(day.date)}
        className="shrink-0 cursor-pointer rounded-xl bg-neutral-100 px-4 py-2.5 font-semibold tabular-nums hover:bg-neutral-200 aria-expanded:ring-2 aria-expanded:ring-qtt-teal"
        data-testid="params-day-hours"
      >
        {day.start} – {day.end}
      </Popover.Trigger>
      <Popover.Content placement="bottom end" className="w-3xl max-w-[calc(100vw-2rem)] rounded-2xl">
        <Popover.Dialog className="p-5 max-md:p-4" aria-label={'Часы, ' + dayLabel(day.date)}>
          <PlayHours value={[day]} onChange={([d]) => onChange({ start: d.start, end: d.end })} />
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

export function PlayPlan({ days, onDays, rows }: { days: PlayDay[]; onDays?: (days: PlayDay[]) => void; rows: [string, ReactNode, string?][] }) {
  const put = (i: number, patch: Partial<PlayDay>) => onDays?.(days.map((d, n) => (n === i ? { ...d, ...patch } : d)));
  return (
    <div className="grid items-start gap-x-12 gap-y-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <I18nProvider locale="ru-RU">
        <Calendar
          aria-label="Игровые дни"
          selectionMode="multiple"
          isReadOnly={!onDays}
          value={days.map((d) => parseDate(d.date))}
          defaultFocusedValue={parseDate(days[0].date)}
          onChange={(v) => {
            const dates = (v as readonly CalendarDate[]).map(String);
            // Без единого дня расписания не бывает — последний не снимается.
            if (dates.length) onDays?.(daysFor(dates, days));
          }}
          className="w-full max-w-80 max-lg:mx-auto"
          data-testid="params-calendar"
        >
          <Calendar.Header>
            <Calendar.Heading />
            <Calendar.NavButton slot="previous" />
            <Calendar.NavButton slot="next" />
          </Calendar.Header>
          <Calendar.Grid className="w-full">
            <Calendar.GridHeader>{(d) => <Calendar.HeaderCell>{d}</Calendar.HeaderCell>}</Calendar.GridHeader>
            <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
          </Calendar.Grid>
        </Calendar>
      </I18nProvider>
      <div className="flex min-w-0 flex-col">
        {days.map((d, i) => (
          <div key={d.date} className="flex min-h-13 items-center justify-between gap-3" data-testid="params-day" data-date={d.date}>
            <span className="font-medium">
              {dayLabel(d.date)} <span className="font-normal text-neutral-500">{weekday(d.date)}</span>
            </span>
            {onDays ? (
              <DayHours day={d} onChange={(patch) => put(i, patch)} />
            ) : (
              <span className="font-medium tabular-nums">{d.start} – {d.end}</span>
            )}
          </div>
        ))}
        <div className="mt-3 border-t border-neutral-200 pt-3">
          {rows.map(([k, v]) => (
            <div key={k} className="flex min-h-13 items-center justify-between gap-3">
              <span className="font-medium">{k}</span>
              {v}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
