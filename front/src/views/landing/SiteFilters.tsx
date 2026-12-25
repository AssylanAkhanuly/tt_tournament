'use client';

/* Кнопка отбора страниц сайта ✳ (03.12.2026; ✳ 20.12.2026 — новый вид). Отбор живёт в адресе, считает его сервер. */

import { Dropdown, Popover } from '@heroui/react';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';

import { hrefWith, type Params } from './calendarParts';

import { FIELD_BUTTON, FIELD_OFF, FIELD_ON } from './SiteFrame';

/** Кнопка отбора с окошком (`/calendar`, `/documents`): внутри — чипы-ссылки (`FilterChips`), отбор считает сервер. */
export function FilterPopover({ label, on, testId, children }: { label: string; on: boolean; testId: string; children: ReactNode }) {
  return (
    <Popover>
      <Popover.Trigger className={`${FIELD_BUTTON} ${on ? FIELD_ON : FIELD_OFF}`} data-testid={testId} data-active={String(on)}>
        {label}
      </Popover.Trigger>
      <Popover.Content placement="bottom start" className={`max-h-[min(34rem,70dvh)] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-[24px] bg-white text-sky-950`}>
        <Popover.Dialog className="flex flex-col gap-6 p-6" aria-label={label} data-testid={testId + '-panel'}>
          {children}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

/** Группа отбора меню «Фильтр»: подпись, параметр адреса и значения (`[значение, подпись]`; первым идёт «Все» — без параметра). */
export type FilterMenuGroup = { label: string; name: string; options: [string, string][] };

const MENU_BOX = 'min-w-60 rounded-[14px] bg-white p-1.5 text-sky-950 shadow-[0_18px_44px_-18px_color-mix(in_srgb,var(--color-sky-950)_55%,transparent)]';
const MENU_ITEM = 'flex cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5 text-[15px] outline-none data-[focused]:bg-neutral-100 data-[hovered]:bg-neutral-100';

/** Одна кнопка «Фильтр» с выпадающим меню ✳ 25.12.2026 (просьба владельца продукта: «одна кнопка с многоуровневым меню»): группы — строками,
 *  у каждой подменю значений с галочкой у выбранного; выбор меняет адрес (отбор считает сервер), «Сбросить» снимает всё. Образец — `FilterMenu`
 *  кабинетов (`shared/kit/app/domain.tsx`), вид — сайта. */
export function SiteFilterMenu({ groups, base, params, testId }: { groups: FilterMenuGroup[]; base: string; params: Params; testId: string }) {
  const router = useRouter();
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
              const shown = g.options.find(([v]) => v === current)?.[1] ?? 'Все';
              return (
                <Dropdown.SubmenuTrigger key={g.name}>
                  <Dropdown.Item textValue={g.label} className={MENU_ITEM} data-testid={`${testId}-group`} data-group={g.name}>
                    <span className="flex-1 font-medium">{g.label}</span>
                    <span className="max-w-[120px] truncate text-[13px] text-sky-950/55">{shown}</span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-sky-950/45" />
                  </Dropdown.Item>
                  <Dropdown.Popover offset={6} className={MENU_BOX}>
                    <Dropdown.Menu aria-label={g.label} className="flex max-h-[min(60vh,26rem)] flex-col overflow-y-auto outline-none" onAction={(key) => go({ [g.name]: key === '' || key === 'all' ? undefined : String(key) })}>
                      {[['all', 'Все'] as [string, string], ...g.options].map(([v, text]) => {
                        const picked = (v === 'all' ? '' : v) === current;
                        return (
                          <Dropdown.Item key={v} id={v} textValue={text} className={MENU_ITEM} data-testid={`${testId}-option`} data-group={g.name} data-value={v === 'all' ? '' : v}>
                            <span className="flex-1">{text}</span>
                            {picked && <Check aria-hidden className="size-4 shrink-0 text-sky-950" />}
                          </Dropdown.Item>
                        );
                      })}
                    </Dropdown.Menu>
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
