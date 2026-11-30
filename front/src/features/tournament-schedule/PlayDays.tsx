'use client';

/* «Игровые дни» в параметрах расписания ✳ (30.10.2026, решение владельца
   продукта): у каждого дня своя дата и свои часы — первый день с обеда, второй
   с утра. ✳ (01.12.2026) Даты — `PlayDates` («рельс», щелчок по дате), часы — `PlayHours` (день → его часы). Матчи заполняют дни по порядку дат; не поместились — сервер говорит,
   сколько слотов не хватает (`schedule.play_slots`). Дни по умолчанию — даты
   турнира, их отдаёт сервер. Дата — `DatePicker`, часы — `TimeField` HeroUI. */

import { TimeField } from '@heroui/react';
import { getLocalTimeZone, parseDate, parseTime, today, type CalendarDate } from '@internationalized/date';
import { useState } from 'react';

import type { PlayDay } from '@/entities/tournament';
import { useNarrow } from '@/shared/kit/app';
import { RangeRail, ToggleRail, type RailItem } from '@/shared/ui/RangeRail';

const pad = (n: number) => String(n).padStart(2, '0');

/** Время дня — сегменты «часы : минуты», как у даты; значение — `ЧЧ:ММ`. */
export function Clock({
  label,
  value,
  onChange,
  testId,
  width = 'w-32',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  testId: string;
  width?: string;
}) {
  return (
    <TimeField
      aria-label={label}
      value={parseTime(value)}
      hourCycle={24}
      onChange={(t) => t && onChange(pad(t.hour) + ':' + pad(t.minute))}
      className={width}
    >
      <TimeField.Group className="rounded-xl" data-testid={testId}>
        <TimeField.Input>{(segment) => <TimeField.Segment segment={segment} />}</TimeField.Input>
      </TimeField.Group>
    </TimeField>
  );
}

const DAY_WIDE = 10, DAY_NARROW = 6;
const HOURS = Array.from({ length: 18 }, (_, i) => 6 + i); // 06:00 … 23:00
const HOUR_NARROW = 9;
const hourOf = (v: string) => Number(v.slice(0, 2));
const iso = (d: CalendarDate) => d.toString();
const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
/** Месяцы окна: «ноябрь – декабрь 2026». */
function months(w: CalendarDate[]) {
  const a = w[0], b = w[w.length - 1];
  const name = (d: CalendarDate) => MONTHS[d.month - 1];
  if (a.month === b.month) return name(a) + ' ' + a.year;
  return name(a) + (a.year !== b.year ? ' ' + a.year : '') + ' – ' + name(b) + ' ' + b.year;
}

const plural = (n: number) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'день' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'дня' : 'дней');
const sortDays = (days: PlayDay[]) => [...days].sort((a, b) => a.date.localeCompare(b.date));

/** Игровые дни — «рельсом» дат ✳ (01.12.2026, решения владельца продукта): щелчок включает или выключает дату,
 *  отрезков сколько угодно. Новый день берёт часы ближайшего выбранного (или 10:00–18:00). */
export function PlayDates({ value, onChange }: { value: PlayDay[]; onChange: (days: PlayDay[]) => void }) {
  const narrow = useNarrow();
  const dates = value.map((d) => d.date).sort();
  const picked = new Set(dates);
  const first = dates.length ? parseDate(dates[0]) : today(getLocalTimeZone());
  const span = narrow ? DAY_NARROW : DAY_WIDE;
  const [dayFrom, setDayFrom] = useState(() => first.subtract({ days: 2 }));
  const window = Array.from({ length: span }, (_, i) => dayFrom.add({ days: i }));
  const items: RailItem[] = window.map((d) => ({
    key: iso(d),
    top: String(d.day),
    bottom: new Date(d.year, d.month - 1, d.day).toLocaleDateString('ru-RU', { weekday: 'short' }),
  }));
  const toggle = (i: number) => {
    const d = iso(window[i]);
    if (picked.has(d)) return onChange(value.filter((x) => x.date !== d));
    const sorted = sortDays(value);
    const near = sorted.filter((x) => x.date < d).pop() ?? sorted[0];
    onChange(sortDays([...value, { date: d, start: near?.start ?? '10:00', end: near?.end ?? '18:00' }]));
  };
  return (
    <section className="flex flex-col gap-3" data-testid="play-days">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[14px] font-semibold">Игровые дни</h3>
        <span className="text-[12.5px] text-neutral-500" data-testid="play-days-summary">
          {months(window)} · {plural(value.length)}
        </span>
      </div>
      <ToggleRail
        label="Игровые дни"
        items={items}
        on={window.map((d) => picked.has(iso(d)))}
        onToggle={toggle}
        onPrev={() => setDayFrom(dayFrom.subtract({ days: span - 2 }))}
        onNext={() => setDayFrom(dayFrom.add({ days: span - 2 }))}
        testId="play-days-rail"
      />
    </section>
  );
}

/** Часы игры по дням ✳ (01.12.2026, решение владельца продукта): выбранные дни — «рельсом», щелчок по дню открывает
 *  его часы — второй «рельс» с отрезком; «Как у этого дня — всем» копирует часы на остальные дни. */
export function PlayHours({ value, onChange }: { value: PlayDay[]; onChange: (days: PlayDay[]) => void }) {
  const narrow = useNarrow();
  const days = sortDays(value);
  const [sel, setSel] = useState(0);
  const at = Math.min(sel, days.length - 1);
  const day = days[at];
  const [hourFrom, setHourFrom] = useState(() => (narrow ? Math.max(0, Math.min(HOURS.length - HOUR_NARROW, hourOf(day?.start ?? '10:00') - 6 - 1)) : 0));
  if (!day) return null;
  const items: RailItem[] = days.map((d) => {
    const [y, m, dd] = d.date.split('-').map(Number);
    return {
      key: d.date,
      top: dd + ' ' + new Date(y, m - 1, dd).toLocaleDateString('ru-RU', { weekday: 'short' }),
      bottom: d.start + '–' + d.end,
    };
  });
  const hoursShown = narrow ? HOURS.slice(hourFrom, hourFrom + HOUR_NARROW) : HOURS;
  const hourItems: RailItem[] = hoursShown.map((h) => ({ key: String(h), top: pad(h) + ':00' }));
  const h0 = hourOf(day.start) - hoursShown[0], h1 = hourOf(day.end) - 1 - hoursShown[0];
  const setHours = (a: number, b: number) => {
    const start = pad(hoursShown[0] + a) + ':00', end = pad(hoursShown[0] + b + 1) + ':00';
    onChange(days.map((d, i) => (i === at ? { ...d, start, end } : d)));
  };
  const same = days.every((d) => d.start === day.start && d.end === day.end);
  const title = new Date(day.date + 'T00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' });
  return (
    <section className="flex flex-col gap-3" data-testid="play-hours">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[14px] font-semibold">День</h3>
        <span className="text-[12.5px] text-neutral-500">{plural(days.length)}</span>
      </div>
      <ToggleRail label="День" items={items} on={days.map((_, i) => i === at)} onToggle={setSel} testId="play-hours-days" />
      <div className="mt-2 flex items-baseline justify-between gap-3">
        <h3 className="text-[14px] font-semibold first-letter:uppercase" data-testid="play-hours-title">
          {title}
        </h3>
        <span className="flex items-baseline gap-3 text-[12.5px] text-neutral-500">
          <span className="tabular-nums" data-testid="play-hours-summary">
            {day.start} – {day.end}
          </span>
          {days.length > 1 && !same && (
            <button
              type="button"
              className="font-medium text-brand-600 hover:underline"
              onClick={() => onChange(days.map((d) => ({ ...d, start: day.start, end: day.end })))}
              data-testid="play-hours-all"
            >
              Эти часы — всем дням
            </button>
          )}
        </span>
      </div>
      <RangeRail
        label="Часы игры"
        items={hourItems}
        from={h0}
        to={h1}
        onChange={setHours}
        onPrev={narrow && hourFrom > 0 ? () => setHourFrom(Math.max(0, hourFrom - (HOUR_NARROW - 2))) : undefined}
        onNext={narrow && hourFrom + HOUR_NARROW < HOURS.length ? () => setHourFrom(Math.min(HOURS.length - HOUR_NARROW, hourFrom + HOUR_NARROW - 2)) : undefined}
        testId="play-hours-rail"
      />
    </section>
  );
}

/** Дни и часы вместе — для туров лиги (`TourSchedule`), где шагов нет. */
export function PlayDays({ value, onChange }: { value: PlayDay[]; onChange: (days: PlayDay[]) => void }) {
  return (
    <div className="flex flex-col gap-6 border-t border-neutral-200 pt-4">
      <PlayDates value={value} onChange={onChange} />
      <PlayHours value={value} onChange={onChange} />
    </div>
  );
}
