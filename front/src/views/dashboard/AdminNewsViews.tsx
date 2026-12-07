'use client';

/* «Новости» кабинета администратора федерации ✳ (30.11.2026, flows/01 Э1.8 «Новости и страницы» и Э1.14
   «Редактор материала»; SITE.md «Новости»; сервер — `src/server/site/news.ts`).

   - Список (`/dashboard/news`) — таблица: новость (заголовок, под ним дата; у перенесённой со старого сайта и
     у казахской — пометка), состояние, «Опубликовать» / «Снять» — одна кнопка на два состояния, ровной
     ширины во всех строках (Э1.8 ✳). Отбор — «Состояние», поиск — по заголовку. Строка открывает редактор.
     Вкладки «Страницы» из Э1.8 нет: страниц сайта платформа пока не ведёт (SITE.md «Чего ещё нет»).
   - Редактор (`/dashboard/news/new`, `/dashboard/news/<id>`) — заголовок строкой, дата календарём, язык,
     анонс и текст многострочными полями разной высоты, обложка (JPG/PNG/WebP — это сказано в самой кнопке
     выбора, до выбора). Текст — простой, абзацы через пустую строку; в базу уходит только изменённое поле,
     поэтому правка заголовка перенесённой новости не трогает её HTML. Удаление — с подтверждением. */

import { AlertDialog, Button, Chip, Input, Label, TextArea, TextField, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { ExternalLink, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';

import {
  createNews,
  deleteNews,
  fetchNews,
  fetchNewsItem,
  LANG_LABEL,
  NewsRequestError,
  removeNewsCover,
  setNewsPublished,
  updateNews,
  uploadNewsCover,
  type NewsFields,
  type NewsItem,
  type NewsLang,
  type NewsListItem,
} from '@/entities/news';
import { useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { DateInput } from '@/shared/ui/DateInput';
import { AlertSheet } from '@/shared/ui/ModalSheet';
import { TableTools } from '@/shared/ui/TableTools';

import { AdminShell } from './AdminShell';
import { Loading } from '@/shared/ui/Loading';

const PAGE_SIZE = 20;
const STATES: [string, 'published' | 'draft' | null][] = [
  ['Все', null],
  ['Опубликованные', 'published'],
  ['Черновики', 'draft'],
];

const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('.');

function StateChip({ on }: { on: boolean }) {
  return (
    <Chip size="sm" variant="soft" color={on ? 'success' : 'warning'} data-testid="news-state">
      {on ? 'Опубликовано' : 'Черновик'}
    </Chip>
  );
}

function Title({ n }: { n: NewsListItem }) {
  const marks = [ddmmyyyy(n.publishedOn), n.lang !== 'ru' ? LANG_LABEL[n.lang] : null, n.source === 'ttfrk' ? 'старый сайт' : null].filter(Boolean);
  return (
    <span className="block min-w-0 leading-tight">
      <span className="block truncate font-medium" data-testid="news-title">
        {n.title}
      </span>
      <span className="block truncate text-[12px] text-neutral-500">{marks.join(' · ')}</span>
    </span>
  );
}

export function AdminNewsView() {
  const router = useRouter();
  const narrow = useNarrow();
  const [state, setState] = useState(STATES[0][0]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const query = useMemo(
    () => ({ q, state: STATES.find(([l]) => l === state)?.[1] ?? null, page: page + 1, pageSize: PAGE_SIZE }),
    [q, state, page],
  );
  const list = useLoad(() => fetchNews(query), JSON.stringify(query));

  async function toggle(n: NewsListItem) {
    setBusy(n.id);
    try {
      await setNewsPublished(n.id, !n.isPublished);
      list.reload();
    } finally {
      setBusy(null);
    }
  }

  const action = (n: NewsListItem) => (
    <Button
      size="sm"
      variant={n.isPublished ? 'outline' : 'primary'}
      className="w-32 rounded-xl"
      isDisabled={busy === n.id}
      onPress={() => void toggle(n)}
      data-testid="news-toggle"
    >
      {n.isPublished ? 'Снять' : 'Опубликовать'}
    </Button>
  );

  const columns: DataColumn<NewsListItem>[] = narrow
    ? [
        {
          id: 'title',
          label: 'Новость',
          rowHeader: true,
          render: (n) => (
            <span className="flex min-w-0 flex-col gap-1.5">
              <Title n={n} />
              <StateChip on={n.isPublished} />
            </span>
          ),
        },
        { id: 'action', label: '', align: 'right', className: 'w-36', render: action },
      ]
    : [
        { id: 'title', label: 'Новость', rowHeader: true, render: (n) => <Title n={n} /> },
        { id: 'state', label: 'Состояние', className: 'w-40', render: (n) => <StateChip on={n.isPublished} /> },
        { id: 'action', label: '', align: 'right', className: 'w-40', render: action },
      ];

  return (
    <AdminShell active="Новости" bleed>
      <DataTable
        ariaLabel="Новости"
        testId="news"
        rows={list.data?.results ?? []}
        columns={columns}
        fixed={narrow}
        getId={(n) => n.id}
        loading={!list.data && !list.error}
        error={list.error ? 'Новости не загрузились: ' + list.error : null}
        empty={q || query.state ? 'По отбору новостей нет' : 'Новостей нет'}
        search={{ placeholder: 'Заголовок', testId: 'news-search' }}
        filters={
          <TableTools
            place="filters"
            groups={[
              {
                label: 'Состояние',
                items: STATES.map(([l]) => l),
                active: state,
                onPick: (v) => {
                  setState(v);
                  setPage(0);
                },
              },
            ]}
          />
        }
        actions={
          <Button size="sm" variant="primary" className="rounded-xl" onPress={() => router.push('/dashboard/news/new')} data-testid="news-create">
            <Plus size={15} /> Новость
          </Button>
        }
        onRowAction={(n) => router.push('/dashboard/news/' + n.id)}
        rowProps={(n) => ({ 'data-testid': 'news-row', 'data-published': String(n.isPublished), 'data-slug': n.slug })}
        server={{
          query: q,
          onQuery: (v) => {
            setQ(v);
            setPage(0);
          },
          sort: null,
          onSort: () => {},
          page,
          pages: Math.ceil((list.data?.count ?? 0) / PAGE_SIZE),
          onPage: setPage,
        }}
      />
    </AdminShell>
  );
}

// ── Редактор ─────────────────────────────────────────────────────────

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const EMPTY: NewsFields = { title: '', publishedOn: '', lead: '', body: '', lang: 'ru' };
const fieldsOf = (n: NewsItem): NewsFields => ({ title: n.title, publishedOn: n.publishedOn, lead: n.lead, body: n.body, lang: n.lang });

export function AdminNewsEditView({ id }: { id: string | null }) {
  const item = useLoad(() => (id ? fetchNewsItem(id) : Promise.resolve(null)), id ?? 'new');
  if (id && !item.data) {
    return (
      <AdminShell active="Новости">
        {item.error ? <p className="m-0 p-6 text-[14px] text-neutral-500">{'Новость не загрузилась: ' + item.error}</p> : <Loading />}
      </AdminShell>
    );
  }
  return <Editor key={item.data?.updatedAt ?? 'new'} initial={item.data} />;
}

function Field({ label, value, onChange, error, testId }: { label: string; value: string; onChange: (v: string) => void; error?: string; testId: string }) {
  return (
    <TextField value={value} onChange={onChange} isInvalid={!!error}>
      <Label>{label}</Label>
      <Input className="rounded-xl" data-testid={testId} />
      {error && <span className="text-[12px] text-red-600">{error}</span>}
    </TextField>
  );
}

function Editor({ initial }: { initial: NewsItem | null }) {
  const router = useRouter();
  const [item, setItem] = useState<NewsItem | null>(initial);
  const [form, setForm] = useState<NewsFields>(initial ? fieldsOf(initial) : { ...EMPTY, publishedOn: today() });
  const [cover, setCover] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const saved = item ? fieldsOf(item) : null;
  const changed = (Object.keys(form) as (keyof NewsFields)[]).filter((k) => !saved || form[k] !== saved[k]);
  const dirty = changed.length > 0 || !!cover;
  const set = <K extends keyof NewsFields>(k: K) => (v: NewsFields[K]) => setForm((f) => ({ ...f, [k]: v }));
  const preview = useMemo(() => (cover ? URL.createObjectURL(cover) : (item?.coverUrl ?? null)), [cover, item?.coverUrl]);

  async function run(work: () => Promise<NewsItem | null>) {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const next = await work();
      if (next) setItem(next);
      return next;
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof NewsRequestError) setErrors(e.fields);
      return null;
    } finally {
      setBusy(false);
    }
  }

  /** Сохранить: новую — завести, потом обложку; заведённую — только изменённые поля. */
  const save = () =>
    run(async () => {
      let next = item;
      if (!next) next = await createNews(form);
      else if (changed.length) next = await updateNews(next.id, Object.fromEntries(changed.map((k) => [k, form[k]])));
      if (cover) next = await uploadNewsCover(next.id, cover);
      setCover(null);
      // Адрес — без перехода: router.replace пересоздал бы редактор и перечитал новость, и нажатое следом
      // «Опубликовать» могло бы показаться на старой копии. История App Router понимает replaceState.
      if (!item) window.history.replaceState(null, '', '/dashboard/news/' + next.id);
      return next;
    });

  const publish = (on: boolean) =>
    run(async () => {
      const current = dirty ? await save() : item;
      return current ? setNewsPublished(current.id, on) : null;
    });

  async function remove() {
    if (!item) return;
    setConfirm(false);
    setBusy(true);
    try {
      await deleteNews(item.id);
      router.push('/dashboard/news');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const removeCover = () => {
    if (cover) setCover(null);
    else if (item) void run(() => removeNewsCover(item.id));
  };

  return (
    <AdminShell active="Новости" title={item?.title || 'Новая новость'}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6" data-testid="news-editor">
        <div className="flex flex-wrap items-center gap-2">
          {item ? <StateChip on={item.isPublished} /> : <StateChip on={false} />}
          {item?.isPublished && (
            <a href={'/news/' + item.slug} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] text-brand-600 hover:underline" data-testid="news-open-site">
              На сайте <ExternalLink size={13} />
            </a>
          )}
        </div>
        <Field label="Заголовок" value={form.title} onChange={set('title')} error={errors.title} testId="news-field-title" />
        <div className="grid gap-4 sm:grid-cols-[14rem_1fr] sm:items-end">
          <div className="flex flex-col gap-1">
            <DateInput label="Дата публикации" value={form.publishedOn || null} onChange={(v) => set('publishedOn')(v ?? '')} testId="news-field-date" />
            {errors.published_on && <span className="text-[12px] text-red-600">{errors.published_on}</span>}
          </div>
          <ToggleButtonGroup
            size="sm"
            aria-label="Язык"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[form.lang]}
            onSelectionChange={(keys) => {
              const v = [...keys][0] as NewsLang | undefined;
              if (v) set('lang')(v);
            }}
            className="self-end"
          >
            {(['ru', 'kz', 'en'] as const).map((l) => (
              <ToggleButton key={l} id={l} data-testid={'news-lang-' + l}>
                {LANG_LABEL[l]}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </div>
        <TextField value={form.lead} onChange={set('lead')} isInvalid={!!errors.lead}>
          <Label>Анонс</Label>
          <TextArea className="rounded-xl" rows={3} maxLength={1000} data-testid="news-field-lead" />
          {errors.lead && <span className="text-[12px] text-red-600">{errors.lead}</span>}
        </TextField>
        <TextField value={form.body} onChange={set('body')}>
          <Label>Текст</Label>
          <TextArea className="rounded-xl" rows={14} data-testid="news-field-body" />
        </TextField>
        <div className="flex flex-col gap-2">
          <Label>Обложка</Label>
          {preview && (
            <div className="relative w-full max-w-md">
              {/* eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта */}
              <img src={preview} alt="" className="aspect-[16/9] w-full object-cover" data-testid="news-cover" />
              <Button isIconOnly size="sm" variant="tertiary" aria-label="Убрать обложку" className="absolute top-2 right-2 rounded-full" onPress={removeCover} data-testid="news-cover-remove">
                <X size={14} />
              </Button>
            </div>
          )}
          <input
            ref={file}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            data-testid="news-cover-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setCover(f);
              e.target.value = '';
            }}
          />
          <Button size="sm" variant="outline" className="self-start rounded-xl" onPress={() => file.current?.click()} data-testid="news-cover-pick">
            <ImagePlus size={15} /> JPG, PNG или WebP, до 8 МБ
          </Button>
        </div>
        {error && (
          <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="news-error">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-4">
          {item && (
            <Button size="sm" variant="tertiary" className="rounded-xl text-red-600" isDisabled={busy} onPress={() => setConfirm(true)} data-testid="news-delete">
              <Trash2 size={15} /> Удалить
            </Button>
          )}
          <span className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="rounded-xl" isDisabled={busy || (!!item && !dirty)} onPress={() => void save()} data-testid="news-save">
              Сохранить
            </Button>
            {item?.isPublished ? (
              <Button size="sm" variant="outline" className="rounded-xl" isDisabled={busy} onPress={() => void publish(false)} data-testid="news-unpublish">
                Снять с публикации
              </Button>
            ) : (
              <Button size="sm" variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void publish(true)} data-testid="news-publish">
                Опубликовать
              </Button>
            )}
          </span>
        </div>
      </div>
      <AlertSheet isOpen={confirm} onOpenChange={(open) => !open && setConfirm(false)} testId="news-confirm">
        <AlertDialog.Header>
          <AlertDialog.Icon status="danger" />
          <AlertDialog.Heading>Удалить новость?</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="m-0 text-[14px]">{item?.title}</p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={() => setConfirm(false)}>
            Отмена
          </Button>
          <Button variant="danger" className="rounded-xl" onPress={() => void remove()} data-testid="news-confirm-submit">
            Удалить
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </AdminShell>
  );
}
