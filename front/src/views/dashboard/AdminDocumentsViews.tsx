'use client';

/* «Документы» кабинета администратора федерации ✳ (03.12.2026, «ТЗ новый сайт» — «Документы»; SITE.md «Документы и
   галерея»; сервер — `src/server/site/documents.ts`).

   - Список — таблица: документ (название, под ним категория, дата, формат и размер; у перенесённого со старого
     сайта — пометка), состояние, «Опубликовать» / «Снять» ровной ширины. Отбор — категория, год, состояние;
     поиск — по названию. Строка открывает окно документа.
   - Окно: название, категория, год, дата; у нового — файл (форматы и предел — в самой кнопке выбора). У
     заведённого — текущий файл ссылкой, «Заменить файл» (прежний уходит в «Прежние версии», список ниже) и
     «Удалить» с подтверждением. */

import { AlertDialog, Button, Chip, Input, Label, Modal, TextField } from '@heroui/react';
import { Download, FilePlus2, FileUp, Plus, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import {
  createDocument,
  deleteDocument,
  fetchDocuments,
  MediaRequestError,
  replaceDocumentFile,
  setDocumentPublished,
  updateDocument,
  type AdminDocument,
  type DocumentFields,
} from '@/entities/site-media';
import { useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABEL, fileSizeLabel, type DocumentCategory } from '@/shared/lib/siteMedia';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { DateInput } from '@/shared/ui/DateInput';
import { AlertSheet, ModalSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';
import { TableTools } from '@/shared/ui/TableTools';

import { AdminShell } from './AdminShell';

const ALL = 'Все';
const STATES = [ALL, 'Опубликованные', 'Черновики'];
const ddmmyyyy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function StateChip({ on, testId = 'site-state' }: { on: boolean; testId?: string }) {
  return (
    <Chip size="sm" variant="soft" color={on ? 'success' : 'warning'} data-testid={testId}>
      {on ? 'Опубликовано' : 'Черновик'}
    </Chip>
  );
}

function Title({ d }: { d: AdminDocument }) {
  const marks = [DOCUMENT_CATEGORY_LABEL[d.category], ddmmyyyy(d.publishedOn), [d.format, fileSizeLabel(d.size)].filter(Boolean).join(', '), d.source === 'ttfrk' ? 'старый сайт' : null].filter(Boolean);
  return (
    <span className="block min-w-0 leading-tight">
      <span className="block truncate font-medium" data-testid="doc-title">
        {d.title}
      </span>
      <span className="block truncate text-[12px] text-neutral-500">{marks.join(' · ')}</span>
    </span>
  );
}

export function AdminDocumentsView() {
  const narrow = useNarrow();
  const list = useLoad(fetchDocuments, 'docs');
  const [category, setCategory] = useState(ALL);
  const [year, setYear] = useState(ALL);
  const [state, setState] = useState(ALL);
  const [busy, setBusy] = useState<string | null>(null);
  // Окно: `null` — закрыто, `'new'` — новый документ, иначе — открытый документ.
  const [open, setOpen] = useState<AdminDocument | 'new' | null>(null);

  const all = useMemo(() => list.data ?? [], [list.data]);
  const years = useMemo(() => [...new Set(all.map((d) => d.year).filter((y): y is number => y !== null))].sort((a, b) => b - a).map(String), [all]);
  const rows = all.filter(
    (d) =>
      (category === ALL || DOCUMENT_CATEGORY_LABEL[d.category] === category) &&
      (year === ALL || String(d.year) === year) &&
      (state === ALL || d.isPublished === (state === 'Опубликованные')),
  );

  async function toggle(d: AdminDocument) {
    setBusy(d.id);
    try {
      await setDocumentPublished(d.id, !d.isPublished);
      list.reload();
    } finally {
      setBusy(null);
    }
  }

  const action = (d: AdminDocument) => (
    <Button size="sm" variant={d.isPublished ? 'outline' : 'primary'} className="w-32 rounded-xl" isDisabled={busy === d.id} onPress={() => void toggle(d)} data-testid="doc-toggle">
      {d.isPublished ? 'Снять' : 'Опубликовать'}
    </Button>
  );

  const columns: DataColumn<AdminDocument>[] = narrow
    ? [
        {
          id: 'title',
          label: 'Документ',
          rowHeader: true,
          render: (d) => (
            <span className="flex min-w-0 flex-col gap-1.5">
              <Title d={d} />
              <StateChip on={d.isPublished} />
            </span>
          ),
        },
        { id: 'action', label: '', align: 'right', className: 'w-36', render: action },
      ]
    : [
        { id: 'title', label: 'Документ', rowHeader: true, render: (d) => <Title d={d} /> },
        { id: 'versions', label: 'Версий', className: 'w-24', render: (d) => <span className="tabular-nums text-neutral-600">{d.versions.length + 1}</span> },
        { id: 'state', label: 'Состояние', className: 'w-40', render: (d) => <StateChip on={d.isPublished} /> },
        { id: 'action', label: '', align: 'right', className: 'w-40', render: action },
      ];

  const filtered = category !== ALL || year !== ALL || state !== ALL;
  return (
    <AdminShell active="Документы" bleed>
      <DataTable
        ariaLabel="Документы"
        testId="docs"
        rows={rows}
        columns={columns}
        fixed={narrow}
        getId={(d) => d.id}
        loading={!list.data && !list.error}
        error={list.error ? 'Документы не загрузились: ' + list.error : null}
        empty={filtered ? 'По отбору документов нет' : 'Документов нет'}
        search={{ placeholder: 'Название', text: (d) => d.title, testId: 'docs-search' }}
        filters={
          <TableTools
            place="filters"
            groups={[
              { label: 'Категория', items: [ALL, ...DOCUMENT_CATEGORIES.map(([, l]) => l)], active: category, onPick: setCategory },
              { label: 'Год', items: [ALL, ...years], active: year, onPick: setYear },
              { label: 'Состояние', items: STATES, active: state, onPick: setState },
            ]}
          />
        }
        actions={
          <Button size="sm" variant="primary" className="rounded-xl" onPress={() => setOpen('new')} data-testid="doc-create">
            <Plus size={15} /> Документ
          </Button>
        }
        onRowAction={(d) => setOpen(d)}
        rowProps={(d) => ({ 'data-testid': 'doc-row', 'data-published': String(d.isPublished), 'data-id': d.id })}
      />
      {open && (
        <DocumentDialog
          key={open === 'new' ? 'new' : open.id}
          initial={open === 'new' ? null : open}
          onClose={() => setOpen(null)}
          onChanged={() => list.reload()}
        />
      )}
    </AdminShell>
  );
}

// ── Окно документа ───────────────────────────────────────────────────

const fieldsOf = (d: AdminDocument): DocumentFields => ({ title: d.title, category: d.category, year: d.year ? String(d.year) : '', publishedOn: d.publishedOn });

function DocumentDialog({ initial, onClose, onChanged }: { initial: AdminDocument | null; onClose: () => void; onChanged: () => void }) {
  const [doc, setDoc] = useState<AdminDocument | null>(initial);
  const [form, setForm] = useState<DocumentFields>(initial ? fieldsOf(initial) : { title: '', category: '', year: '', publishedOn: today() });
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const pick = useRef<HTMLInputElement>(null);

  const saved = doc ? fieldsOf(doc) : null;
  const changed = (Object.keys(form) as (keyof DocumentFields)[]).filter((k) => !saved || form[k] !== saved[k]);
  const set = <K extends keyof DocumentFields>(k: K) => (v: DocumentFields[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function run(work: () => Promise<AdminDocument | null>) {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const next = await work();
      if (next) setDoc(next);
      onChanged();
      return next;
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof MediaRequestError) setErrors(e.fields);
      return null;
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(async () => {
      if (!doc) {
        if (!file) throw new MediaRequestError('Выберите файл.', { file: 'Выберите файл.' });
        return createDocument(form, file);
      }
      return changed.length ? updateDocument(doc.id, Object.fromEntries(changed.map((k) => [k, form[k]]))) : doc;
    });

  const publish = (on: boolean) =>
    run(async () => {
      const current = !doc || changed.length ? await save() : doc;
      return current ? setDocumentPublished(current.id, on) : null;
    });

  async function remove() {
    if (!doc) return;
    setConfirm(false);
    setBusy(true);
    try {
      await deleteDocument(doc.id);
      onChanged();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <ModalSheet isOpen onOpenChange={(v) => !v && onClose()} size="lg" testId="doc-dialog">
        <Modal.Header>
          <Modal.Heading className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {doc ? doc.title : 'Новый документ'}
            {doc && <StateChip on={doc.isPublished} testId="doc-dialog-state" />}
          </Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-4">
          <TextField value={form.title} onChange={set('title')} isInvalid={!!errors.title}>
            <Label>Название</Label>
            <Input className="rounded-xl" data-testid="doc-field-title" />
            {errors.title && <span className="text-[12px] text-red-600">{errors.title}</span>}
          </TextField>
          <div className="flex flex-col gap-1">
            <Picker
              label="Категория"
              showLabel
              value={form.category || null}
              options={DOCUMENT_CATEGORIES.map(([id, label]) => ({ id, label }))}
              onChange={(v) => set('category')(v as DocumentCategory)}
              testId="doc-field-category"
            />
            {errors.category && <span className="text-[12px] text-red-600">{errors.category}</span>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <DateInput label="Дата" value={form.publishedOn || null} onChange={(v) => set('publishedOn')(v ?? '')} testId="doc-field-date" />
              {errors.published_on && <span className="text-[12px] text-red-600">{errors.published_on}</span>}
            </div>
            <TextField value={form.year} onChange={(v) => set('year')(v.replace(/\D/g, '').slice(0, 4))} isInvalid={!!errors.year}>
              <Label>Год</Label>
              <Input className="rounded-xl" inputMode="numeric" placeholder={form.publishedOn.slice(0, 4)} data-testid="doc-field-year" />
              {errors.year && <span className="text-[12px] text-red-600">{errors.year}</span>}
            </TextField>
          </div>
          <input
            ref={pick}
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx"
            className="hidden"
            data-testid={doc ? 'doc-replace-input' : 'doc-file-input'}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (doc) void run(() => replaceDocumentFile(doc.id, f));
              else setFile(f);
            }}
          />
          {doc ? (
            <div className="flex flex-col gap-2">
              <Label>Файл</Label>
              <div className="flex flex-wrap items-center gap-3 border border-neutral-200 px-3 py-2.5">
                <span className="min-w-0 flex-1 truncate text-[14px]" data-testid="doc-current-file">
                  {doc.fileName || doc.url}
                </span>
                <span className="text-[12px] text-neutral-500">{[doc.format, fileSizeLabel(doc.size)].filter(Boolean).join(', ')}</span>
                {doc.url && (
                  <a href={doc.url} className="inline-flex items-center gap-1 text-[13px] text-brand-600 hover:underline" data-testid="doc-current-download">
                    <Download size={14} /> Скачать
                  </a>
                )}
              </div>
              <Button size="sm" variant="outline" className="self-start rounded-xl" isDisabled={busy} onPress={() => pick.current?.click()} data-testid="doc-replace">
                <FileUp size={15} /> Заменить файл
              </Button>
              {errors.file && <span className="text-[12px] text-red-600">{errors.file}</span>}
              {doc.versions.length > 0 && (
                <div className="mt-2 flex flex-col gap-1" data-testid="doc-versions">
                  <Label>Прежние версии</Label>
                  <ul className="m-0 list-none divide-y divide-neutral-100 border border-neutral-200 p-0">
                    {doc.versions.map((v) => (
                      <li key={v.id} className="flex items-center gap-3 px-3 py-2 text-[13px]" data-testid="doc-version">
                        <span className="min-w-0 flex-1 truncate">{v.fileName}</span>
                        <span className="shrink-0 text-neutral-500 tabular-nums">до {ddmmyyyy(v.replacedAt)}</span>
                        {v.url && (
                          <a href={v.url} aria-label="Скачать" className="shrink-0 text-brand-600" data-testid="doc-version-download">
                            <Download size={14} />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Label>Файл</Label>
              {file && (
                <span className="truncate text-[14px]" data-testid="doc-picked">
                  {file.name} · {fileSizeLabel(file.size)}
                </span>
              )}
              <Button size="sm" variant="outline" className="self-start rounded-xl" onPress={() => pick.current?.click()} data-testid="doc-file-pick">
                <FilePlus2 size={15} /> PDF, DOC, DOCX, XLS, XLSX, до 20 МБ
              </Button>
              {errors.file && <span className="text-[12px] text-red-600">{errors.file}</span>}
            </div>
          )}
          {error && !Object.keys(errors).length && (
            <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="doc-error">
              {error}
            </p>
          )}
        </Modal.Body>
        <Modal.Footer className="flex flex-wrap gap-2">
          {doc && (
            <Button variant="tertiary" className="rounded-xl text-red-600" isDisabled={busy} onPress={() => setConfirm(true)} data-testid="doc-delete">
              <Trash2 size={15} /> Удалить
            </Button>
          )}
          <Button variant="outline" className="rounded-xl" isDisabled={busy || (!!doc && !changed.length)} onPress={() => void save()} data-testid="doc-save">
            Сохранить
          </Button>
          {doc?.isPublished ? (
            <Button variant="outline" className="rounded-xl" isDisabled={busy} onPress={() => void publish(false)} data-testid="doc-unpublish">
              Снять
            </Button>
          ) : (
            <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void publish(true)} data-testid="doc-publish">
              Опубликовать
            </Button>
          )}
        </Modal.Footer>
      </ModalSheet>
      <AlertSheet isOpen={confirm} onOpenChange={(v) => !v && setConfirm(false)} testId="doc-confirm">
        <AlertDialog.Header>
          <AlertDialog.Icon status="danger" />
          <AlertDialog.Heading>Удалить документ?</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="m-0 text-[14px]">{doc?.title}</p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={() => setConfirm(false)}>
            Отмена
          </Button>
          <Button variant="danger" className="rounded-xl" onPress={() => void remove()} data-testid="doc-confirm-submit">
            Удалить
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </>
  );
}
