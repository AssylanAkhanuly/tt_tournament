'use client';

/* «Новости» кабинета администратора федерации ✳ (30.11.2026, flows/01 Э1.8 «Новости и страницы» и Э1.14
   «Редактор материала»; SITE.md «Новости»; сервер — `src/server/site/news.ts`).

   ✳ 12.12.2026 (образец владельца продукта — Inkwise, dribbble.com/shots/27222028; части — `widgets/content-desk`):
   - Список (`/dashboard/news`) — поиск, плитки («Новая новость», «Все», «Опубликованные», «Черновики» с числами — отбор)
     и доска: карточки (превью листом, состояние, заголовок, автор, когда правили, комментарии) или таблица; язык и
     порядок — справа. «⋯» — «Опубликовать» / «Снять» и «На сайте».
   - Редактор (`/dashboard/news/new`, `/dashboard/news/<id>`) — над листом —
     язык флагами и состояние; белый лист, на котором пишут: заголовок, анонс, текст с форматированием (`features/rich-text`); внизу листа — кнопки. Справа
     вкладки — «Инфо» (`NewsAside`: обложка, автор, цифры, ссылка, другие его новости) и «Комментарии» (`features/site-comments`). Верхней полосы образца (путь, аватары, «поделиться») нет — решение
     владельца продукта. В базу уходит только изменённое поле. Удаление — с подтверждением. */

import { AlertDialog, Button, ToggleButton, ToggleButtonGroup, Tooltip } from '@heroui/react';
import { ArrowLeft, Check, ExternalLink, EyeOff, FilePen, FileText, Globe, MoreHorizontal, Newspaper, Plus, Send, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useRef, useState } from 'react';

import {
  createNews,
  deleteNews,
  fetchNews,
  fetchNewsCover,
  fetchNewsItem,
  LANG_LABEL,
  NewsRequestError,
  setNewsPublished,
  updateNews,
  uploadNewsCover,
  uploadNewsImage,
  type NewsFields,
  type NewsItem,
  type NewsLang,
  type NewsListItem,
  type NewsSort,
} from '@/entities/news';
import { useSession } from '@/entities/session';
import { RichText } from '@/features/rich-text';
import { Comments } from '@/features/site-comments';
import { useNarrow } from '@/shared/kit/app';
import { ago } from '@/shared/lib/ago';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { Loading } from '@/shared/ui/Loading';
import { ActionMenu } from '@/shared/ui/MenuSheet';
import { AlertSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';
import { TableTools } from '@/shared/ui/TableTools';
import { ViewToggle } from '@/shared/ui/ViewToggle';
import { Desk, DeskBoard, DeskCard, DeskChip, deskGrid, DeskSearch, MiniPage, QuickTile } from '@/widgets/content-desk';

import { AdminShell } from './AdminShell';
import { CoverCrop } from './CoverCrop';
import { NewsAside } from './NewsAside';

const LIST = '/dashboard/news';
const hrefOf = (id: string) => `${LIST}/${id}`;
/** Делится на 2, 3 и 4 — последний ряд карточек полный. */
const PAGE_SIZE = 24;
type State = 'published' | 'draft' | null;
const ANY_LANG = 'Все';
const FLAG: Record<NewsLang, string> = { ru: 'ru', kz: 'kz', en: 'gb' };
const LANGS = Object.entries(LANG_LABEL) as [NewsLang, string][];
const SORTS: { id: NewsSort; label: string }[] = [
  { id: 'published', label: 'По дате' },
  { id: 'updated', label: 'По изменению' },
  { id: 'title', label: 'По названию' },
];

const authorOf = (n: Pick<NewsListItem, 'author' | 'source'>) => n.author || (n.source === 'ttfrk' ? 'Старый сайт' : 'Администратор');
const stateLabel = (on: boolean) => (on ? 'Опубликовано' : 'Черновик');

function Preview({ n }: { n: NewsListItem }) {
  return (
    <MiniPage
      cover={
        n.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
          <img src={n.coverUrl} alt="" loading="lazy" className="aspect-[16/9] w-full shrink-0 object-cover" />
        )
      }
    >
      <span className="line-clamp-2 shrink-0 text-[7px] leading-tight font-semibold text-neutral-900">{n.title}</span>
      <span className="line-clamp-6 text-[5.5px] leading-[1.6] text-neutral-400">{n.lead}</span>
    </MiniPage>
  );
}

export function AdminNewsView() {
  const router = useRouter();
  const narrow = useNarrow();
  const [state, setState] = useState<State>(null);
  const [lang, setLang] = useState<NewsLang | null>(null);
  const [sort, setSort] = useState<NewsSort>('published');
  const [cards, setCards] = useState(true);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const query = useMemo(() => ({ q, state, lang, sort, page: page + 1, pageSize: PAGE_SIZE }), [q, state, lang, sort, page]);
  const list = useLoad(() => fetchNews(query), JSON.stringify(query));
  const totals = list.data?.totals;
  const pick = (s: State) => {
    setState(s);
    setPage(0);
  };

  async function toggle(n: NewsListItem) {
    setBusy(n.id);
    try {
      await setNewsPublished(n.id, !n.isPublished, true);
      list.reload();
    } finally {
      setBusy(null);
    }
  }

  const menu = (n: NewsListItem) => (
    <ActionMenu
      trigger={<MoreHorizontal size={16} />}
      ariaLabel={'Действия: ' + n.title}
      title={n.title}
      testId="news-menu"
      items={[
        {
          id: 'toggle',
          label: n.isPublished ? 'Снять' : 'Опубликовать',
          icon: n.isPublished ? <EyeOff size={15} /> : <Send size={15} />,
          testId: 'news-toggle',
          onAction: () => busy !== n.id && void toggle(n),
        },
        ...(n.isPublished ? [{ id: 'site', label: 'На сайте', icon: <ExternalLink size={15} />, onAction: () => void window.open('/news/' + n.slug, '_blank', 'noreferrer') }] : []),
      ]}
    />
  );
  const data = (n: NewsListItem) => ({ 'data-testid': 'news-row', 'data-published': String(n.isPublished), 'data-slug': n.slug });
  const chip = (n: NewsListItem) => (
    <DeskChip tone={n.isPublished ? 'green' : 'peach'} testId="news-state">
      {stateLabel(n.isPublished)}
    </DeskChip>
  );

  const columns: DataColumn<NewsListItem>[] = [
    {
      id: 'title',
      label: 'Название',
      rowHeader: true,
      render: (n) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <FileText size={16} className="shrink-0 text-neutral-400" aria-hidden />
          <span className="truncate font-medium" data-testid="news-title">
            {n.title}
          </span>
        </span>
      ),
    },
    ...(narrow
      ? []
      : ([
          { id: 'author', label: 'Автор', className: 'w-48', render: (n) => <span className="block truncate text-neutral-600">{authorOf(n)}</span> },
          { id: 'updated', label: 'Изменено', className: 'w-40', render: (n) => <span className="text-neutral-500">{ago(n.updatedAt)}</span> },
        ] satisfies DataColumn<NewsListItem>[])),
    { id: 'state', label: 'Состояние', className: narrow ? 'w-32' : 'w-40', render: chip },
    { id: 'menu', label: '', align: 'right', className: 'w-20', render: menu },
  ];

  return (
    <AdminShell active="Новости" bleed canvas>
      <Desk testId="news">
        <DeskSearch
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(0);
          }}
          placeholder="Поиск по заголовку"
          testId="news-search"
        />
        <div className="mt-4 mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <QuickTile icon={<Plus />} tone="blue" title="Новая новость" onPress={() => router.push(hrefOf('new'))} testId="news-create" />
          <QuickTile icon={<Newspaper />} tone="sky" title="Все" sub={totals && (totals.published + totals.draft).toLocaleString('ru-RU')} on={state === null} onPress={() => pick(null)} testId="news-state-tab" data={{ 'data-state': '' }} />
          <QuickTile icon={<Globe />} tone="green" title="Опубликованные" sub={totals?.published.toLocaleString('ru-RU')} on={state === 'published'} onPress={() => pick('published')} testId="news-state-tab" data={{ 'data-state': 'published' }} />
          <QuickTile icon={<FilePen />} tone="peach" title="Черновики" sub={totals?.draft.toLocaleString('ru-RU')} on={state === 'draft'} onPress={() => pick('draft')} testId="news-state-tab" data={{ 'data-state': 'draft' }} />
        </div>
        <DeskBoard
          title={state === 'published' ? 'Опубликованные' : state === 'draft' ? 'Черновики' : 'Все новости'}
          count={list.data?.count}
          tools={
            <>
              <ViewToggle cards={cards} onChange={setCards} testIds={{ cards: 'news-view-cards', table: 'news-view-table' }} />
              <TableTools
                place="filters"
                groups={[
                  {
                    label: 'Язык',
                    items: [ANY_LANG, ...LANGS.map(([, l]) => l)],
                    active: lang ? LANG_LABEL[lang] : ANY_LANG,
                    onPick: (v) => {
                      setLang(LANGS.find(([, l]) => l === v)?.[0] ?? null);
                      setPage(0);
                    },
                  },
                ]}
              />
              <Picker
                label="Порядок"
                value={sort}
                options={SORTS}
                onChange={(v) => {
                  setSort(v as NewsSort);
                  setPage(0);
                }}
                className="w-40 max-md:hidden"
                testId="news-sort"
              />
            </>
          }
        >
          <DataTable
            ariaLabel="Новости"
            bare={cards}
            rows={list.data?.results ?? []}
            columns={columns}
            fixed
            getId={(n) => n.id}
            loading={!list.data && !list.error}
            error={list.error ? 'Новости не загрузились: ' + list.error : null}
            empty={q || state || lang ? 'По отбору новостей нет' : 'Новостей нет'}
            onRowAction={(n) => router.push(hrefOf(n.id))}
            rowProps={data}
            cards={
              cards
                ? (rows) => (
                    <ul className={deskGrid} data-testid="news-cards">
                      {rows.map((n) => (
                        <DeskCard
                          key={n.id}
                          preview={<Preview n={n} />}
                          chips={
                            <>
                              {chip(n)}
                              {/* Плашка языка снята ✳ 16.12.2026 (просьба владельца продукта): на карточке одна — состояние. */}
                            </>
                          }
                          title={n.title}
                          titleTestId="news-title"
                          author={authorOf(n)}
                          when={ago(n.updatedAt)}
                          comments={n.comments}
                          menu={menu(n)}
                          open={{ href: hrefOf(n.id) }}
                          data={data(n)}
                        />
                      ))}
                    </ul>
                  )
                : undefined
            }
            server={{ query: q, onQuery: setQ, sort: null, onSort: () => {}, page, pages: Math.ceil((list.data?.count ?? 0) / PAGE_SIZE), onPage: setPage }}
          />
        </DeskBoard>
      </Desk>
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

/** Новость на трёх языках ✳ 28.12.2026 (просьба владельца продукта: русская и казахская — одна новость): флаги над листом переключают
 *  версии. У каждой свой редактор; открытый однажды остаётся на странице, поэтому несохранённое при переключении не теряется. */
export function AdminNewsEditView({ id }: { id: string | null }) {
  const item = useLoad(() => (id ? fetchNewsItem(id) : Promise.resolve(null)), id ?? 'new');
  return (
    <AdminShell active="Новости" bleed canvas>
      {id && !item.data ? (
        item.error ? <p className="m-0 p-6 text-[14px] text-neutral-500">{'Новость не загрузилась: ' + item.error}</p> : <Loading />
      ) : (
        <Story key={item.data?.id ?? 'new'} first={item.data} />
      )}
    </AdminShell>
  );
}

type Ids = Partial<Record<NewsLang, string>>;

function Story({ first }: { first: NewsItem | null }) {
  const router = useRouter();
  const [lang, setLang] = useState<NewsLang>(first?.lang ?? 'ru');
  const [opened, setOpened] = useState<NewsLang[]>([lang]);
  const [ids, setIds] = useState<Ids>(() => Object.fromEntries((first?.versions ?? []).map((v) => [v.lang, v.id])));
  // Новой версии для начала — дата и обложка новости.
  const [date, setDate] = useState(first?.publishedOn ?? today());
  const [cover, setCover] = useState(first?.coverUrl ?? null);
  const story = Object.values(ids)[0];

  const show = (l: NewsLang) => {
    setLang(l);
    setOpened((o) => (o.includes(l) ? o : [...o, l]));
    // Адрес — открытой версии; без перехода: он пересоздал бы редакторы.
    if (ids[l]) window.history.replaceState(null, '', hrefOf(ids[l]));
  };
  const removed = (l: NewsLang) => {
    const rest = LANGS.map(([x]) => x).find((x) => x !== l && ids[x]);
    router.push(rest ? hrefOf(ids[rest]!) : LIST);
  };

  return opened.map((l) => (
    <div key={l} className={l === lang ? 'contents' : 'hidden'} data-testid="news-version" data-lang={l}>
      <Version
        lang={l}
        id={ids[l]}
        first={first?.lang === l ? first : null}
        date={date}
        baseCover={cover}
        story={story}
        ids={ids}
        onLang={show}
        onSaved={(n) => {
          setIds((v) => ({ ...v, [l]: n.id }));
          setDate(n.publishedOn);
          setCover(n.coverUrl);
        }}
        onRemoved={() => removed(l)}
      />
    </div>
  ));
}

type VersionProps = { lang: NewsLang; date: string; baseCover: string | null; story?: string; ids: Ids; onLang: (l: NewsLang) => void; onSaved: (n: NewsItem) => void; onRemoved: () => void };

/** Версия на одном языке: заведённая читается с сервера, новой — пустой лист. */
function Version({ id, first, ...rest }: VersionProps & { id?: string; first: NewsItem | null }) {
  // Id появился после сохранения новой — перечитывать её незачем.
  const [asked] = useState(first ? undefined : id);
  const item = useLoad(() => (asked ? fetchNewsItem(asked) : Promise.resolve(null)), asked ?? 'new');
  if (asked && !item.data) return item.error ? <p className="m-0 p-6 text-[14px] text-neutral-500">{'Новость не загрузилась: ' + item.error}</p> : <Loading />;
  return <Editor initial={first ?? item.data} {...rest} />;
}

/** Поле листа без рамки: растёт по тексту. */
function SheetText({ value, onChange, placeholder, label, className, maxLength, testId }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; className: string; maxLength: number; testId: string }) {
  const fit = useCallback((el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }, []);
  return (
    <textarea
      ref={fit}
      value={value}
      rows={1}
      maxLength={maxLength}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => {
        onChange(e.target.value.replace(/\n/g, ' '));
        fit(e.target);
      }}
      className={`block w-full resize-none overflow-hidden border-0 bg-transparent p-0 font-[inherit] outline-none placeholder:text-neutral-300 ${className}`}
      data-testid={testId}
    />
  );
}

function Editor({ initial, lang, date, baseCover, story, ids, onLang, onSaved, onRemoved }: VersionProps & { initial: NewsItem | null }) {
  const router = useRouter();
  const narrow = useNarrow();
  const [item, setItem] = useState<NewsItem | null>(initial);
  const [form, setForm] = useState<NewsFields>(initial ? fieldsOf(initial) : { ...EMPTY, lang, publishedOn: date });
  const [cover, setCover] = useState<File | null>(null);
  // Исходник выбранной обложки: повторная обрезка до сохранения начинается с него, а не с уже обрезанного.
  const [source, setSource] = useState<File | null>(null);
  const [cropping, setCropping] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [side, setSide] = useState<'info' | 'comments'>('info');
  const [talk, setTalk] = useState(initial?.comments ?? 0);
  const { user: me } = useSession();
  const file = useRef<HTMLInputElement>(null);

  const saved = item ? fieldsOf(item) : null;
  const changed = (Object.keys(form) as (keyof NewsFields)[]).filter((k) => !saved || form[k] !== saved[k]);
  const dirty = changed.length > 0 || !!cover;
  const set = <K extends keyof NewsFields>(k: K) => (v: NewsFields[K]) => setForm((f) => ({ ...f, [k]: v }));
  const preview = useMemo(() => (cover ? URL.createObjectURL(cover) : (item ? item.coverUrl : baseCover)), [cover, item, baseCover]);

  async function run(work: () => Promise<NewsItem | null>) {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const next = await work();
      if (next) {
        setItem(next);
        // Сервер чистит текст: сравниваем дальше с тем, что он сохранил.
        setForm(fieldsOf(next));
      }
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
      if (!next) next = await createNews(form, story);
      else if (changed.length) next = await updateNews(next.id, Object.fromEntries(changed.map((k) => [k, form[k]])));
      if (cover) next = await uploadNewsCover(next.id, cover);
      setCover(null);
      setSource(null);
      // Адрес — без перехода: router.replace пересоздал бы редактор и перечитал новость, и нажатое следом
      // «Опубликовать» могло бы показаться на старой копии. История App Router понимает replaceState.
      if (!item) window.history.replaceState(null, '', hrefOf(next.id));
      onSaved(next);
      return next;
    });

  const publish = (on: boolean) =>
    run(async () => {
      const current = dirty || !item ? await save() : item;
      // Состояние уже то — лишней строки в журнале не заводим.
      return current && current.isPublished !== on ? setNewsPublished(current.id, on) : current;
    });

  async function openCrop() {
    setError(null);
    try {
      const from = item?.id ?? story;
      const f = source ?? (from ? await fetchNewsCover(from) : null);
      setSource(f);
      setCropping(f);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove() {
    if (!item) return;
    setConfirm(false);
    setBusy(true);
    try {
      await deleteNews(item.id);
      onRemoved();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const fieldError = (k: string) => errors[k] && <span className="text-[12px] text-red-600">{errors[k]}</span>;

  return (
    <>
      <Desk testId="news-editor" fill>
        <div className="flex min-w-0 flex-1 flex-col gap-3 max-md:shrink-0">
          {/* Язык и состояние — над листом, а не в нём ✳ 12.12.2026, просьба владельца продукта. */}
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button isIconOnly size="sm" variant="ghost" aria-label="Все новости" className="size-10 rounded-xl bg-white" onPress={() => router.push(LIST)} data-testid="news-back">
              <ArrowLeft size={18} />
            </Button>
            {/* Язык — флагами, название — подсказкой ✳ 12.12.2026, просьба владельца продукта; бледный — версии ещё нет. */}
            <div className="flex items-center gap-1.5 rounded-full bg-white px-1.5 py-1 max-md:py-1.5" role="group" aria-label="Язык">
              {LANGS.map(([l, label]) => (
                <Tooltip key={l} delay={150} closeDelay={0}>
                  <Button
                    isIconOnly
                    variant="ghost"
                    aria-label={label}
                    aria-pressed={lang === l}
                    onPress={() => onLang(l)}
                    className={'size-6 min-w-6 rounded-full p-0 max-md:size-8 max-md:min-w-8 ' + (lang === l ? 'ring-2 ring-neutral-900 ring-offset-1' : ids[l] ? '' : 'opacity-35 hover:opacity-100')}
                    data-testid={'news-lang-' + l}
                    data-exists={String(!!ids[l])}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- флаг из public/flags (flag-icons, MIT) */}
                    <img src={`/flags/${FLAG[l]}.svg`} alt="" className="size-full rounded-full" />
                  </Button>
                  <Tooltip.Content placement="bottom" offset={8}>
                    {label}
                  </Tooltip.Content>
                </Tooltip>
              ))}
            </div>
            <span className="ml-auto flex items-center gap-2">
              {/* Вместо отметки состояния — действие ✳ (12.12.2026, просьба владельца продукта). Опубликована и не правлена —
                  публиковать нечего. */}
              <Button
                size="sm"
                variant="primary"
                // Высота — как у вкладок «Инфо · Комментарии» рядом.
                className="h-10 rounded-xl"
                isDisabled={busy || (!!item?.isPublished && !dirty)}
                onPress={() => void publish(true)}
                data-testid="news-publish"
                data-published={String(!!item?.isPublished)}
              >
                {item?.isPublished && !dirty ? <Check size={16} /> : <Send size={15} />}
                {item?.isPublished && !dirty ? 'Опубликовано' : 'Опубликовать'}
              </Button>
            </span>
          </div>
          <article className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-3xl bg-white max-md:shrink-0 max-md:overflow-visible">
            <div className="min-h-0 flex-1 overflow-y-auto max-md:overflow-visible">
              <div className="mx-auto flex w-full max-w-3xl flex-col px-12 pt-10 pb-12 max-md:px-5 max-md:pt-5">
                <input
                  ref={file}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  data-testid="news-cover-input"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setCover(f);
                      setSource(f);
                    }
                    e.target.value = '';
                  }}
                />

                <SheetText value={form.title} onChange={set('title')} placeholder="Заголовок" label="Заголовок" maxLength={300} className="text-[32px] leading-[1.2] font-semibold tracking-tight text-neutral-900 max-md:text-[25px]" testId="news-field-title" />
                {fieldError('title')}
                <SheetText value={form.lead} onChange={set('lead')} placeholder="Анонс" label="Анонс" maxLength={1000} className="mt-7 text-[17px] leading-relaxed font-medium text-neutral-800" testId="news-field-lead" />
                {fieldError('lead')}
                <div className="mt-4">
                  <RichText
                    initial={initial?.body ?? ''}
                    onChange={set('body')}
                    placeholder="Текст новости"
                    label="Текст"
                    testId="news-field-body"
                    onImage={uploadNewsImage}
                  />
                </div>
              </div>
            </div>
            <footer className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-t border-neutral-100 px-6 py-3.5 max-md:px-5">
              {error && (
                <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="news-error">
                  {error}
                </p>
              )}
              <span className="ml-auto flex flex-wrap items-center gap-2">
                {item && (
                  <Button isIconOnly size="sm" variant="ghost" aria-label="Удалить" className="rounded-xl text-red-600" isDisabled={busy} onPress={() => setConfirm(true)} data-testid="news-delete">
                    <Trash2 size={16} />
                  </Button>
                )}
                {/* Всегда черновик: у опубликованной — снимает с сайта, поэтому так и подписана. */}
                <Button size="sm" variant="outline" className="rounded-xl" isDisabled={busy || (!!item && !dirty && !item.isPublished)} onPress={() => void publish(false)} data-testid="news-save">
                  <FilePen size={15} /> Сохранить как черновик
                </Button>
              </span>
            </footer>
          </article>
        </div>
        <div className="flex w-[21rem] shrink-0 flex-col gap-3 max-md:w-full" data-testid="news-aside">
          {item && !narrow && (
            <ToggleButtonGroup
              size="sm"
              aria-label="Сбоку"
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={[side]}
              onSelectionChange={(keys) => setSide([...keys][0] === 'comments' ? 'comments' : 'info')}
              className="h-10 w-full shrink-0 [&>*]:h-full [&>*]:flex-1 [&>*:not([data-selected])]:bg-white [&>*:not([data-selected])]:text-sky-950 [&>[data-selected]]:bg-yellow-400 [&>[data-selected]]:text-sky-950"
            >
              <ToggleButton id="info" data-testid="news-side-info">
                Инфо
              </ToggleButton>
              <ToggleButton id="comments" data-testid="news-side-comments">
                Комментарии{talk > 0 && <span className="tabular-nums">{talk}</span>}
              </ToggleButton>
            </ToggleButtonGroup>
          )}
          {(narrow || side === 'info' || !item) && (
            <NewsAside
              item={item}
              card={initial?.authorCard ?? null}
              author={item ? authorOf(item) : (me?.name ?? 'Администратор')}
              avatar={initial ? (initial.authorCard?.avatar ?? null) : (me?.avatar ?? null)}
              publishedOn={form.publishedOn}
              onDate={set('publishedOn')}
              dateError={errors.published_on}
              body={form.body}
              cover={preview}
              comments={talk}
              onPickCover={() => file.current?.click()}
              onCropCover={() => void openCrop()}
            />
          )}
          {item && (narrow || side === 'comments') && <Comments key={item.id} news={item.id} look="desk" closed={!item.isPublished} onCount={setTalk} className="min-h-0 flex-1 max-md:flex-none" />}
        </div>
      </Desk>
      {cropping && (
        <CoverCrop
          file={cropping}
          onClose={() => setCropping(null)}
          onDone={(f) => {
            setCover(f);
            setCropping(null);
          }}
        />
      )}
      <AlertSheet isOpen={confirm} onOpenChange={(open) => !open && setConfirm(false)} testId="news-confirm">
        <AlertDialog.Header>
          <AlertDialog.Icon status="danger" />
          <AlertDialog.Heading>{Object.keys(ids).length > 1 ? `Удалить версию «${LANG_LABEL[lang]}»?` : 'Удалить новость?'}</AlertDialog.Heading>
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
    </>
  );
}
