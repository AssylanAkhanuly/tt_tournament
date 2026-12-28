'use client';

/* «Документы» кабинета администратора федерации ✳ (03.12.2026, «ТЗ новый сайт» — «Документы»; SITE.md «Документы и
   галерея»; сервер — `src/server/site/documents.ts`).

   - ✳ 12.12.2026 (образец владельца продукта — Inkwise, dribbble.com/shots/27222028, тот же, что у «Новостей»; части —
     `widgets/content-desk`): поиск, плитки («Загрузить», «Все», «Опубликованные», «Черновики») и доска карточками
     или таблицей с отбором «Категория», «Год» и порядком; «⋯» — «Опубликовать» / «Снять» и «Скачать». Файл можно
     бросить в любое место страницы — окно загрузки откроется с ним.
   - Порядок «Как на сайте» — свой ✳ 28.12.2026 (просьба владельца продукта): документы перетаскивают карточками или строками
     (`DragOrder`), сохраняется сразу; внутри отбора переставляются только показанные. При другом порядке и во время
     поиска таскать нельзя — места на сайте там не видно.
   - Окно: у нового первым — поле файла: нажать или перетащить (форматы и предел — в нём самом); имя файла
     становится названием, пока его не вписали, открытая папка — категорией. У заведённого справа — «Комментарии». Дальше название, категория, год, дата. У
     заведённого — текущий файл ссылкой, «Заменить файл» (прежний уходит в «Прежние версии», список ниже) и
     «Удалить» с подтверждением. */

import { AlertDialog, Button, Chip, Input, Label, Modal, TextField, toast } from '@heroui/react';
import { CloudUpload, Download, EyeOff, FilePen, Files, FileUp, Globe, GripVertical, MoreHorizontal, Send, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import {
  createDocument,
  deleteDocument,
  fetchDocuments,
  orderDocuments,
  MediaRequestError,
  replaceDocumentFile,
  setDocumentPublished,
  updateDocument,
  type AdminDocument,
  type DocumentFields,
} from '@/entities/site-media';
import { useNarrow } from '@/shared/kit/app';
import { DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABEL, fileFormat, type DocumentCategory } from '@/shared/lib/siteMedia';
import { placeInOrder } from '@/shared/lib/reorder';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { DateInput } from '@/shared/ui/DateInput';
import { DragItem, DragOrder, type DragBits } from '@/shared/ui/DragOrder';
import { FileBadge, fileLabel } from '@/shared/ui/DocumentParts';
import { ActionMenu } from '@/shared/ui/MenuSheet';
import { AlertSheet, ModalSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';
import { TableTools } from '@/shared/ui/TableTools';
import { ViewToggle } from '@/shared/ui/ViewToggle';
import { Desk, DeskBoard, DeskCard, DeskChip, deskGrid, DeskSearch, DROP_SLOT, MiniPage, QuickTile } from '@/widgets/content-desk';

import { AdminShell } from './AdminShell';

const ALL = 'Все';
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

type State = 'published' | 'draft' | null;
type Sort = 'site' | 'published' | 'updated' | 'title';
const SORTS: { id: Sort; label: string }[] = [
  { id: 'site', label: 'Как на сайте' },
  { id: 'published', label: 'По дате' },
  { id: 'updated', label: 'По изменению' },
  { id: 'title', label: 'По названию' },
];
const ORDER: Record<Exclude<Sort, 'site'>, (a: AdminDocument, b: AdminDocument) => number> = {
  published: (a, b) => b.publishedOn.localeCompare(a.publishedOn),
  updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  title: (a, b) => a.title.localeCompare(b.title, 'ru'),
};

/** Превью карточки — лист с форматом и названием: настоящая первая страница лежит у перенесённых на старом сайте. */
function Preview({ d }: { d: AdminDocument }) {
  return (
    <MiniPage>
      <FileBadge format={d.format} className="size-6" />
      <span className="line-clamp-4 text-[7px] leading-[1.35] font-semibold text-neutral-900">{d.title}</span>
      {[92, 100, 84, 96, 60].map((w) => (
        <span key={w} className="h-[3px] shrink-0 rounded-full bg-neutral-100" style={{ width: w + '%' }} />
      ))}
    </MiniPage>
  );
}

export function AdminDocumentsView() {
  const narrow = useNarrow();
  const list = useLoad(fetchDocuments, 'docs');
  const [category, setCategory] = useState<DocumentCategory | null>(null);
  const [year, setYear] = useState(ALL);
  const [state, setState] = useState<State>(null);
  const [sort, setSort] = useState<Sort>('site');
  // Порядок после перетаскивания — до ответа сервера.
  const [placed, setPlaced] = useState<string[] | null>(null);
  const [cards, setCards] = useState(true);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  // Окно: `null` — закрыто, `new` — загрузка (с брошенным на страницу файлом), иначе — открытый документ.
  const [open, setOpen] = useState<{ doc: AdminDocument } | { file: File | null } | null>(null);

  const all = useMemo(() => list.data ?? [], [list.data]);
  const years = useMemo(() => [...new Set(all.map((d) => d.year).filter((y): y is number => y !== null))].sort((a, b) => b - a).map(String), [all]);
  const published = all.filter((d) => d.isPublished).length;
  const movable = sort === 'site' && !q.trim();
  const place = new Map((placed ?? all.map((d) => d.id)).map((id, i) => [id, i]));
  const rows = all
    .filter(
      (d) =>
        (!category || d.category === category) &&
        (year === ALL || String(d.year) === year) &&
        (state === null || d.isPublished === (state === 'published')) &&
        d.title.toLowerCase().includes(q.trim().toLowerCase()),
    )
    // Новый документ в порядок ещё не вошёл — он первый.
    .sort(sort === 'site' ? (a, b) => (place.get(a.id) ?? -1) - (place.get(b.id) ?? -1) : ORDER[sort]);

  async function reorder(ids: string[]) {
    setPlaced(placeInOrder([...place.keys()], ids));
    try {
      await orderDocuments(ids);
    } catch (e) {
      toast.danger((e as MediaRequestError).message);
      setPlaced(null);
    }
    list.reload();
  }

  async function toggle(d: AdminDocument) {
    setBusy(d.id);
    try {
      await setDocumentPublished(d.id, !d.isPublished);
      list.reload();
    } finally {
      setBusy(null);
    }
  }

  const menu = (d: AdminDocument) => (
    <ActionMenu
      trigger={<MoreHorizontal size={16} />}
      ariaLabel={'Действия: ' + d.title}
      title={d.title}
      testId="doc-menu"
      items={[
        { id: 'toggle', label: d.isPublished ? 'Снять' : 'Опубликовать', icon: d.isPublished ? <EyeOff size={15} /> : <Send size={15} />, testId: 'doc-toggle', onAction: () => busy !== d.id && void toggle(d) },
        ...(d.url ? [{ id: 'file', label: 'Скачать', icon: <Download size={15} />, onAction: () => void window.open(d.url!, '_blank', 'noreferrer') }] : []),
      ]}
    />
  );
  const chip = (d: AdminDocument) => (
    <DeskChip tone={d.isPublished ? 'green' : 'peach'} testId="site-state">
      {d.isPublished ? 'Опубликовано' : 'Черновик'}
    </DeskChip>
  );
  const data = (d: AdminDocument) => ({ 'data-testid': 'doc-row', 'data-published': String(d.isPublished), 'data-id': d.id });

  const card = (d: AdminDocument, drag?: DragBits) => (
    <DeskCard
      key={d.id}
      drag={drag}
      preview={<Preview d={d} />}
      chips={
        <>
          <DeskChip tone="blue">{DOCUMENT_CATEGORY_LABEL[d.category]}</DeskChip>
          {!d.isPublished && chip(d)}
        </>
      }
      title={d.title}
      titleTestId="doc-title"
      author={fileLabel(d.format, d.size) || 'Файл'}
      when={ddmmyyyy(d.publishedOn)}
      comments={0}
      menu={menu(d)}
      open={{ onPress: () => setOpen({ doc: d }) }}
      data={data(d)}
      icon={<FileBadge format={d.format} className="size-6" />}
    />
  );

  // Копия под курсором — без меток для проверок: настоящая карточка остаётся в списке.
  const lifted = (id: string) => {
    const d = all.find((x) => x.id === id);
    if (!d) return null;
    if (cards) {
      return (
        <ul className="m-0 h-full list-none p-0 [&>li]:h-full">
          <DeskCard preview={<Preview d={d} />} chips={<DeskChip tone="blue">{DOCUMENT_CATEGORY_LABEL[d.category]}</DeskChip>} title={d.title} titleTestId="lifted-title" author={fileLabel(d.format, d.size) || 'Файл'} when={ddmmyyyy(d.publishedOn)} comments={0} menu={menu(d)} open={{ onPress: () => undefined }} data={{}} icon={<FileBadge format={d.format} className="size-6" />} />
        </ul>
      );
    }
    return (
      <span className="flex h-full items-center gap-3 rounded-2xl bg-white px-6">
        <GripVertical size={15} className="mr-4 shrink-0 text-neutral-500" aria-hidden />
        <FileBadge format={d.format} className="size-9" />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[14px] font-medium text-neutral-900">{d.title}</span>
          <span className="mt-0.5 block truncate text-[12px] text-neutral-500">{DOCUMENT_CATEGORY_LABEL[d.category]}</span>
        </span>
      </span>
    );
  };

  const columns: DataColumn<AdminDocument>[] = [
    ...(movable
      ? [{ id: 'drag', label: '', className: 'w-14', render: (d: AdminDocument) => <DragItem id={d.id} name={d.title}>{(drag) => <span ref={drag.hold}>{drag.handle}</span>}</DragItem> }]
      : []),
    {
      id: 'title',
      label: 'Название',
      rowHeader: true,
      render: (d) => (
        <span className="flex min-w-0 items-center gap-3 leading-tight">
          <FileBadge format={d.format} className="size-9" />
          <span className="block min-w-0">
            <span className="block truncate font-medium" data-testid="doc-title">
              {d.title}
            </span>
            <span className="mt-0.5 block truncate text-[12px] text-neutral-500">{[DOCUMENT_CATEGORY_LABEL[d.category], d.versions.length ? `версий: ${d.versions.length + 1}` : null].filter(Boolean).join(' · ')}</span>
          </span>
        </span>
      ),
    },
    ...(narrow
      ? []
      : ([
          { id: 'file', label: 'Файл', className: 'w-32', render: (d) => <span className="whitespace-nowrap text-neutral-600">{fileLabel(d.format, d.size)}</span> },
          { id: 'date', label: 'Дата', className: 'w-32', render: (d) => <span className="text-neutral-600">{ddmmyyyy(d.publishedOn)}</span> },
        ] satisfies DataColumn<AdminDocument>[])),
    { id: 'state', label: 'Состояние', className: narrow ? 'w-32' : 'w-40', render: chip },
    { id: 'menu', label: '', align: 'right', className: 'w-20', render: menu },
  ];

  const filtered = category || year !== ALL || state !== null || q.trim();
  return (
    <AdminShell active="Документы" bleed canvas>
      <Desk testId="docs" onDropFile={(file) => setOpen({ file })}>
        <DeskSearch value={q} onChange={setQ} placeholder="Поиск по названию" testId="docs-search" />
        <div className="mt-4 mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <QuickTile icon={<CloudUpload />} tone="blue" title="Загрузить" sub="PDF, DOC, XLS" onPress={() => setOpen({ file: null })} testId="doc-create" />
          <QuickTile icon={<Files />} tone="sky" title="Все" sub={String(all.length)} on={state === null} onPress={() => setState(null)} testId="doc-state-tab" data={{ 'data-state': '' }} />
          <QuickTile icon={<Globe />} tone="green" title="Опубликованные" sub={String(published)} on={state === 'published'} onPress={() => setState('published')} testId="doc-state-tab" data={{ 'data-state': 'published' }} />
          <QuickTile icon={<FilePen />} tone="peach" title="Черновики" sub={String(all.length - published)} on={state === 'draft'} onPress={() => setState('draft')} testId="doc-state-tab" data={{ 'data-state': 'draft' }} />
        </div>
        <DeskBoard
          title={category ? DOCUMENT_CATEGORY_LABEL[category] : 'Все документы'}
          count={list.data ? rows.length : undefined}
          tools={
            <>
              <ViewToggle cards={cards} onChange={setCards} testIds={{ cards: 'docs-view-cards', table: 'docs-view-table' }} />
              <TableTools
                place="filters"
                groups={[
                  {
                    label: 'Категория',
                    items: [ALL, ...DOCUMENT_CATEGORIES.map(([, l]) => l)],
                    active: category ? DOCUMENT_CATEGORY_LABEL[category] : ALL,
                    onPick: (v) => setCategory(DOCUMENT_CATEGORIES.find(([, l]) => l === v)?.[0] ?? null),
                  },
                  { label: 'Год', items: [ALL, ...years], active: year, onPick: setYear },
                ]}
              />
              <Picker label="Порядок" value={sort} options={SORTS} onChange={(v) => setSort(v as Sort)} className="w-40 max-md:hidden" testId="docs-sort" />
            </>
          }
        >
          <DragOrder ids={rows.map((d) => d.id)} onOrder={(ids) => void reorder(ids)} lifted={lifted}>
            {(ids, active) => (
              <DataTable
                ariaLabel="Документы"
                bare={cards}
                rows={ids.flatMap((id) => rows.find((d) => d.id === id) ?? [])}
                columns={columns}
                fixed
                // Порядок сайта — одним списком: на другую страницу документ не перетащить.
                pageSize={movable ? Infinity : 24}
                getId={(d) => d.id}
                loading={!list.data && !list.error}
                error={list.error ? 'Документы не загрузились: ' + list.error : null}
                empty={filtered ? 'По отбору документов нет' : 'Документов нет'}
                onRowAction={(d) => setOpen({ doc: d })}
                rowProps={data}
                rowClass={(d) => (d.id === active ? DROP_SLOT + ' [&>td>*]:opacity-0' : '')}
                cards={
                  cards
                    ? (shown) => (
                        <ul className={deskGrid} data-testid="docs-cards">
                          {shown.map((d) => (movable ? <DragItem key={d.id} id={d.id} name={d.title}>{(drag) => card(d, drag)}</DragItem> : card(d)))}
                        </ul>
                      )
                    : undefined
                }
              />
            )}
          </DragOrder>
        </DeskBoard>
      </Desk>
      {open && (
        <DocumentDialog
          key={'doc' in open ? open.doc.id : 'new' + (open.file?.name ?? '')}
          initial={'doc' in open ? open.doc : null}
          dropped={'file' in open ? open.file : null}
          folder={category ?? ''}
          onClose={() => setOpen(null)}
          onChanged={() => list.reload()}
        />
      )}
    </AdminShell>
  );
}

// ── Окно документа ───────────────────────────────────────────────────

const fieldsOf = (d: AdminDocument): DocumentFields => ({ title: d.title, category: d.category, year: d.year ? String(d.year) : '', publishedOn: d.publishedOn });

/** Название по имени файла: без расширения, подчёркивания — пробелами. */
const titleOf = (name: string) => name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_+/g, ' ').trim();

function DocumentDialog({ initial, dropped, folder, onClose, onChanged }: {
  initial: AdminDocument | null;
  /** Файл, брошенный на страницу: окно загрузки открывается уже с ним. */
  dropped: File | null;
  /** Открытая папка списка — категория нового документа. */
  folder: DocumentCategory | '';
  onClose: () => void;
  onChanged: () => void;
}) {
  const [doc, setDoc] = useState<AdminDocument | null>(initial);
  const [form, setForm] = useState<DocumentFields>(initial ? fieldsOf(initial) : { title: dropped ? titleOf(dropped.name) : '', category: folder, year: '', publishedOn: today() });
  const [file, setFile] = useState<File | null>(dropped);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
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

  /** Файл нового документа: выбран или перетащен. */
  const take = (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    setErrors((v) => Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'file')));
    setForm((v) => (v.title.trim() ? v : { ...v, title: titleOf(f.name) }));
  };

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
      <ModalSheet isOpen onOpenChange={(v) => !v && onClose()} size="lg" className="rounded-3xl" testId="doc-dialog">
        <Modal.Header>
          <Modal.Heading className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {doc ? doc.title : 'Загрузить документ'}
            {doc && <StateChip on={doc.isPublished} testId="doc-dialog-state" />}
          </Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-4">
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
              else take(f);
            }}
          />
          {!doc && (
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => pick.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(true);
                }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(false);
                  take(e.dataTransfer.files[0]);
                }}
                className={`flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-dashed p-5 text-left font-[inherit] transition-colors ${
                  over ? 'border-brand-500 bg-brand-50' : errors.file ? 'border-red-400 bg-white' : 'border-neutral-300 bg-neutral-50 hover:border-neutral-400'
                }`}
                data-testid="doc-file-pick"
              >
                {file ? (
                  <FileBadge format={fileFormat(file.name)} />
                ) : (
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-white" aria-hidden>
                    <CloudUpload size={20} />
                  </span>
                )}
                <span className="min-w-0 flex-1 leading-tight">
                  {file ? (
                    <span className="block truncate text-[14px] font-semibold text-neutral-900" data-testid="doc-picked">
                      {file.name}
                    </span>
                  ) : (
                    <span className="block text-[14px] font-semibold text-neutral-900">Выберите или перетащите файл</span>
                  )}
                  <span className="mt-1 block text-[12.5px] text-neutral-500">{file ? fileLabel(fileFormat(file.name), file.size) : 'PDF, DOC, DOCX, XLS, XLSX, до 20 МБ'}</span>
                </span>
                {file && <span className="shrink-0 text-[13px] font-medium text-brand-700">Заменить</span>}
              </button>
              {errors.file && <span className="text-[12px] text-red-600">{errors.file}</span>}
            </div>
          )}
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
          {doc && (
            <div className="flex flex-col gap-2">
              <Label>Файл</Label>
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-neutral-200 px-3 py-2.5">
                <FileBadge format={doc.format} className="size-10" />
                <span className="min-w-0 flex-1 truncate text-[14px]" data-testid="doc-current-file">
                  {doc.fileName || doc.url}
                </span>
                <span className="text-[12px] text-neutral-500">{fileLabel(doc.format, doc.size)}</span>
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
                  <ul className="m-0 list-none divide-y divide-neutral-100 rounded-2xl border border-neutral-200 p-0">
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
          )}
          {error && !Object.keys(errors).length && (
            <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="doc-error">
              {error}
            </p>
          )}
          </div>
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
