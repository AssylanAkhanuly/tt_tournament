'use client';

/* Шаг «Игроки» заявки команды ✳ (29.12.2026, просьба владельца продукта): игроки платформы тем же списком, что у тренера
   региона (`PeopleList`), с поиском. Кого можно взять, решает сервер — того же пола, ещё ни в одной команде сезона. */

import { SearchField, Spinner } from '@heroui/react';
import { useEffect, useState } from 'react';

import { fetchDivisionCandidates, type LeaguePerson } from '@/entities/league';
import { num2 } from '@/entities/rating/lib/format';
import { PeopleList } from '@/shared/ui/PeopleList';

/** «2010 · Алматы · 12,40» — как у тренера региона. */
const details = (p: LeaguePerson) => [p.birthYear, p.region, p.rating === null ? null : num2(Number(p.rating))].filter((x) => x !== null && x !== '').join(' · ');

export function PlayersStep({ divisionId, clubId, max, picked, onChange }: { divisionId: string; clubId?: string; max: number; picked: LeaguePerson[]; onChange: (list: LeaguePerson[]) => void }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<LeaguePerson[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      fetchDivisionCandidates(divisionId, { clubId, q })
        .then((list) => live && (setFound(list), setError('')))
        .catch((e) => live && (setFound([]), setError((e as Error).message)));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [divisionId, clubId, q]);
  return (
    <div className="flex min-h-0 flex-col gap-3" data-testid="club-apply-players-step">
      <div className="flex items-center gap-3">
        <SearchField aria-label="Поиск игроков" value={q} onChange={setQ} className="min-w-0 flex-1">
          <SearchField.Group className="rounded-xl">
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Фамилия или имя" data-testid="club-apply-players-search" />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        <span className="shrink-0 text-sm font-semibold text-sky-950 tabular-nums" data-testid="club-apply-players-count">
          {picked.length} из {max}
        </span>
      </div>
      <div className="h-[19.5rem] overflow-y-auto max-md:h-auto max-md:overflow-visible">
        {error ? (
          <p className="py-6 text-center text-[13px] text-red-600">{error}</p>
        ) : !found ? (
          <Spinner className="mx-auto my-6 block" />
        ) : (
          <PeopleList
            label="Игроки"
            people={found}
            selected={new Set(picked.map((p) => p.id))}
            onChange={(ids) => onChange([...picked.filter((p) => ids.has(p.id)), ...found.filter((p) => ids.has(p.id) && !picked.some((x) => x.id === p.id))].slice(0, max))}
            details={details}
            full={picked.length >= max}
            testId="club-apply-players"
          />
        )}
      </div>
    </div>
  );
}
