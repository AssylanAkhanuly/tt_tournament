'use client';

/* Шаг «Настройки» ✳ (30.12.2026, просьба владельца продукта): слева настройки выбранной системы — те же, что в «Сведениях», справа сетка;
   настройка под указателем (или в фокусе, на телефоне — тронутая) закрашивает на ней свою часть. Сетка занимает всё место справа от
   настроек до низа окна и при прокрутке остаётся на виду ✳ (31.12.2026). */

import { useState, type SyntheticEvent } from 'react';

import { bracketRows, SettingRow, type BracketSettings, type Squad } from '@/entities/tournament';

import { SettingsArt } from './SettingsArt';
import { CARD, ROWS } from './SetupParts';

export function FormatSettings({ value, squad, onChange }: { value: BracketSettings; squad?: Squad; onChange: (patch: Partial<BracketSettings>) => void }) {
  const [part, setPart] = useState<string | null>(null);
  const point = (e: SyntheticEvent) => setPart((e.target as Element).closest('[data-part]')?.getAttribute('data-part') ?? null);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[27rem_minmax(0,1fr)]">
      <div
        className={CARD + ' ' + ROWS}
        onPointerOver={point}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPart(null)}
        onFocus={point}
        data-testid="schedule-format-settings"
      >
        {bracketRows(value, onChange, { system: false, squad }).map(([label, field, key]) => (
          <SettingRow key={label} label={label} part={key}>{field}</SettingRow>
        ))}
      </div>
      <div
        className={CARD + ' flex h-104 lg:sticky lg:top-3 lg:h-[max(30rem,calc(100dvh-var(--page-top,0px)-11.5rem))]'}
        data-testid="schedule-settings-art"
        data-part={part ?? ''}
      >
        <SettingsArt value={value} part={part} />
      </div>
    </div>
  );
}
