'use client';

/* Система турнира и её настройки строками «подпись — поле» ✳ (30.12.2026, просьба владельца продукта: «формат и параметры сетки — в
   первом разделе сведений»). Один набор на «Сведения», шаг «Система» расписания и страницы, где их только видно. Какие строки есть —
   зависит от системы (ENGINE.md «Подгруппы и финал»). */

import { Checkbox, CheckboxGroup, Label, Switch } from '@heroui/react';
import type { ReactNode } from 'react';

import { Picker } from '@/shared/ui/Picker';

import { FormatArt } from './formatArt';
import { CHOOSABLE_FORMATS, DRAW_POTS, FINAL_FORMATS, FORMAT_LABEL, GROUP_SIZES, systemOf, type BracketSettings, type Squad, type TournamentFormat } from './api';
import { fitPools, groupsOf, possibleAdvance, possibleFinals, possiblePools, systemPossible } from './possible';

/** Подпись, поле и ключ настройки — какую часть сетки она меняет (`SettingsArt`). */
type Rows = [string, ReactNode, string?][];
const DRAW_ROW = 'Жеребьёвка';

/** Строка настройки ✳ (31.12.2026, просьба владельца продукта): финал и игра подгрупп — карточками во всю ширину под подписью, отметки жребия — столбиком. */
export function SettingRow({ label, part, children }: { label: string; part?: string; children: ReactNode }) {
  const cards = part === 'final' || part === 'play';
  const list = part === 'draw';
  return (
    <div data-part={part} className={'flex min-h-14 gap-x-6 gap-y-3 py-2.5 text-[14px] ' + (cards ? 'flex-col' : 'justify-between ' + (list ? 'items-start py-4' : 'items-center'))}>
      <span className="shrink-0 font-medium">{label}</span>
      {cards ? children : <span className={'flex min-w-0 justify-end ' + (list ? '' : 'w-56 max-w-[55%]')}>{children}</span>}
    </div>
  );
}

/** «Подгруппы и финал»: подгруппы сеткой или таблицей ✳ (31.12.2026). */
const inPools = (v: BracketSettings) => systemOf(v.format) === 'pools';
const PLAYS = [{ format: 'pools', label: 'Сеткой', art: 'double_elimination' }, { format: 'group_playoff', label: 'Таблицей', art: 'groups' }] as const;

/** Места, которые разыгрывает сетка ниже финала: в финал выходят Q — она за Q + 1 … 2Q. */
const lowerPlaces = (v: BracketSettings, squad?: Squad) => {
  const q = v.poolCount * v.poolAdvance;
  const last = Math.min(2 * q, squad?.total ?? Infinity);
  return last > q + 1 ? `Места ${q + 1}–${last}` : `Место ${q + 1}`;
};
const hasSheet = (v: BracketSettings) => v.format === 'single_elimination' || v.format === 'double_elimination' || inPools(v);

/** Финал «Подгрупп» тянут после них. */
const FINAL_DRAW = -1;
/** Что в такой системе можно тянуть жребием ✳ (30.12.2026, ENGINE.md «Жеребьёвка групп», «Жеребьёвка сетки»): места группы, подгруппы и
 *  финал, пачки сетки. Первое место группы, первый и второй в сетке — всегда по рейтингу. */
const everyDraw = (v: BracketSettings): { place: number; label: string }[] => {
  const packs = [3, 5, 9, 17].map((n) => ({ place: n, label: `${n}–${n === 3 ? 4 : 2 * n - 2}` }));
  if (v.format === 'groups') return [...Array.from({ length: v.groupSize - 1 }, (_, i) => ({ place: i + 2, label: `${i + 2}-е место` })), { place: 0, label: 'Без рейтинга' }];
  if (inPools(v)) return [{ place: 2, label: 'Подгруппы' }, { place: 0, label: 'Без рейтинга' }, ...(v.format === 'pools' ? [{ place: FINAL_DRAW, label: 'Финал' }] : [])];
  if (v.format === 'single_elimination') return packs;
  return v.format === 'double_elimination' ? [...packs, { place: 33, label: '33–48' }] : [];
};
/** Из них — то, что при таком составе есть кому и между чем тянуть ✳ (31.12.2026). */
export const drawOptions = (v: BracketSettings, squad?: Squad) => {
  if (!squad) return everyDraw(v);
  const groups = groupsOf(v, squad);
  return everyDraw(v).filter(({ place }) => {
    if (v.format === 'groups' && groups < 2) return false;
    if (place === 0) return squad.unrated > 0;
    if (place === FINAL_DRAW) return true;
    return v.format === 'groups' ? squad.total - (place - 1) * groups >= 2 : place < squad.total;
  });
};
/** Сколько человек тянут вместе: число меньше числа групп, иначе это «Все»; групп до четырёх — выбирать не из чего. */
const potOptions = (v: BracketSettings, squad?: Squad) => DRAW_POTS.filter((n) => !n || n < groupsOf(v, squad));

/** Отмеченное, что тянут до сборки расписания (финал — после подгрупп). */
export const drawnPlaces = (v: BracketSettings) => drawOptions(v).map((o) => o.place).filter((p) => p !== FINAL_DRAW && v.drawPlaces.includes(p));
const potLabel = (n: number) => (n ? String(n) : 'Все');
/** Пачку делят на части только в группах и подгруппах: в сетке она задана правилами. */
const hasPots = (v: BracketSettings, squad?: Squad) => (v.format === 'groups' || inPools(v)) && drawnPlaces(v).some((p) => p > 0) && potOptions(v, squad).length > 1;
const drawFacts = (v: BracketSettings, squad?: Squad): [string, string][] => {
  const on = drawOptions(v).filter((o) => v.drawPlaces.includes(o.place));
  if (!on.length) return [];
  return [['Жеребьёвка', on.map((o) => o.label).join(', ')], ...(hasPots(v, squad) ? ([['Тянут вместе', potLabel(v.drawPot)]] as [string, string][]) : [])];
};

/** Настройки системы значениями — без самой системы. */
export function bracketFacts(v: BracketSettings, squad?: Squad): [string, string][] {
  const yes = (on: boolean) => (on ? 'Играются' : 'Не играются');
  return [
    ...(v.format === 'groups' ? ([['В группе', String(v.groupSize)]] as [string, string][]) : []),
    ...drawFacts(v, squad),
    ...(inPools(v)
      ? ([['Подгруппы играют', PLAYS.find((p) => p.format === v.format)!.label], ['Подгрупп', String(v.poolCount)], ['Выходят из подгруппы', String(v.poolAdvance)], ['Финал', FORMAT_LABEL[v.finalFormat]], [lowerPlaces(v, squad), yes(v.lowerFinal)]] as [string, string][])
      : []),
    ...(hasSheet(v) ? ([['Матч за 3-е место', v.thirdPlace ? 'Играется' : 'Не играется'], ['Места ниже 4-го', yes(v.playPlaces)]] as [string, string][]) : []),
  ];
}

/** Выбор карточками со схемой. */
function ArtCards<T extends string>({ label, testId, value, options, onPick }: {
  label: string; testId: string; value: T; onPick: (id: T) => void;
  options: { id: T; label: string; art: (typeof CHOOSABLE_FORMATS)[number]; isDisabled: boolean }[];
}) {
  return (
    <div className="grid grid-cols-2 gap-3" role="group" aria-label={label} data-testid={testId} data-format={value}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            disabled={o.isDisabled}
            aria-pressed={on}
            onClick={() => onPick(o.id)}
            className={
              'flex h-36 cursor-pointer flex-col gap-2 rounded-2xl p-3 text-left ring-inset disabled:cursor-default ' +
              (on ? 'ring-2 ring-qtt-teal' : 'ring-1 ring-neutral-200 hover:ring-2 hover:ring-qtt-teal/40 disabled:opacity-45 disabled:hover:ring-1 disabled:hover:ring-neutral-200')
            }
            data-testid={testId + '-' + o.id}
          >
            <span className="min-h-0 flex-1 [&>svg]:size-full"><FormatArt format={o.art} on={on} /></span>
            <span className="text-[13px] font-semibold">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function bracketRows(v: BracketSettings, onSet: (patch: Partial<BracketSettings>) => void, o: { isDisabled?: boolean; system?: boolean; squad?: Squad } = {}): Rows {
  const { isDisabled = false, system = true, squad } = o;
  // Сменили одно — другое, что стало невозможным, подстраивается сразу.
  const set = (patch: Partial<BracketSettings>) => onSet(fitBracket(bracketOf({ ...v, ...patch }), squad));
  const pick = (label: string, value: string, options: { id: string; label: string }[], onChange: (id: string) => void, testId: string, part?: string): Rows[number] => [
    label, <Picker key={testId} label={label} value={value} options={options} onChange={onChange} isDisabled={isDisabled} testId={testId} />, part,
  ];
  const numbers = (list: readonly number[]) => list.map((n) => ({ id: String(n), label: String(n) }));
  const flag = (label: string, on: boolean, onChange: (v: boolean) => void, testId: string, part: string): Rows[number] => [
    label, (
      <Switch key={testId} isSelected={on} onChange={onChange} isDisabled={isDisabled} aria-label={label} data-testid={testId}>
        <Switch.Content><Switch.Control><Switch.Thumb /></Switch.Control></Switch.Content>
      </Switch>
    ), part,
  ];
  const formats: TournamentFormat[] = v.format === 'manual' ? ['manual'] : [...CHOOSABLE_FORMATS];
  const options = drawOptions(v, squad);
  const drawRows: Rows = options.length ? [
    [DRAW_ROW, (
      <CheckboxGroup
        key="draw"
        aria-label={DRAW_ROW}
        value={options.filter((p) => v.drawPlaces.includes(p.place)).map((p) => String(p.place))}
        onChange={(keys) => set({ drawPlaces: (keys as string[]).map(Number).sort((a, b) => a - b) })}
        isDisabled={isDisabled}
        className="flex flex-col items-start gap-3 [&>*]:mt-0"
        data-testid="params-draw"
      >
        {options.map((p) => (
          <Checkbox key={p.place} value={String(p.place)} data-part={'draw-' + p.place} data-testid={'params-draw-' + p.place}>
            <Checkbox.Content>
              <Checkbox.Control>
                <Checkbox.Indicator />
              </Checkbox.Control>
              <Label className="whitespace-nowrap">{p.label}</Label>
            </Checkbox.Content>
          </Checkbox>
        ))}
      </CheckboxGroup>
    ), 'draw'],
    ...(hasPots(v, squad)
      ? [pick('Тянут вместе', String(v.drawPot), potOptions(v, squad).map((n) => ({ id: String(n), label: potLabel(n) })), (n) => set({ drawPot: Number(n) }), 'params-draw-pot', 'pot')]
      : []),
  ] : [];
  return [
    ...(system ? [pick('Система', systemOf(v.format), formats.map((f) => ({ id: f, label: FORMAT_LABEL[f] })), (f) => set(withFormat(v, f as TournamentFormat)), 'params-format')] : []),
    ...(v.format === 'groups' ? [pick('В группе', String(v.groupSize), numbers(GROUP_SIZES), (n) => set({ groupSize: Number(n) }), 'params-group-size', 'size')] : []),
    ...(inPools(v)
      ? [
          ['Подгруппы играют', (
            <ArtCards
              key="play" label="Подгруппы играют" testId="params-pools-play" value={v.format as 'pools' | 'group_playoff'} onPick={(f) => set(withFormat(v, f))}
              options={PLAYS.map((p) => ({ id: p.format, label: p.label, art: p.art, isDisabled: isDisabled || !systemPossible(p.format, squad) }))}
            />
          ), 'play'] as Rows[number],
          pick('Подгрупп', String(v.poolCount), numbers(isDisabled ? [v.poolCount] : possiblePools(v, squad)), (n) => set({ poolCount: Number(n) }), 'params-pool-count', 'count'),
          pick('Выходят из подгруппы', String(v.poolAdvance), numbers(isDisabled ? [v.poolAdvance] : possibleAdvance(v, squad)), (n) => set({ poolAdvance: Number(n) }), 'params-pool-advance', 'advance'),
          ['Финал', (
            <ArtCards
              key="final" label="Финал" testId="params-final-format" value={v.finalFormat} onPick={(finalFormat) => set({ finalFormat })}
              options={FINAL_FORMATS.map((f) => ({ id: f, label: FORMAT_LABEL[f], art: f, isDisabled: isDisabled || !possibleFinals(v, squad).includes(f) }))}
            />
          ), 'final'] as Rows[number],
          flag(lowerPlaces(v, squad), v.lowerFinal, (lowerFinal) => set({ lowerFinal }), 'params-lower-final', 'lower'),
        ]
      : []),
    ...(hasSheet(v)
      ? [
          flag('Матч за 3-е место', v.thirdPlace, (thirdPlace) => set({ thirdPlace }), 'params-third-place', 'third'),
          flag('Места ниже 4-го', v.playPlaces, (playPlaces) => set({ playPlaces }), 'params-play-places', 'places'),
        ]
      : []),
    ...drawRows,
  ];
}

/** Сменили систему: отметки жребия у каждой свои; у «Групп» размер — только из протоколов. */
export const withFormat = (v: BracketSettings, to: TournamentFormat): Partial<BracketSettings> => {
  return {
    format: to, drawPlaces: systemOf(to) === systemOf(v.format) ? v.drawPlaces : [],
    ...(to === 'groups' && !(GROUP_SIZES as readonly number[]).includes(v.groupSize) ? { groupSize: 4 } : {}),
  };
};

export const bracketOf = (v: BracketSettings): BracketSettings => ({
  format: v.format, groupSize: v.groupSize, poolCount: v.poolCount, poolAdvance: v.poolAdvance, finalFormat: v.finalFormat,
  lowerFinal: v.lowerFinal, playPlaces: v.playPlaces, thirdPlace: v.thirdPlace,
  drawPlaces: v.drawPlaces, drawPot: v.drawPot,
});
/** Настройки, которые можно собрать при таком составе ✳ (31.12.2026). */
export function fitBracket(v: BracketSettings, squad?: Squad): BracketSettings {
  const fit = fitPools(v, squad);
  const places = new Set(drawOptions(fit, squad).map((o) => o.place));
  const pots: readonly number[] = potOptions(fit, squad);
  return { ...fit, drawPlaces: fit.drawPlaces.filter((p) => places.has(p)), drawPot: pots.length > 1 && !pots.includes(fit.drawPot) ? 0 : fit.drawPot };
}
export const sameBracket = (a: BracketSettings, b: BracketSettings) => JSON.stringify(bracketOf(a)) === JSON.stringify(bracketOf(b));
