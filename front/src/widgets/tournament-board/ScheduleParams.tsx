'use client';

/* «Расписание» в «Сведениях» ✳ (30.12.2026, выбор владельца продукта из трёх вариантов: «календарь»): сверху система — карточками со схемой, как в шагах
   расписания, и её настройки списком, ниже слева месяц с игровыми днями (щелчок по дате включает или выключает её), справа часы каждого дня, столы и
   минуты. `onDays` нет — дни только видны (расписание сформировано или правки нет). */

import type { ReactNode } from 'react';

import { CHOOSABLE_FORMATS, FORMAT_LABEL, FormatArt, SettingRow, systemOf, systemPossible, type PlayDay, type Squad, type TournamentFormat } from '@/entities/tournament';
import { PlayPlan } from '@/features/tournament-schedule';

type Rows = [string, ReactNode, string?][];
type FormatPick = { value: TournamentFormat; onPick: (f: TournamentFormat) => void; isDisabled: boolean; squad?: Squad };
function FormatCards({ value, onPick, isDisabled, squad }: FormatPick) {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4" role="group" aria-label="Система" data-testid="params-format" data-format={value}>
      {CHOOSABLE_FORMATS.map((id) => {
        const on = id === systemOf(value);
        return (
          <button
            key={id}
            type="button"
            disabled={isDisabled || !systemPossible(id, squad)}
            aria-pressed={on}
            onClick={() => !on && onPick(id)}
            className={
              'flex h-44 cursor-pointer flex-col gap-3 rounded-2xl p-4 text-left ring-inset disabled:cursor-default ' +
              (on ? 'ring-2 ring-qtt-teal' : 'ring-1 ring-neutral-200 hover:ring-2 hover:ring-qtt-teal/40 disabled:opacity-45 disabled:hover:ring-1 disabled:hover:ring-neutral-200')
            }
            data-testid={'params-format-' + id}
          >
            <span className="min-h-0 flex-1 [&>svg]:size-full">
              <FormatArt format={id} on={on} />
            </span>
            <span className="text-[14px] font-semibold">{FORMAT_LABEL[id]}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ScheduleParams({ format, system, timing, days, onDays }: { format?: FormatPick; system: Rows; timing: Rows; days: PlayDay[] | null; onDays?: (days: PlayDay[]) => void }) {
  return (
    <div className="flex flex-col gap-7 pt-5 text-[14px]" data-testid="params-schedule">
      {format && <FormatCards {...format} />}
      {system.length > 0 && (
        <div className="divide-y divide-neutral-200">
          {system.map(([k, v, part]) => <SettingRow key={k} label={k} part={part}>{v}</SettingRow>)}
        </div>
      )}
      {days && days.length > 0 && (
        <div className="border-t border-neutral-200 pt-6">
          <PlayPlan days={days} onDays={onDays} rows={timing} />
        </div>
      )}
    </div>
  );
}
