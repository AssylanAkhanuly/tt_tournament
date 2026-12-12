'use client';

/* Рейтинг судей на сайте — `/rating/referees` ✳ (12.12.2026, просьба владельца продукта; ROLES.md «Посетитель без
   входа», REFEREES.md «Рейтинг судей»). Гостю — место, судья, регион, категория и итог за год. Слагаемых S1…S4,
   журнала и карточки здесь нет: в них штрафы и документы, их видят судьи и комиссия в кабинетах. */

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { pointsText } from '@/entities/referee';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { Picker } from '@/shared/ui/Picker';
import { TableTools } from '@/shared/ui/TableTools';

export type PublicReferee = { id: string; name: string; avatar: string | null; region: string; category: string | null; total: number; place: number | null };

const ALL = 'Все регионы';

const Name = ({ r, sub }: { r: PublicReferee; sub?: boolean }) => (
  <span className="flex min-w-0 items-center gap-2.5">
    <PersonAvatar name={r.name} src={r.avatar} id={r.id} />
    <span className="block min-w-0 leading-tight">
      <span className="block truncate font-medium">{r.name}</span>
      {sub && <span className="block truncate text-[12px] text-neutral-500">{[r.region, r.category].filter(Boolean).join(' · ')}</span>}
    </span>
  </span>
);

// Без места — не в зачёте (п. 6.3 Положения): ниже всех, по итогу.
const place: DataColumn<PublicReferee> = {
  id: 'place', label: 'Место', className: 'w-24', sortValue: (r) => r.place ?? 10_000 - r.total / 1000,
  render: (r) => <span className="font-semibold tabular-nums" data-testid="public-referee-place">{r.place ?? '—'}</span>,
};
const total: DataColumn<PublicReferee> = {
  id: 'total', label: 'Рейтинг', align: 'right', className: 'w-28', descFirst: true, sortValue: (r) => r.total,
  render: (r) => <span className="font-semibold tabular-nums" data-testid="public-referee-total">{pointsText(r.total)}</span>,
};
const WIDE: DataColumn<PublicReferee>[] = [
  place,
  { id: 'name', label: 'Судья', rowHeader: true, className: 'w-[36%]', sortValue: (r) => r.name, render: (r) => <Name r={r} /> },
  { id: 'region', label: 'Регион', sortValue: (r) => r.region || null, render: (r) => <span className="text-neutral-600">{r.region || '—'}</span> },
  { id: 'category', label: 'Категория', sortValue: (r) => r.category, render: (r) => <span className="text-neutral-600">{r.category ?? '—'}</span> },
  total,
];
const NARROW: DataColumn<PublicReferee>[] = [
  { ...place, className: 'w-16' },
  { id: 'name', label: 'Судья', rowHeader: true, sortValue: (r) => r.name, render: (r) => <Name r={r} sub /> },
  { ...total, className: 'w-28' },
];

export function RefereeRatingView({ rows, year, years }: { rows: PublicReferee[]; year: number; years: number[] }) {
  const narrow = useNarrow();
  const router = useRouter();
  const [region, setRegion] = useState(ALL);
  const regions = useMemo(() => [...new Set(rows.map((r) => r.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru')), [rows]);
  return (
    <DataTable
      ariaLabel="Рейтинг судей"
      testId="public-referees"
      rows={rows.filter((r) => region === ALL || r.region === region)}
      columns={narrow ? NARROW : WIDE}
      fixed={narrow}
      getId={(r) => r.id}
      loading={false}
      error={null}
      empty="Никого не нашлось"
      search={{ placeholder: 'Фамилия', text: (r) => r.name, testId: 'public-referees-search' }}
      defaultSort={{ column: 'place', direction: 'ascending' }}
      filters={<TableTools place="filters" groups={[{ label: 'Регион', items: [ALL, ...regions], active: region, onPick: setRegion }]} />}
      actions={
        years.length > 1 && (
          <Picker label="Год" value={String(year)} options={years.map((y) => ({ id: String(y), label: String(y) }))} onChange={(y) => router.push('/rating/referees?year=' + y)} className="w-28" testId="public-referees-year" />
        )
      }
      rowProps={(r) => ({ 'data-testid': 'public-referee-row', 'data-name': r.name })}
    />
  );
}
