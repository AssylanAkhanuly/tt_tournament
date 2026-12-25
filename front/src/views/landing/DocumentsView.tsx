/* Раздел «Документы» сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Документы»: отбор по категории и году, дата,
   поиск, скачивание, история замены; SITE.md «Документы и галерея»). Отбор — ссылками (`?category=&year=&q=`),
   данные — с сервера готовыми (`app/(site)/documents`).

   ✳ 12.12.2026 (образец владельца продукта — «Documents» из DrewHub, pinterest.com/pin/1108800370779769885, тот же,
   что у кабинета администратора): в шапке (`PageHero`) поиск и «Год», под ними по центру
   полосой — «Все» и папки-категории карточками (отбор, как месяцы календаря), ниже список документов белой
   карточкой с колонками «Название», «Файл», «Дата» и круглой кнопкой скачивания. Значок файла и папка — общие с кабинетом (`shared/ui/DocumentParts`).

   ✳ 20.12.2026 — новый вид сайта: папки и список — белыми карточками, поиск и «Год» — под снимком. */

import { ChevronDown, Download } from 'lucide-react';
import Link from 'next/link';

import type { DocumentItem, DocumentsPage } from '@/server/site/documents';
import { DIVISION_LABEL, DIVISIONS, type Division } from '@/shared/lib/divisions';
import { DOCUMENT_CATEGORY_LABEL, documentsHref, type DocumentCategory } from '@/shared/lib/siteMedia';
import { FileBadge, fileLabel, FolderBody, type DocumentFolder, type FolderCard } from '@/shared/ui/DocumentParts';

import { hrefWith } from './calendarParts';
import { CenterStrip } from './CenterStrip';
import { newsDate } from './format';
import { HeroSearch, PageHero, Toolbar } from './PageHero';
import { SiteFilterMenu } from './SiteFilters';
import { INNER } from './court/courtStyles';
import { EMPTY, FOCUS } from './landingStyles';
import { HEADING, SiteFrame } from './SiteFrame';

export type DocumentsFilter = {
  category: DocumentCategory | null;
  year: number | null;
  q: string;
  /** Команда — по названию документа (`divisionOfTitle`). */
  division: Division | null;
};

/** Колонки списка на широком экране. */
const COLUMNS = 'md:grid md:grid-cols-[minmax(0,1fr)_9rem_11rem_2.75rem] md:items-center md:gap-6';

/** «Все» — сумма папок. */
const allOf = (folders: DocumentFolder[]): FolderCard => ({
  category: 'all',
  count: folders.reduce((n, f) => n + f.count, 0),
  size: folders.reduce((n, f) => n + f.size, 0),
});

/** Отбор в адресе; у страницы команды команда — в пути (`documentsHref`), не в адресе. */
const paramsOf = (f: DocumentsFilter, team: Division | null) => ({ category: f.category ?? undefined, year: f.year ? String(f.year) : undefined, q: f.q || undefined, division: team ? undefined : (f.division ?? undefined) });

/** Значок команды у каждого документа ✳ 25.12.2026 (просьба владельца продукта: значок у всех, и у основной). */
/** Подпись под заголовком страницы команды. */
const TEAM_NOTE: Record<Division, string> = { main: 'Национальная команда', para: 'Пара-национальная команда', deaf: 'Сурдо-национальная команда' };

const DIVISION_BADGE: Record<Division, string> = { main: 'bg-sky-950/8 text-sky-950', para: 'bg-qtt-violet/15 text-qtt-violet', deaf: 'bg-qtt-teal/15 text-qtt-teal' };

function DocumentRow({ d }: { d: DocumentItem }) {
  const file = fileLabel(d.format, d.size);
  return (
    <li className={`flex items-start gap-3 border-t border-sky-950/12 px-4 py-5 md:px-7 ${COLUMNS}`} data-testid="doc-item" data-category={d.category} data-year={d.year ?? ''} data-division={d.division}>
      <div className="flex min-w-0 flex-1 items-start gap-3 md:gap-4">
        <FileBadge format={d.format} />
        <div className="min-w-0 flex-1">
          <p className="m-0 leading-snug text-[17px] font-medium break-words" data-testid="doc-item-title">
            {d.url ? (
              <a href={d.url} className="decoration-1 underline-offset-4 hover:underline">
                {d.title}
              </a>
            ) : (
              d.title
            )}
          </p>
          <p className="m-0 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-neutral-700" data-testid="doc-item-meta">
            <span className={`rounded-[8px] px-2 py-0.5 text-[12px] font-semibold ${DIVISION_BADGE[d.division]}`} data-testid="doc-item-division">{DIVISION_LABEL[d.division]}</span>
            {DOCUMENT_CATEGORY_LABEL[d.category]}
            <span className="md:hidden">
              {' · '}
              {newsDate(d.publishedOn)}
              {file && ' · ' + file}
            </span>
          </p>
          {d.versions.length > 0 && (
            <details className="group mt-2 text-[13px]" data-testid="doc-item-history">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium [&::-webkit-details-marker]:hidden">
                Прежние версии · {d.versions.length}
                <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <ul className="m-0 mt-2 list-none border-l-2 border-sky-950/20 p-0 pl-3">
                {d.versions.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1 text-neutral-700" data-testid="doc-item-version">
                    {v.url ? (
                      <a href={v.url} className="min-w-0 break-all underline-offset-2 hover:underline" data-testid="doc-item-version-link">
                        {v.fileName || v.format}
                      </a>
                    ) : (
                      <span>{v.fileName}</span>
                    )}
                    <span className="tabular-nums">до {newsDate(v.replacedAt.slice(0, 10))}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
      <span className="hidden text-[15px] text-neutral-700 tabular-nums md:block">{file}</span>
      <time dateTime={d.publishedOn} className="hidden text-[15px] text-neutral-700 md:block">
        {newsDate(d.publishedOn)}
      </time>
      {d.url && (
        <a
          href={d.url}
          aria-label={'Скачать: ' + d.title}
          title="Скачать"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-(--pv-accent) text-(--pv-on) outline-offset-2 outline-sky-950 transition-colors hover:bg-[color-mix(in_srgb,var(--pv-accent)_84%,black)] focus-visible:outline-2"
          data-testid="doc-item-download"
        >
          <Download className="size-[1.125rem]" aria-hidden />
        </a>
      )}
    </li>
  );
}

/** `team` — страница одной команды (`/documents/para`…): команда задана путём, в «Фильтре» её нет. */
export function DocumentsView({ page, filter, team = null }: { page: DocumentsPage; filter: DocumentsFilter; team?: Division | null }) {
  const params = paramsOf(filter, team);
  const base = documentsHref(team);
  const groups = [
    ...(team ? [] : [{ label: 'Команда', name: 'division', options: DIVISIONS.map((d): [string, string] => [d, DIVISION_LABEL[d]]) }]),
    ...(page.years.length > 1 ? [{ label: 'Год', name: 'year', options: page.years.map((y): [string, string] => [String(y), String(y)]) }] : []),
  ];
  const filtered = !!(filter.category || filter.year || filter.q || filter.division);
  return (
    <SiteFrame testId="site-documents">
      <PageHero title="Документы" note={team ? <span data-testid="docs-team">{TEAM_NOTE[team]}</span> : undefined} />
      <Toolbar>
        <HeroSearch action={base} q={filter.q} placeholder="Поиск по названию" testId="docs-search-input" keep={{ category: params.category, year: params.year, division: params.division }} />

        {/* ✳ 25.12.2026 (просьба владельца продукта) одна кнопка «Фильтр» с выпадающим меню: «Команда ›» (только у всех документов), «Год ›» */}
        {groups.length > 0 && <SiteFilterMenu base={base} params={params} testId="docs-filter" groups={groups} />}
      </Toolbar>
      <div className={`${INNER} flex flex-col gap-10 pt-4 md:gap-14`}>
        {page.folders.length > 0 && (
          <CenterStrip label="Папки" current={filter.category ?? ''} testId="docs-folders">
            {[allOf(page.folders), ...page.folders].map((f) => {
              const category = f.category === 'all' ? null : f.category;
              const on = filter.category === category;
              return (
                <Link
                  key={f.category}
                  href={hrefWith(base, params, { category: category ?? undefined })}
                  scroll={false}
                  aria-current={on ? 'true' : undefined}
                  data-near={on && category ? '' : undefined}
                  className={`${FOCUS} flex w-44 shrink-0 flex-col gap-4 rounded-[22px] p-5 text-left transition-colors md:w-56 ${on ? 'bg-(--pv-accent) text-(--pv-on) [&_.text-neutral-500]:text-white/80 [&_.text-neutral-900]:text-white [&_.rounded-full]:bg-white/20 [&_.rounded-full]:text-white' : 'bg-white hover:bg-neutral-100'}`}
                  data-testid={'docs-category-' + f.category}
                  data-active={String(on)}
                >
                  <FolderBody folder={f} />
                </Link>
              );
            })}
          </CenterStrip>
        )}
        <section>
          <h2 className={`${HEADING} m-0 mb-5 md:mb-8`}>{filter.category ? DOCUMENT_CATEGORY_LABEL[filter.category] : 'Все документы'}</h2>
          {page.documents.length ? (
            <ul className="m-0 list-none overflow-hidden rounded-[24px] bg-white p-0 text-sky-950 [&>li:first-child]:border-t-0" data-testid="docs-list">
              {page.documents.map((d) => <DocumentRow key={d.id} d={d} />)}
            </ul>
          ) : (
            <p className={EMPTY} data-testid="docs-empty">{filtered ? 'По отбору документов нет' : 'Документов пока нет'}</p>
          )}
        </section>
      </div>
    </SiteFrame>
  );
}
