'use client';

/* Кнопка отбора страниц сайта ✳ (03.12.2026; ✳ 20.12.2026 — новый вид). Отбор живёт в адресе, считает его сервер. */

import { Dropdown } from '@heroui/react';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { useNarrow } from '@/shared/lib/useNarrow';

import { hrefWith, type Params } from './calendarParts';

import { FIELD_BUTTON, FIELD_OFF, FIELD_ON } from './SiteFrame';

/** Группа отбора меню «Фильтр»: подпись, параметр адреса и значения (`[значение, подпись]`; первым идёт «Все» — без параметра; `all` — другая его подпись). */
export type FilterMenuGroup = { label: string; name: string; options: [string, string][]; all?: string };

const MENU_BOX = 'min-w-60 rounded-[0.875rem] bg-white p-1.5 text-sky-950 shadow-[0_18px_44px_-18px_color-mix(in_srgb,var(--color-sky-950)_55%,transparent)]';
const MENU_ITEM = 'flex cursor-pointer items-center gap-3 rounded-[0.625rem] px-3 py-2.5 text-[0.9375rem] outline-none data-[focused]:bg-neutral-100 data-[hovered]:bg-neutral-100';

type Go = (changes: Params) => void;

/** Значения одной группы с галочкой у выбранного. */
function Options({ group: g, params, go, testId }: { group: FilterMenuGroup; params: Params; go: Go; testId: string }) {
  const current = params[g.name] ?? '';
  return (
    <Dropdown.Menu aria-label={g.label} className="flex max-h-[min(60vh,26rem)] flex-col overflow-y-auto outline-none" onAction={(key) => go({ [g.name]: key === 'all' ? undefined : String(key) })}>
      {[['all', g.all ?? 'Все'] as [string, string], ...g.options].map(([v, text]) => (
        <Dropdown.Item key={v} id={v} textValue={text} className={MENU_ITEM} data-testid={`${testId}-option`} data-group={g.name} data-value={v === 'all' ? '' : v}>
          <span className="flex-1">{text}</span>
          {(v === 'all' ? '' : v) === current && <Check aria-hidden className="size-4 shrink-0 text-sky-950" />}
        </Dropdown.Item>
      ))}
    </Dropdown.Menu>
  );
}

/** Отбор из одной группы ✳ 28.12.2026 («Возраст» у команд): значения — сразу списком, выбранное видно на кнопке. */
export function SiteFilterSelect({ group: g, base, params, testId }: { group: FilterMenuGroup; base: string; params: Params; testId: string }) {
  const router = useRouter();
  const current = params[g.name] ?? '';
  return (
    <Dropdown>
      <Dropdown.Trigger className={`${FIELD_BUTTON} gap-2 ${current ? FIELD_ON : FIELD_OFF}`} data-testid={testId} data-value={current}>
        {g.label}: {g.options.find(([v]) => v === current)?.[1] ?? g.all ?? 'Все'}
        <ChevronDown aria-hidden className="size-4" />
      </Dropdown.Trigger>
      <Dropdown.Popover placement="bottom start" offset={8} className={MENU_BOX}>
        <Options group={g} params={params} go={(changes) => router.push(hrefWith(base, params, changes), { scroll: false })} testId={testId} />
      </Dropdown.Popover>
    </Dropdown>
  );
}

/** Одна кнопка «Фильтр» с выпадающим меню ✳ 25.12.2026 (просьба владельца продукта: «одна кнопка с многоуровневым меню»): группы — строками,
 *  у каждой подменю значений с галочкой у выбранного; выбор меняет адрес (отбор считает сервер), «Сбросить» снимает всё. Образец — `FilterMenu`
 *  кабинетов (`shared/kit/app/domain.tsx`), вид — сайта. */
export function SiteFilterMenu({ groups, base, params, testId }: { groups: FilterMenuGroup[]; base: string; params: Params; testId: string }) {
  const router = useRouter();
  // Подменю сбоку на телефоне уходило за край экрана — там оно открывается под строкой.
  const narrow = useNarrow();
  const go = (changes: Params) => router.push(hrefWith(base, params, { ...changes, page: undefined }), { scroll: false });
  const on = groups.filter((g) => params[g.name]).length;
  return (
    <Dropdown>
      <Dropdown.Trigger className={`${FIELD_BUTTON} gap-2 ${on ? FIELD_ON : FIELD_OFF}`} data-testid={testId} data-active={String(on > 0)}>
        {on ? `Фильтр · ${on}` : 'Фильтр'}
        <ChevronDown aria-hidden className="size-4" />
      </Dropdown.Trigger>
      <Dropdown.Popover placement="bottom start" offset={8} className={MENU_BOX}>
        <Dropdown.Menu aria-label="Фильтр" className="flex flex-col outline-none" data-testid={testId + '-menu'}>
          {[
            ...groups.map((g) => {
              const current = params[g.name] ?? '';
              const shown = g.options.find(([v]) => v === current)?.[1] ?? g.all ?? 'Все';
              return (
                <Dropdown.SubmenuTrigger key={g.name}>
                  <Dropdown.Item textValue={g.label} className={MENU_ITEM} data-testid={`${testId}-group`} data-group={g.name}>
                    <span className="flex-1 font-medium">{g.label}</span>
                    <span className="max-w-[9.375rem] truncate text-[0.8125rem] text-sky-950/55">{shown}</span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-sky-950/45" />
                  </Dropdown.Item>
                  <Dropdown.Popover offset={narrow ? 2 : 6} placement={narrow ? 'bottom end' : 'end top'} className={MENU_BOX}>
                    <Options group={g} params={params} go={go} testId={testId} />
                  </Dropdown.Popover>
                </Dropdown.SubmenuTrigger>
              );
            }),
            ...(on
              ? [<Dropdown.Item key="reset" id="reset" textValue="Сбросить" className={`${MENU_ITEM} text-sky-950/60`} onAction={() => go(Object.fromEntries(groups.map((g) => [g.name, undefined])))} data-testid={`${testId}-reset`}>Сбросить</Dropdown.Item>]
              : []),
          ]}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
