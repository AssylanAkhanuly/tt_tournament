'use client';

/* Реестр судей председателя ГСК ✳ (30.11.2026; flows/05 Э5.5; REFEREES.md «Реестр»). Все судьи — общей
   `DataTable` в клиентском режиме (судей сотни, не тысячи): судья с фото, регион учёта, категория — или
   «ждёт подтверждения», если удостоверение ещё не принято, — турниров в наряде, последний турнир и поданные
   документы без решения. Поиск по фамилии; «Фильтры» — «Регион» и «Категория» (первым — «Ждут
   подтверждения», второй рабочий вопрос председателя). Строка открывает карточку судьи (Э5.12).
   Рейтинга R и зачёта в реестре нет — у них свой раздел «Рейтинг судей» (`RefereeRatingTable`, REFEREES.md). */

import { Chip } from '@heroui/react';
import { useMemo, useState } from 'react';

import { day, type RegistryRow } from '@/entities/referee';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { TableTools } from '@/shared/ui/TableTools';

const ALL_REGIONS = 'Все регионы';
const ALL_CATEGORIES = 'Все категории';
const UNCONFIRMED = 'Ждут подтверждения';

function CategoryCell({ row }: { row: RegistryRow }) {
  return row.category ? (
    <span data-testid="registry-category">{row.category.label}</span>
  ) : (
    <Chip size="sm" variant="soft" color="warning" data-testid="registry-category">
      ждёт подтверждения
    </Chip>
  );
}

function Name({ row, sub }: { row: RegistryRow; sub?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <PersonAvatar name={row.name} src={row.avatar} id={row.id} />
      <span className="block min-w-0 leading-tight">
        <span className="block truncate font-medium">{row.name}</span>
        {sub && <span className="block truncate text-[12px] text-neutral-500">{[row.region, row.category?.label ?? 'ждёт подтверждения'].filter(Boolean).join(' · ')}</span>}
      </span>
    </span>
  );
}

const Pending = ({ n }: { n: number }) =>
  n ? (
    <Chip size="sm" variant="soft" color="accent" data-testid="registry-pending">
      {n} на проверке
    </Chip>
  ) : (
    <span className="text-neutral-400">—</span>
  );

const WIDE: DataColumn<RegistryRow>[] = [
  { id: 'name', label: 'Судья', rowHeader: true, className: 'w-[26%]', sortValue: (r) => r.name, render: (r) => <Name row={r} /> },
  { id: 'region', label: 'Регион', sortValue: (r) => r.region || null, render: (r) => <span className="text-neutral-600">{r.region || '—'}</span> },
  { id: 'category', label: 'Категория', sortValue: (r) => r.category?.points ?? -1, descFirst: true, render: (r) => <CategoryCell row={r} /> },
  { id: 'tournaments', label: 'Турниров', align: 'right', className: 'w-24', sortValue: (r) => r.tournaments, descFirst: true, render: (r) => <span className="tabular-nums">{r.tournaments}</span> },
  {
    id: 'last',
    label: 'Последний турнир',
    sortValue: (r) => r.last?.startsAt ?? null,
    descFirst: true,
    render: (r) =>
      r.last ? (
        <span className="block min-w-0 leading-tight">
          <span className="block truncate">{r.last.name}</span>
          <span className="block text-[12px] tabular-nums text-neutral-500">{day(r.last.startsAt)}</span>
        </span>
      ) : (
        <span className="text-neutral-400">—</span>
      ),
  },
  { id: 'pending', label: 'Документы', className: 'w-36', sortValue: (r) => r.pending, descFirst: true, render: (r) => <Pending n={r.pending} /> },
];

const NARROW: DataColumn<RegistryRow>[] = [
  { id: 'name', label: 'Судья', rowHeader: true, sortValue: (r) => r.name, render: (r) => <Name row={r} sub /> },
  { id: 'tournaments', label: 'Турниров', align: 'right', className: 'w-20', sortValue: (r) => r.tournaments, descFirst: true, render: (r) => <span className="tabular-nums">{r.tournaments}</span> },
];

export function RegistryTable({ rows, loading, error, onOpen }: {
  rows: RegistryRow[];
  loading: boolean;
  error: string | null;
  onOpen: (id: string) => void;
}) {
  const narrow = useNarrow();
  const [region, setRegion] = useState(ALL_REGIONS);
  const [category, setCategory] = useState(ALL_CATEGORIES);
  const regions = useMemo(() => [...new Set(rows.map((r) => r.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru')), [rows]);
  const categories = useMemo(
    () => [...new Map(rows.filter((r) => r.category).map((r) => [r.category!.id, r.category!])).values()].sort((a, b) => a.points - b.points).map((c) => c.label),
    [rows],
  );
  const shown = rows.filter(
    (r) =>
      (region === ALL_REGIONS || r.region === region) &&
      (category === ALL_CATEGORIES || (category === UNCONFIRMED ? !r.category : r.category?.label === category)),
  );

  return (
    <DataTable
      ariaLabel="Реестр судей"
      testId="registry"
      rows={shown}
      columns={narrow ? NARROW : WIDE}
      fixed={narrow}
      getId={(r) => r.id}
      loading={loading}
      error={error ? 'Реестр не загрузился: ' + error : null}
      empty="Никого не нашлось"
      search={{ placeholder: 'Фамилия', text: (r) => r.name, testId: 'registry-search' }}
      defaultSort={{ column: 'name', direction: 'ascending' }}
      filters={
        <TableTools
          place="filters"
          groups={[
            { label: 'Регион', items: [ALL_REGIONS, ...regions], active: region, onPick: setRegion },
            { label: 'Категория', items: [ALL_CATEGORIES, UNCONFIRMED, ...categories], active: category, onPick: setCategory },
          ]}
        />
      }
      onRowAction={(r) => onOpen(r.id)}
      rowProps={(r) => ({ 'data-testid': 'registry-row', 'data-name': r.name, 'data-category': r.category?.id ?? 'none' })}
    />
  );
}
