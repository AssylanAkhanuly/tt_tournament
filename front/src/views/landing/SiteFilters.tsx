'use client';

/* Поиск и период для страниц сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел соревнования»: «фильтры по
   датам», «поиск»). Отбор — в адресе: смена периода переписывает `?from=&to=`, поиск — `?q=`, остальные
   параметры сохраняются. Даты — `DateInput` (HeroUI по-русски), а не родное поле: то пишет дату по языку
   браузера. */

import { Button } from '@heroui/react';
import { Search, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { DateInput } from '@/shared/ui/DateInput';

import { hrefWith, type Params } from './calendarParts';

/** Строка поиска на тёмной полосе заголовка. */
export function SiteSearch({ params, placeholder, testId }: { params: Params; placeholder: string; testId: string }) {
  const router = useRouter();
  const path = usePathname() ?? '/';
  const [q, setQ] = useState(params.q ?? '');
  return (
    <form
      role="search"
      className="mt-2 flex max-w-xl items-center gap-2 border border-white/20 bg-white/5 px-3 focus-within:border-brand-400"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(hrefWith(path, params, { q: q.trim() || undefined, page: undefined }), { scroll: false });
      }}
    >
      <Search className="size-4 shrink-0 text-white/60" aria-hidden />
      <input
        name="q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-11 min-w-0 flex-1 border-0 bg-transparent text-white outline-none placeholder:text-white/50"
        data-testid={testId}
      />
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
