'use client';

/* «Журнал платежей» ✳ (09.12.2026, просьба владельца продукта: пункт меню вместо «Видов платежей»): действия раздела
   «Взносы» из журнала действий — кто, что сделал, платёж, детали, когда; новые первыми. Только чтение. */

import { dmy, useFeeJournal, type JournalRow } from '@/entities/fee';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';

const time = (iso: string | null) => (iso ? `${dmy(iso)} ${new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : '');

function Details({ row }: { row: JournalRow }) {
  const shown = row.details.filter((d) => d.label !== 'Состояние');
  if (!shown.length) return <span className="text-neutral-400">—</span>;
  return (
    <span className="flex flex-col gap-0.5 text-[13px]" data-testid="fee-journal-details">
      {shown.map((d, i) => (
        <span key={i}>
          <span className="text-neutral-500">{d.label}: </span>
          {d.before && <span className="text-neutral-400 line-through">{d.before}</span>}
          {d.before && ' '}
          <span className="font-medium">{d.after ?? '—'}</span>
        </span>
      ))}
    </span>
  );
}

export function FeeJournal() {
  const narrow = useNarrow();
  const journal = useFeeJournal();
  const columns: DataColumn<JournalRow>[] = [
    {
      id: 'object',
      label: 'Платёж',
      rowHeader: true,
      sortValue: (r) => r.object,
      render: (r) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{r.object}</span>
          {narrow && (
            <span className="truncate text-[12px] text-neutral-500">
              {r.actionLabel} · {r.who} · {time(r.at)}
            </span>
          )}
        </span>
      ),
    },
    ...(narrow
      ? []
      : ([
          { id: 'action', label: 'Что сделал', sortValue: (r: JournalRow) => r.actionLabel, render: (r: JournalRow) => <span data-testid="fee-journal-action">{r.actionLabel}</span> },
          { id: 'who', label: 'Кто', sortValue: (r: JournalRow) => r.who, render: (r: JournalRow) => r.who },
          { id: 'details', label: 'Детали', render: (r: JournalRow) => <Details row={r} /> },
          { id: 'at', label: 'Когда', align: 'right', sortValue: (r: JournalRow) => r.at, descFirst: true, render: (r: JournalRow) => <span className="whitespace-nowrap text-neutral-600">{time(r.at)}</span> },
        ] as DataColumn<JournalRow>[])),
  ];
  return (
    <DataTable
      ariaLabel="Журнал платежей"
      testId="fee-journal"
      rows={journal.data ?? []}
      columns={columns}
      fixed={narrow}
      getId={(r) => r.id}
      loading={!journal.data && !journal.error}
      error={journal.error ? 'Журнал не загрузился: ' + journal.error : null}
      empty="Записей нет"
      search={{ placeholder: 'Плательщик, действие или кто', text: (r) => `${r.object} ${r.actionLabel} ${r.who}`, testId: 'fee-journal-search' }}
      rowProps={(r) => ({ 'data-testid': 'fee-journal-row', 'data-action': r.action })}
    />
  );
}
