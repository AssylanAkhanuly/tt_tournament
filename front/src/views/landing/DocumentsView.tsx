/* Раздел «Документы» сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Документы»: отбор по категории и году, дата,
   поиск, скачивание, история замены; SITE.md «Документы и галерея»). Отбор — ссылками (`?category=&year=&q=`),
   данные — с сервера готовыми (`app/(site)/documents`).

   ✳ 12.12.2026 (образец владельца продукта — «Documents» из DrewHub, pinterest.com/pin/1108800370779769885, тот же,
   что у кабинета администратора): в шапке (`PageHero`) поиск и «Год», под ними по центру
   полосой — «Все» и папки-категории карточками (отбор, как месяцы календаря), ниже список документов белой
   карточкой с колонками «Название», «Файл», «Дата» и круглой кнопкой скачивания. Значок файла и папка — общие с кабинетом (`shared/ui/DocumentParts`).

   ✳ 16.12.2026 (рамка и вид — по образцу toulousefc.com, как календарь): тёмная страница, огромный узкий заголовок,
   тёмные поиск и «Год», папки — тёмными карточками (выбранная — с золотой рамкой), список — полупрозрачной панелью,
   заголовок списка — узкой гарнитурой золотом, кнопка скачивания — золотым кругом при наведении. */

import { ChevronDown, Download } from 'lucide-react';
import Link from 'next/link';

import type { DocumentItem, DocumentsPage } from '@/server/site/documents';
import { DOCUMENT_CATEGORY_LABEL, type DocumentCategory } from '@/shared/lib/siteMedia';
import { FileBadge, fileLabel, FolderBody, type DocumentFolder, type FolderCard } from '@/shared/ui/DocumentParts';

import { FilterChips, hrefWith } from './calendarParts';
import { CenterStrip } from './CenterStrip';
import { newsDate } from './format';
import { HeroSearch, PageHero } from './PageHero';
import { CONTAINER } from './shot';
import { FilterPopover } from './SiteFilters';
import { CONDENSED } from './landingStyles';
import { SiteFrame } from './SiteFrame';

export type DocumentsFilter = {
  category: DocumentCategory | null;
  year: number | null;
  q: string;
};

const BASE = '/documents';
/** Колонки списка на широком экране — одни у шапки и строк. */
const COLUMNS = 'md:grid md:grid-cols-[minmax(0,1fr)_9rem_11rem_2.75rem] md:items-center md:gap-6';

/** «Все» — сумма папок. */
const allOf = (folders: DocumentFolder[]): FolderCard => ({
  category: 'all',
  count: folders.reduce((n, f) => n + f.count, 0),
  size: folders.reduce((n, f) => n + f.size, 0),
});

/** Тёмная папка: подложка — синий градиент, тексты общего `FolderBody` — белым. */
const DARK_FOLDER =
  'flex flex-col gap-4 rounded-3xl bg-[linear-gradient(160deg,var(--color-sky-700),var(--color-sky-900))] p-4 text-left transition-shadow md:p-5 [&_.text-neutral-900]:text-white [&_.text-neutral-500]:text-white/60';

const paramsOf = (f: DocumentsFilter) => ({ category: f.category ?? undefined, year: f.year ? String(f.year) : undefined, q: f.q || undefined });

function DocumentRow({ d }: { d: DocumentItem }) {
  const file = fileLabel(d.format, d.size);
  return (
    <li className={`flex items-start gap-3 border-t border-white/10 px-4 py-4 md:px-6 ${COLUMNS}`} data-testid="doc-item" data-category={d.category} data-year={d.year ?? ''}>
      <div className="flex min-w-0 flex-1 items-start gap-3 md:gap-4">
        <FileBadge format={d.format} />
        <div className="min-w-0 flex-1">
          <p className="m-0 leading-snug font-semibold break-words text-white" data-testid="doc-item-title">
            {d.url ? (
              <a href={d.url} className="hover:text-yellow-400">
                {d.title}
              </a>
            ) : (
              d.title
            )}
          </p>
          <p className="m-0 mt-1 text-[13px] text-white/55" data-testid="doc-item-meta">
            {DOCUMENT_CATEGORY_LABEL[d.category]}
            <span className="md:hidden">
              {' · '}
              {newsDate(d.publishedOn)}
              {file && ' · ' + file}
            </span>
          </p>
          {d.versions.length > 0 && (
            <details className="group mt-2 text-[13px]" data-testid="doc-item-history">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-white/85 [&::-webkit-details-marker]:hidden">
                Прежние версии · {d.versions.length}
                <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <ul className="m-0 mt-2 list-none border-l-2 border-white/15 p-0 pl-3">
                {d.versions.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1 text-white/60" data-testid="doc-item-version">
                    {v.url ? (
                      <a href={v.url} className="min-w-0 break-all text-white/75 underline-offset-2 hover:underline" data-testid="doc-item-version-link">
                        {v.fileName || v.format}
                      </a>
                    ) : (
                      <span>{v.fileName}</span>
                    )}
                    <span className="text-white/45 tabular-nums">до {newsDate(v.replacedAt.slice(0, 10))}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
      <span className="hidden text-sm text-white/65 tabular-nums md:block">{file}</span>
      <time dateTime={d.publishedOn} className="hidden text-sm text-white/65 md:block">
        {newsDate(d.publishedOn)}
      </time>
      {d.url && (
        <a
          href={d.url}
          aria-label={'Скачать: ' + d.title}
          title="Скачать"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-yellow-400 hover:text-sky-950"
          data-testid="doc-item-download"
        >
          <Download className="size-[1.125rem]" aria-hidden />
        </a>
      )}
    </li>
  );
}

export function DocumentsView({ page, filter }: { page: DocumentsPage; filter: DocumentsFilter }) {
  const params = paramsOf(filter);
  const filtered = !!(filter.category || filter.year || filter.q);
  return (
    <SiteFrame testId="site-documents" dark>
      <PageHero title="Документы" dark>
        <div className="flex w-full max-w-3xl items-center justify-center gap-2 md:gap-3">
          <HeroSearch action={BASE} q={filter.q} placeholder="Поиск по названию" testId="docs-search-input" keep={{ category: params.category, year: params.year }} dark />
          {page.years.length > 1 && (
            <FilterPopover label={filter.year ? String(filter.year) : 'Год'} on={!!filter.year} testId="docs-year" dark>
              <FilterChips label="Год" name="year" options={page.years.map((y) => [String(y), String(y)])} base={BASE} params={params} testId="docs-year-option" dark />
            </FilterPopover>
          )}
        </div>
        {page.folders.length > 0 && (
          <CenterStrip label="Папки" current={filter.category ?? ''} testId="docs-folders">
            {[allOf(page.folders), ...page.folders].map((f) => {
              const category = f.category === 'all' ? null : f.category;
              const on = filter.category === category;
              return (
                <Link
                  key={f.category}
                  href={hrefWith(BASE, params, { category: category ?? undefined })}
                  scroll={false}
                  aria-current={on ? 'true' : undefined}
                  data-near={on && category ? '' : undefined}
                  // Папка тёмной карточкой ✳ 16.12.2026: содержимое — общее с кабинетом, цвета текста перекрашены здесь.
                  className={`${DARK_FOLDER} ${on ? 'ring-2 ring-yellow-400 ring-inset' : 'ring-1 ring-white/10 ring-inset hover:ring-white/30'} w-40 shrink-0 md:w-52`}
                  data-testid={'docs-category-' + f.category}
                  data-active={String(on)}
                >
                  <FolderBody folder={f} />
                </Link>
              );
            })}
          </CenterStrip>
        )}
      </PageHero>
      <div className={`${CONTAINER} flex flex-col gap-9 pb-16 md:gap-11 md:pb-24`}>
        <section>
          <h2 className={`${CONDENSED} m-0 mb-5 text-3xl text-yellow-400 md:text-4xl`}>{filter.category ? DOCUMENT_CATEGORY_LABEL[filter.category] : 'Все документы'}</h2>
          {page.documents.length ? (
            <div className="overflow-hidden rounded-3xl bg-white/5 ring-1 ring-white/10">
              <div className={`hidden bg-white/5 px-6 py-3.5 font-[family-name:var(--font-poster)] text-[13px] font-bold tracking-wide text-white/55 uppercase ${COLUMNS}`} aria-hidden>
                <span>Название</span>
                <span>Файл</span>
                <span>Дата</span>
                <span />
              </div>
              <ul className="m-0 list-none p-0 max-md:[&>li:first-child]:border-t-0" data-testid="docs-list">
                {page.documents.map((d) => (
                  <DocumentRow key={d.id} d={d} />
                ))}
              </ul>
            </div>
          ) : (
            <p className="m-0 rounded-3xl border border-dashed border-white/20 px-6 py-10 text-center text-white/60" data-testid="docs-empty">
              {filtered ? 'По отбору документов нет' : 'Документов пока нет'}
            </p>
          )}
        </section>
      </div>
    </SiteFrame>
  );
}
