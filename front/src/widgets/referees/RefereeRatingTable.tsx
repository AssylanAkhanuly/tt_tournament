'use client';

/* Рейтинг-лист судей ✳ (07.12.2026; TZ.md §7.2 «Рейтинг судей открыт судьям», flows/05 Э5.5; REFEREES.md «Рейтинг
   судей»). Все судьи реестра за выбранный год — общей `DataTable` в клиентском режиме: место (только в зачёте),
   судья, регион, категория, S1…S4 и R. Порядок по умолчанию — по месту, как в Положении (п. 6.4); не в зачёте —
   без места, ниже. Считает сервер; экран только показывает. Год — выбором справа в полосе над таблицей.
   Комиссии ✳ (08.12.2026) у имени — «N на проверке» (поданные документы, решаются в карточке судьи) и отбор
   «Документы»; судьям это число сервер не отдаёт. */

import { Chip } from '@heroui/react';
import { useMemo, useState } from 'react';

import { pointsText, type RefereeRatingRow } from '@/entities/referee';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { Picker } from '@/shared/ui/Picker';
import { TableTools } from '@/shared/ui/TableTools';

const ALL_REGIONS = 'Все регионы';
const IN_COUNT = 'В зачёте';
const ALL = 'Все';
const ON_REVIEW = 'Есть на проверке';

/** Порядок по месту: в зачёте — по месту, дальше остальные по R. */
const order = (r: RefereeRatingRow) => (r.place ?? 10_000 - r.total / 1000);

function Place({ row }: { row: RefereeRatingRow }) {
  return row.place === null ? (
    <span className="text-neutral-400" data-testid="referee-rating-place">—</span>
  ) : (
    <span
      className={'grid size-7 place-items-center rounded-lg text-[13px] font-semibold tabular-nums ' + (row.place <= 3 ? 'bg-brand-50 text-brand-900' : 'text-neutral-600')}
      data-testid="referee-rating-place"
    >
      {row.place}
    </span>
  );
}

function Name({ row, sub }: { row: RefereeRatingRow; sub?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <PersonAvatar name={row.name} src={row.avatar} id={row.id} />
      <span className="block min-w-0 leading-tight">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium">{row.name}</span>
          {!!row.pending && (
            <Chip size="sm" variant="soft" color="accent" className="shrink-0" data-testid="referee-rating-pending">
              {row.pending} на проверке
            </Chip>
          )}
        </span>
        {sub && <span className="block truncate text-[12px] text-neutral-500">{[row.region, row.category].filter(Boolean).join(' · ')}</span>}
      </span>
    </span>
  );
}

const score = (id: 's1' | 's2' | 's3' | 's4', label: string): DataColumn<RefereeRatingRow> => ({
  id,
  label,
  align: 'right',
  className: 'w-16',
  descFirst: true,
  sortValue: (r) => r[id],
  render: (r) => <span className={'tabular-nums ' + (r[id] ? 'text-neutral-700' : 'text-neutral-400')} data-testid={'referee-rating-' + id}>{pointsText(r[id])}</span>,
});

const total: DataColumn<RefereeRatingRow> = {
  id: 'total',
  label: 'R',
  align: 'right',
  className: 'w-20',
  descFirst: true,
  sortValue: (r) => r.total,
  render: (r) => <span className="font-semibold tabular-nums" data-testid="referee-rating-total">{pointsText(r.total)}</span>,
};

const place: DataColumn<RefereeRatingRow> = { id: 'place', label: 'Место', className: 'w-20', sortValue: order, render: (r) => <Place row={r} /> };

const WIDE: DataColumn<RefereeRatingRow>[] = [
  place,
  { id: 'name', label: 'Судья', rowHeader: true, className: 'w-[26%]', sortValue: (r) => r.name, render: (r) => <Name row={r} /> },
  { id: 'region', label: 'Регион', sortValue: (r) => r.region || null, render: (r) => <span className="text-neutral-600">{r.region || '—'}</span> },
  { id: 'category', label: 'Категория', sortValue: (r) => r.s2, descFirst: true, render: (r) => <span className="text-neutral-600">{r.category ?? '—'}</span> },
  score('s1', 'S1'),
  score('s2', 'S2'),
  score('s3', 'S3'),
  score('s4', 'S4'),
  total,
];

const NARROW: DataColumn<RefereeRatingRow>[] = [
  { ...place, className: 'w-14' },
  { id: 'name', label: 'Судья', rowHeader: true, sortValue: (r) => r.name, render: (r) => <Name row={r} sub /> },
  total,
];

export function RefereeRatingTable({ rows, loading, error, year, years, onYear, onOpen }: {
  rows: RefereeRatingRow[];
  loading: boolean;
  error: string | null;
  year: number;
  years: number[];
  onYear: (year: number) => void;
  onOpen: (id: string) => void;
}) {
  const narrow = useNarrow();
  const [region, setRegion] = useState(ALL_REGIONS);
  const [count, setCount] = useState(ALL);
  const [docs, setDocs] = useState(ALL);
  // Число поданных документов приходит только комиссии — у судьи этого отбора нет.
  const commission = rows.some((r) => r.pending !== undefined);
  const regions = useMemo(() => [...new Set(rows.map((r) => r.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru')), [rows]);
  const shown = rows.filter((r) => (region === ALL_REGIONS || r.region === region) && (count === ALL || r.counted) && (docs === ALL || !!r.pending));

  return (
    <DataTable
      ariaLabel="Рейтинг судей"
      testId="referee-rating"
      rows={shown}
      columns={narrow ? NARROW : WIDE}
      fixed={narrow}
      getId={(r) => r.id}
      loading={loading}
      error={error ? 'Рейтинг не загрузился: ' + error : null}
      empty="Никого не нашлось"
      search={{ placeholder: 'Фамилия', text: (r) => r.name, testId: 'referee-rating-search' }}
      defaultSort={{ column: 'place', direction: 'ascending' }}
      filters={
        <TableTools
          place="filters"
          groups={[
            { label: 'Зачёт', items: [ALL, IN_COUNT], active: count, onPick: setCount },
            { label: 'Регион', items: [ALL_REGIONS, ...regions], active: region, onPick: setRegion },
            ...(commission ? [{ label: 'Документы', items: [ALL, ON_REVIEW], active: docs, onPick: setDocs }] : []),
          ]}
        />
      }
      actions={
        <Picker
          label="Год"
          value={String(year)}
          options={years.map((y) => ({ id: String(y), label: String(y) }))}
          onChange={(id) => onYear(Number(id))}
          className="w-28"
          testId="referee-rating-year"
        />
      }
      onRowAction={(r) => onOpen(r.id)}
      rowProps={(r) => ({ 'data-testid': 'referee-rating-row', 'data-name': r.name, 'data-counted': r.counted ? 'yes' : 'no', 'data-pending': String(r.pending ?? 0) })}
    />
  );
}
