'use client';

/* Поиск и период для страниц сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел соревнования»: «фильтры по
   датам», «поиск»). Отбор — в адресе: смена периода переписывает `?from=&to=`, поиск — `?q=`, остальные
   параметры сохраняются. Даты — `DateInput` (HeroUI по-русски), а не родное поле: то пишет дату по языку
   браузера. */

import { Button, Popover } from '@heroui/react';
import { ArrowRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { DateInput } from '@/shared/ui/DateInput';

import { hrefWith, type Params } from './calendarParts';
import { PILL, PILL_OFF, PILL_OFF_DARK, PILL_ON, PILL_ON_DARK } from './SiteFrame';

/** Кнопка отбора с окошком (`/calendar`, `/documents`): внутри — чипы-ссылки (`FilterChips`), отбор считает сервер. */
export function FilterPopover({ label, on, testId, children, dark = false }: { label: string; on: boolean; testId: string; children: ReactNode; dark?: boolean }) {
  return (
    <Popover>
      <Popover.Trigger className={`${PILL} cursor-pointer gap-2 ${dark ? (on ? PILL_ON_DARK : PILL_OFF_DARK) : on ? PILL_ON : PILL_OFF}`} data-testid={testId} data-active={String(on)}>
        <SlidersHorizontal className="size-4" aria-hidden />
        <span className="max-md:sr-only">{label}</span>
      </Popover.Trigger>
      <Popover.Content placement="bottom end" className={`w-[min(26rem,calc(100vw-2rem))] rounded-3xl ${dark ? 'bg-sky-900 text-white ring-1 ring-white/10' : ''}`}>
        <Popover.Dialog className="flex flex-col gap-5 p-5" aria-label={label} data-testid={testId + '-panel'}>
          {children}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

/** Строка поиска на тёмной полосе заголовка; `pill` — светлая «таблетка» с круглой кнопкой «Найти» справа
    (`/competitions`, образец «Find a Court»); `id` — у поля, чтобы на него указывала подпись-кнопка в шапке. */
export function SiteSearch({ params, placeholder, testId, pill, id }: { params: Params; placeholder: string; testId: string; pill?: boolean; id?: string }) {
  const router = useRouter();
  const path = usePathname() ?? '/';
  const [q, setQ] = useState(params.q ?? '');
  return (
    <form
      role="search"
      className={
        pill
          ? 'flex w-full items-center gap-3 rounded-full border border-neutral-200 bg-white py-1.5 pr-1.5 pl-5 shadow-[0_1px_2px_color-mix(in_srgb,var(--color-neutral-900)_6%,transparent)] focus-within:border-brand-400'
          : 'mt-2 flex max-w-xl items-center gap-2 border border-white/20 bg-white/5 px-3 focus-within:border-brand-400'
      }
      onSubmit={(e) => {
        e.preventDefault();
        router.push(hrefWith(path, params, { q: q.trim() || undefined, page: undefined }), { scroll: false });
      }}
    >
      <Search className={`shrink-0 ${pill ? 'size-5 text-neutral-400' : 'size-4 text-white/60'}`} aria-hidden />
      <input
        id={id}
        name="q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={`min-w-0 flex-1 border-0 bg-transparent outline-none ${pill ? 'h-11 text-base text-neutral-900 placeholder:text-neutral-400' : 'h-11 text-white placeholder:text-white/50'}`}
        data-testid={testId}
      />
      {pill && (
        <button type="submit" aria-label="Найти" className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-brand-500 text-brand-950 hover:bg-brand-400">
          <ArrowRight className="size-5" aria-hidden />
        </button>
      )}
    </form>
  );
}

/** Период «с — по»: каждая дата сразу уходит в адрес; «×» сбрасывает оба. */
export function PeriodFilter({ params }: { params: Params }) {
  const router = useRouter();
  const path = usePathname() ?? '/';
  const go = (changes: Params) => router.push(hrefWith(path, params, { ...changes, page: undefined }), { scroll: false });
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="hidden w-24 shrink-0 text-xs font-semibold tracking-widest text-neutral-500 uppercase md:block">Даты</span>
      <div className="grid flex-1 grid-cols-2 items-end gap-2 sm:flex sm:flex-none [&_[data-slot=date-picker]]:sm:w-44">
        <DateInput label="С" value={params.from ?? null} onChange={(v) => go({ from: v ?? undefined })} testId="filter-from" />
        <DateInput label="По" value={params.to ?? null} onChange={(v) => go({ to: v ?? undefined })} testId="filter-to" />
      </div>
      {(params.from || params.to) && (
        <Button isIconOnly size="sm" variant="tertiary" aria-label="Сбросить даты" className="self-end" onPress={() => go({ from: undefined, to: undefined })} data-testid="filter-dates-reset">
          <X size={15} />
        </Button>
      )}
    </div>
  );
}
