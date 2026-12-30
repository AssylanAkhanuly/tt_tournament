'use client';

/* Система турнира и её настройки строками «подпись — поле» ✳ (30.12.2026, просьба владельца продукта: «формат и параметры сетки — в
   первом разделе сведений»). Один набор на «Сведения», шаг «Система» расписания и страницы, где их только видно. Какие строки есть —
   зависит от системы (ENGINE.md «Подгруппы и финал»). */

import { Switch } from '@heroui/react';
import type { ReactNode } from 'react';

import { Picker } from '@/shared/ui/Picker';

import { CHOOSABLE_FORMATS, FINAL_FORMATS, FORMAT_LABEL, GROUP_SIZES, POOL_ADVANCE, POOL_COUNTS, type BracketSettings, type TournamentFormat } from './api';

type Rows = [string, ReactNode][];

/** Места, которые разыгрывает сетка ниже финала: в финал выходят Q — она за Q + 1 … 2Q. */
const lowerPlaces = (v: BracketSettings) => `Места ${v.poolCount * v.poolAdvance + 1}–${2 * v.poolCount * v.poolAdvance}`;
const hasSheet = (v: BracketSettings) => v.format === 'single_elimination' || v.format === 'double_elimination' || v.format === 'pools';

/** Настройки системы значениями — без самой системы. */
export function bracketFacts(v: BracketSettings): [string, string][] {
  const yes = (on: boolean) => (on ? 'Играются' : 'Не играются');
  return [
    ...(v.format === 'groups' || v.format === 'group_playoff' ? ([['В группе', String(v.groupSize)]] as [string, string][]) : []),
    ...(v.format === 'pools'
      ? ([['Подгрупп', String(v.poolCount)], ['Выходят из подгруппы', String(v.poolAdvance)], ['Финал', FORMAT_LABEL[v.finalFormat]], [lowerPlaces(v), yes(v.lowerFinal)]] as [string, string][])
      : []),
    ...(hasSheet(v) ? ([['Матч за 3-е место', v.thirdPlace ? 'Играется' : 'Не играется'], ['Места ниже 4-го', yes(v.playPlaces)]] as [string, string][]) : []),
  ];
}

export function bracketRows(v: BracketSettings, set: (patch: Partial<BracketSettings>) => void, o: { isDisabled?: boolean; system?: boolean } = {}): Rows {
  const { isDisabled = false, system = true } = o;
  const pick = (label: string, value: string, options: { id: string; label: string }[], onChange: (id: string) => void, testId: string): [string, ReactNode] => [
    label, <Picker key={testId} label={label} value={value} options={options} onChange={onChange} isDisabled={isDisabled} testId={testId} />,
  ];
  const numbers = (list: readonly number[]) => list.map((n) => ({ id: String(n), label: String(n) }));
  const flag = (label: string, on: boolean, onChange: (v: boolean) => void, testId: string): [string, ReactNode] => [
    label, (
      <Switch key={testId} isSelected={on} onChange={onChange} isDisabled={isDisabled} aria-label={label} data-testid={testId}>
        <Switch.Content><Switch.Control><Switch.Thumb /></Switch.Control></Switch.Content>
      </Switch>
    ),
  ];
  // Прежние системы видны у своих турниров, но не выбираются ✳ (07.12.2026).
  const formats: TournamentFormat[] = v.format === 'manual' ? ['manual'] : v.format === 'group_playoff' ? ['group_playoff', ...CHOOSABLE_FORMATS] : [...CHOOSABLE_FORMATS];
  return [
    ...(system ? [pick('Система', v.format, formats.map((f) => ({ id: f, label: FORMAT_LABEL[f] })), (f) => set(withFormat(v, f as TournamentFormat)), 'params-format')] : []),
    ...(v.format === 'groups' ? [pick('В группе', String(v.groupSize), numbers(GROUP_SIZES), (n) => set({ groupSize: Number(n) }), 'params-group-size')] : []),
    ...(v.format === 'group_playoff' ? ([['В группе', <span key="size" className="font-medium">{v.groupSize}</span>]] as Rows) : []),
    ...(v.format === 'pools'
      ? [
          pick('Подгрупп', String(v.poolCount), numbers(POOL_COUNTS), (n) => set({ poolCount: Number(n) }), 'params-pool-count'),
          pick('Выходят из подгруппы', String(v.poolAdvance), numbers(POOL_ADVANCE), (n) => set({ poolAdvance: Number(n) }), 'params-pool-advance'),
          pick('Финал', v.finalFormat, FINAL_FORMATS.map((f) => ({ id: f, label: FORMAT_LABEL[f] })), (f) => set({ finalFormat: f as BracketSettings['finalFormat'] }), 'params-final-format'),
          flag(lowerPlaces(v), v.lowerFinal, (lowerFinal) => set({ lowerFinal }), 'params-lower-final'),
        ]
      : []),
    ...(hasSheet(v)
      ? [
          flag('Матч за 3-е место', v.thirdPlace, (thirdPlace) => set({ thirdPlace }), 'params-third-place'),
          flag('Места ниже 4-го', v.playPlaces, (playPlaces) => set({ playPlaces }), 'params-play-places'),
        ]
      : []),
  ];
}

/** Сменили систему: у «Групп» размер — только из протоколов. */
export const withFormat = (v: BracketSettings, format: TournamentFormat): Partial<BracketSettings> =>
  format === 'groups' && !(GROUP_SIZES as readonly number[]).includes(v.groupSize) ? { format, groupSize: 4 } : { format };

export const bracketOf = (v: BracketSettings): BracketSettings => ({
  format: v.format, groupSize: v.groupSize, poolCount: v.poolCount, poolAdvance: v.poolAdvance, finalFormat: v.finalFormat,
  lowerFinal: v.lowerFinal, playPlaces: v.playPlaces, thirdPlace: v.thirdPlace,
});
export const sameBracket = (a: BracketSettings, b: BracketSettings) => JSON.stringify(bracketOf(a)) === JSON.stringify(bracketOf(b));
