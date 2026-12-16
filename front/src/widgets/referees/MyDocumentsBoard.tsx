'use client';

/* «Документы» кабинета судьи ✳ (30.11.2026; flows/00j Э0.8 «Загрузить удостоверение», Э0.11 «Награды и
   документы»; REFEREES.md «Документы»). Сверху — своя строка реестра (`RegistryCard`): категория и чем
   подтверждена; пока удостоверение не принято и не подано — на ней «Загрузить удостоверение». Ниже —
   свои документы таблицей: вид и название (после решения — баллы или причина отказа), дата, состояние.
   «Добавить документ» — справа над таблицей; документ ложится черновиком, у черновика в строке «Подать»
   и «Удалить» (добавить можно в любой момент, подать — когда готов). Поданный не правится и не удаляется. */

import { Button, Spinner, Tooltip } from '@heroui/react';
import { FileText, Plus, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';

import {
  day,
  deleteDocument,
  DocumentStatusChip,
  pointsText,
  submitDocument,
  useCatalog,
  useMyReferee,
  type RefereeDocument,
} from '@/entities/referee';
import { DocumentUploadDialog } from '@/features/referee-document-upload';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';

import { RegistryCard } from './RegistryCard';

function Lead({ doc }: { doc: RefereeDocument }) {
  return (
    <span className="block min-w-0 leading-tight">
      <span className="block truncate font-medium">{doc.title}</span>
      <span className="block truncate text-[12px] text-neutral-500">
        {doc.kindLabel}
        {doc.categoryLabel && ' · ' + doc.categoryLabel}
      </span>
      {doc.status === 'accepted' && <span className="block text-[12px] text-green-700">баллов: {pointsText(doc.points)}</span>}
      {doc.status === 'rejected' && (
        <span className="block text-[12px] text-red-600" data-testid="my-document-reason">
          {doc.reason}
        </span>
      )}
    </span>
  );
}

function Actions({ doc, busy, onSubmit, onDelete }: { doc: RefereeDocument; busy: boolean; onSubmit: () => void; onDelete: () => void }) {
  return (
    <span className="flex items-center justify-end gap-1">
      <Tooltip>
        <a href={doc.fileUrl} target="_blank" rel="noreferrer" aria-label="Файл" className="inline-flex size-9 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100" data-testid="my-document-file">
          <FileText size={16} />
        </a>
        <Tooltip.Content>{doc.fileName}</Tooltip.Content>
      </Tooltip>
      {doc.status === 'draft' && (
        <>
          <Button isIconOnly variant="ghost" aria-label="Удалить" className="rounded-xl text-neutral-500" isDisabled={busy} onPress={onDelete} data-testid="my-document-delete">
            <Trash2 size={16} />
          </Button>
          <Button size="sm" variant="primary" className="rounded-xl" isDisabled={busy} onPress={onSubmit} data-testid="my-document-submit">
            Подать
          </Button>
        </>
      )}
    </span>
  );
}

/** `embedded` ✳ (08.12.2026, решение владельца продукта: документы подаются из своего профиля судьи) — только
    карточка «Документы» без страницы и строки реестра: её кладёт `RefereeProfileView` под профиль. «Загрузить
    удостоверение» тогда стоит рядом с «Добавить документ». */
export function MyDocumentsBoard({ embedded = false }: { embedded?: boolean } = {}) {
  const narrow = useNarrow();
  const me = useMyReferee();
  const catalog = useCatalog();
  const [dialog, setDialog] = useState<{ kind?: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(id: string, run: () => Promise<unknown>) {
    setBusy(id);
    setError(null);
    try {
      await run();
      me.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (me.error) return <p className="p-6 text-[13px] text-red-600" data-testid="my-documents-error">{me.error}</p>;
  if (!me.data) return <Spinner className="m-auto self-center" />;
  const docs = me.data.documents;
  const certificateOnReview = docs.some((d) => d.kind === 'category' && (d.status === 'draft' || d.status === 'submitted'));

  const columns: DataColumn<RefereeDocument>[] = [
    { id: 'title', label: 'Документ', rowHeader: true, sortValue: (d) => d.title, render: (d) => <Lead doc={d} /> },
    ...(narrow
      ? []
      : [{ id: 'date', label: 'Дата', className: 'w-28', sortValue: (d: RefereeDocument) => d.eventDate, render: (d: RefereeDocument) => <span className="tabular-nums text-neutral-600">{day(d.eventDate)}</span> }]),
    { id: 'status', label: 'Состояние', className: narrow ? 'w-28' : 'w-40', render: (d) => <DocumentStatusChip doc={d} /> },
    {
      id: 'actions',
      label: '',
      align: 'right',
      className: narrow ? 'w-36' : 'w-48',
      render: (d) => (
        <Actions doc={d} busy={busy === d.id} onSubmit={() => void act(d.id, () => submitDocument(d.id))} onDelete={() => void act(d.id, () => deleteDocument(d.id))} />
      ),
    },
  ];

  const uploadCertificate =
    !me.data.category && !certificateOnReview ? (
      <Button variant="primary" className="rounded-xl" onPress={() => setDialog({ kind: 'category' })} data-testid="upload-certificate">
        <Upload size={15} /> Загрузить удостоверение
      </Button>
    ) : undefined;

  const panel = (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-neutral-200/80 bg-white" data-testid={embedded ? 'my-documents' : undefined}>
      <h2 className="m-0 px-5 pt-5 pb-3 text-[15px] font-semibold">Документы</h2>
      {error && (
        <p className="px-5 pb-2 text-[13px] text-red-600" role="alert" data-testid="my-document-error">
          {error}
        </p>
      )}
      <DataTable
        ariaLabel="Мои документы"
        testId="my-documents-table"
        rows={docs}
        columns={columns}
        fixed={narrow}
        getId={(d) => d.id}
        empty="Документов пока нет"
        actions={
          <span className="flex items-center gap-2">
            {embedded && uploadCertificate}
            <Button variant="secondary" className="rounded-xl" onPress={() => setDialog({})} data-testid="upload-open">
              <Plus size={15} /> Добавить документ
            </Button>
          </span>
        }
        rowProps={(d) => ({ 'data-testid': 'my-document-row', 'data-title': d.title, 'data-status': d.status })}
      />
    </section>
  );
  const dialogEl = (
    <DocumentUploadDialog
      key={dialog?.kind ?? 'any'}
      catalog={catalog.data}
      isOpen={dialog !== null}
      initialKind={dialog?.kind}
      onOpenChange={(open) => !open && setDialog(null)}
      onCreated={() => me.reload()}
    />
  );

  if (embedded)
    return (
      <>
        {panel}
        {dialogEl}
      </>
    );
  return (
    <div className="h-full min-h-0 overflow-y-auto bg-neutral-100 md:bg-transparent" data-testid="my-documents">
      <div className="flex flex-col gap-4 p-4 max-md:pb-24">
        <RegistryCard row={me.data} action={uploadCertificate} />
        {panel}
      </div>
      {dialogEl}
    </div>
  );
}
