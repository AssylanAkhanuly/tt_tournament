'use client';

/* Документы на проверке ✳ (30.11.2026; flows/05 Э5.6; REFEREES.md «Документы»). Таблица — тот же приём,
   что у судей: поиск по фамилии и документу, сортировка по столбцу, новые сверху. Столбцы: судья и документ
   (фото; под фамилией — сам документ, а после решения — «принят с баллами» или причина отказа: решение
   остаётся на строке), вид, подан, к начислению (подсказка сервера или принятые баллы), решение.
   «Фильтры» — «Вид» (все, удостоверения, семинары — S3, награды и коллегия — S4) и «Решение». Плиток и
   счётчиков нет. Строка открывает разбор (`DocumentReviewPanel`). Тот же виджет стоит в карточке судьи —
   там без колонки судьи (`withReferee={false}`). */

import { useState } from 'react';

import { day, DocumentStatusChip, pointsText, type RefereeDocument } from '@/entities/referee';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { TableTools } from '@/shared/ui/TableTools';

const KINDS: [string, (d: RefereeDocument) => boolean][] = [
  ['Все документы', () => true],
  ['Удостоверения', (d) => d.component === 'S2'],
  ['Семинары', (d) => d.component === 'S3'],
  ['Награды и коллегия', (d) => d.component === 'S4'],
];
const DECISIONS: [string, (d: RefereeDocument) => boolean][] = [
  ['Все', () => true],
  ['Ждут решения', (d) => d.status === 'submitted'],
  ['Решённые', (d) => d.status === 'accepted' || d.status === 'rejected'],
];

/** Под заголовком строки: пока решения нет — сам документ, после — решение (Э5.6 «решение остаётся на строке»). */
function Outcome({ doc }: { doc: RefereeDocument }) {
  if (doc.status === 'accepted')
    return <span className="block truncate text-[12px] text-green-700">{doc.title} · принят, баллов: {pointsText(doc.points)}</span>;
  if (doc.status === 'rejected')
    return <span className="block truncate text-[12px] text-red-600" data-testid="document-reason">{doc.title} · отклонён: {doc.reason}</span>;
  return <span className="block truncate text-[12px] text-neutral-500">{doc.title}</span>;
}

function Lead({ doc, withReferee }: { doc: RefereeDocument; withReferee: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {withReferee && <PersonAvatar name={doc.referee.name} src={doc.referee.avatar} id={doc.referee.id} />}
      <span className="block min-w-0 leading-tight">
        <span className="block truncate font-medium">{withReferee ? doc.referee.name : doc.kindLabel}</span>
        <Outcome doc={doc} />
      </span>
    </span>
  );
}

const points = (d: RefereeDocument) => (d.status === 'accepted' ? d.points : d.suggested);

function columns(withReferee: boolean, narrow: boolean): DataColumn<RefereeDocument>[] {
  const lead: DataColumn<RefereeDocument> = {
    id: 'lead',
    label: withReferee ? 'Судья и документ' : 'Документ',
    rowHeader: true,
    className: narrow ? undefined : 'w-[34%]',
    sortValue: (d) => (withReferee ? d.referee.name : d.kindLabel),
    render: (d) => <Lead doc={d} withReferee={withReferee} />,
  };
  const status: DataColumn<RefereeDocument> = { id: 'status', label: 'Решение', className: narrow ? 'w-32' : 'w-40', render: (d) => <DocumentStatusChip doc={d} /> };
  if (narrow) return [lead, status];
  return [
    lead,
    ...(withReferee ? [{ id: 'kind', label: 'Вид', sortValue: (d: RefereeDocument) => d.kindLabel, render: (d: RefereeDocument) => <span className="text-neutral-600">{d.kindLabel}</span> }] : []),
    { id: 'submitted', label: 'Подан', className: 'w-28', sortValue: (d) => d.submittedAt ?? d.createdAt, descFirst: true, render: (d) => <span className="tabular-nums text-neutral-600">{day(d.submittedAt)}</span> },
    { id: 'points', label: 'К начислению', align: 'right', className: 'w-32', sortValue: points, descFirst: true, render: (d) => <span className="tabular-nums">{pointsText(points(d))}</span> },
    status,
  ];
}

export function DocumentsTable({ rows, loading, error, onOpen, withReferee = true, testId = 'documents' }: {
  rows: RefereeDocument[];
  loading: boolean;
  error: string | null;
  onOpen: (d: RefereeDocument) => void;
  withReferee?: boolean;
  testId?: string;
}) {
  const narrow = useNarrow();
  const [kind, setKind] = useState(KINDS[0][0]);
  const [decision, setDecision] = useState(DECISIONS[0][0]);
  const byKind = KINDS.find(([l]) => l === kind)![1];
  const byDecision = DECISIONS.find(([l]) => l === decision)![1];
  return (
    <DataTable
      ariaLabel="Документы судей"
      testId={testId}
      rows={rows.filter((d) => byKind(d) && byDecision(d))}
      columns={columns(withReferee, narrow)}
      fixed={narrow}
      getId={(d) => d.id}
      loading={loading}
      error={error ? 'Документы не загрузились: ' + error : null}
      empty="Документов нет"
      search={{ placeholder: withReferee ? 'Фамилия или документ' : 'Документ', text: (d) => d.referee.name + ' ' + d.title + ' ' + d.kindLabel, testId: testId + '-search' }}
      defaultSort={narrow ? undefined : { column: 'submitted', direction: 'descending' }}
      filters={
        <TableTools
          place="filters"
          groups={[
            { label: 'Вид', items: KINDS.map(([l]) => l), active: kind, onPick: setKind },
            { label: 'Решение', items: DECISIONS.map(([l]) => l), active: decision, onPick: setDecision },
          ]}
        />
      }
      onRowAction={onOpen}
      rowProps={(d) => ({ 'data-testid': 'document-row', 'data-title': d.title, 'data-status': d.status, 'data-referee': d.referee.name })}
    />
  );
}
