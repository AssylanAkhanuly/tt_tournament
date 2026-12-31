'use client';

/* Таблица приложения ✳ (28.10.2026, решение владельца продукта: «все таблицы
   одинаковые — сортировка, страницы, поиск — одним компонентом»). HeroUI +
   Tailwind. Рейтинг-лист, турниры, спортсмены и судьи турнира — все через неё.

   Что одинаково у всех:
   - без обёртки и полей, на всю рабочую область (`Table` HeroUI, вариант
     `secondary`, концы шапки не скруглены, поля по краям — как у шапки экрана);
   - сверху одна полоса: поиск, отбор, «N всего», справа действия;
   - заголовок сортируемой колонки — щелчок, значок направления — `SortIcon`;
   - страницы — по центру после последней строки, прокручиваются вместе со
     списком ✳ 03.11.2026, «назад/вперёд» значками (`TablePagination`).

   Два режима. **Клиентский** (по умолчанию): весь список уже пришёл — поиск,
   сортировка и страницы считаются здесь же. **Серверный** (`server`): список
   постраничный, и сортировать на клиенте значило бы переставлять одну
   страницу, а не весь лист, — таблица только показывает состояние и сообщает о
   его смене (рейтинг-лист). */

import { SearchField, Table, type SortDescriptor } from '@heroui/react';
import { Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';

import { SiteSearch } from './siteField';
import { FLOAT_BAR, useUnderHeader } from './useUnderHeader';
import { SortIcon, TablePagination } from './table';
import { Loading } from './Loading';
import { T } from '@/shared/i18n/Site';

export type DataColumn<T> = {
  id: string;
  label: ReactNode;
  render: (row: T, indexOnPage: number) => ReactNode;
  /** Ключ сортировки; нет — колонка не сортируется. `null` — пусто, в конец. */
  sortValue?: (row: T) => string | number | null;
  /** В серверном режиме колонка сортируется, даже без `sortValue`. */
  sortable?: boolean;
  /** Первый щелчок — по убыванию (числа: рейтинг, участники). */
  descFirst?: boolean;
  align?: 'right';
  /** Классы колонки (ширина в фиксированной раскладке и т.п.). */
  className?: string;
  /** Колонка, по которой читалка называет строку. */
  rowHeader?: boolean;
};

export type DataTableServer = {
  query: string;
  onQuery: (q: string) => void;
  sort: SortDescriptor | null;
  onSort: (sort: SortDescriptor) => void;
  page: number;
  pages: number;
  onPage: (page: number) => void;
};

const DEFAULT_PAGE_SIZE = 20; // наше значение

function compare<T>(a: T, b: T, col: DataColumn<T>, dir: SortDescriptor['direction']): number {
  const x = col.sortValue!(a);
  const y = col.sortValue!(b);
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // пустые — в конец
  // Строки — по русскому алфавиту, а не по кодам символов.
  const r = typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y, 'ru') : x < y ? -1 : x > y ? 1 : 0;
  return dir === 'ascending' ? r : -r;
}

export function DataTable<T>({
  ariaLabel,
  rows,
  columns,
  getId,
  search,
  filters,
  count,
  actions,
  defaultSort,
  pageSize = DEFAULT_PAGE_SIZE,
  onRowAction,
  rowProps,
  rowClass,
  empty = 'Ничего не найдено',
  loading,
  error,
  fixed,
  testId,
  server,
  cards,
  bare,
  site,
}: {
  ariaLabel: string;
  rows: T[];
  columns: DataColumn<T>[];
  getId: (row: T) => string;
  /** Поиск в полосе сверху; `text` — что ищется в строке (клиентский режим). */
  search?: { placeholder: string; text?: (row: T) => string; testId?: string };
  /** Отбор рядом с поиском («Фильтры»). */
  filters?: ReactNode;
  /** Подпись числа строк, например `n => 'Судей: ' + n`. У спортсменов её нет
      ✳ (03.11.2026, решение владельца продукта). */
  count?: (n: number) => string;
  /** Действия справа в полосе. */
  actions?: ReactNode;
  defaultSort?: SortDescriptor;
  pageSize?: number;
  onRowAction?: (row: T) => void;
  /** Атрибуты строки для проверок (`data-testid`, `data-*`). */
  rowProps?: (row: T) => Record<string, string>;
  /** Вид отдельной строки — например, пустого места при перетаскивании. */
  rowClass?: (row: T) => string;
  empty?: string;
  loading?: boolean;
  error?: string | null;
  /** Фиксированная раскладка колонок — на узком экране, чтобы не шире экрана. */
  fixed?: boolean;
  testId?: string;
  /** Серверный режим: поиск, сортировка и страницы — у вызывающего. */
  server?: DataTableServer;
  /** Вид карточками ✳ (23.11.2026): строки показанной страницы рисует вызывающий
      (сетка карточек) — полоса сверху, пустое состояние и страницы те же. */
  cards?: (rows: T[]) => ReactNode;
  /** Без белой подложки — внутри доски (`widgets/content-desk`) ✳ 12.12.2026. */
  bare?: boolean;
  /** Таблица на странице сайта ✳ (12.12.2026, просьба владельца продукта: «поиск — как в новостях»): поиск и
      отбор — полосой страниц сайта (`siteField`). Ищет по-прежнему на ходу. */
  site?: boolean;
}) {
  const [ownQuery, setOwnQuery] = useState('');
  const [ownSort, setOwnSort] = useState<SortDescriptor | null>(defaultSort ?? null);
  const [ownPage, setOwnPage] = useState(0);
  const scroller = useUnderHeader<HTMLDivElement>(bare || site || !cards);

  const query = server ? server.query : ownQuery;
  const sort = server ? server.sort : ownSort;

  const view = useMemo(() => {
    if (server) return { shown: rows, total: rows.length, pages: server.pages, page: server.page };
    const q = ownQuery.trim().toLowerCase();
    const found = q && search?.text ? rows.filter((r) => search.text!(r).toLowerCase().includes(q)) : rows;
    const col = ownSort && columns.find((c) => c.id === ownSort.column && c.sortValue);
    const sorted = col ? [...found].sort((a, b) => compare(a, b, col, ownSort!.direction)) : found;
    const pages = Math.ceil(sorted.length / pageSize);
    const page = Math.min(ownPage, Math.max(0, pages - 1)); // сузили поиск — держимся последней
    return { shown: sorted.slice(page * pageSize, (page + 1) * pageSize), total: sorted.length, pages, page };
  }, [server, rows, ownQuery, ownSort, ownPage, pageSize, search, columns]);

  const byId = useMemo(() => new Map(view.shown.map((r) => [getId(r), r])), [view.shown, getId]);

  const onQuery = (q: string) => {
    if (server) server.onQuery(q);
    else {
      setOwnQuery(q);
      setOwnPage(0);
    }
  };
  const onSort = (d: SortDescriptor) => {
    // Новая колонка с `descFirst` начинает с убывания: сильнейший сверху.
    const col = columns.find((c) => c.id === d.column);
    const next: SortDescriptor =
      col?.descFirst && sort?.column !== d.column ? { column: d.column, direction: 'descending' } : d;
    if (server) server.onSort(next);
    else {
      setOwnSort(next);
      setOwnPage(0);
    }
  };
  const onPage = (p: number) => (server ? server.onPage(p) : setOwnPage(p));

  const edge =
    '[&_th]:rounded-none [&_th:first-child]:pl-6 [&_td:first-child]:pl-6 [&_th:last-child]:pr-6 [&_td:last-child]:pr-6';

  // Таблица прокручивается вместе со страницей, её шапка остаётся ✳ (31.12.2026, просьба владельца продукта: «прокрутка — у страницы, не внутри
  // карточки»). Прокручивает одна область — и вниз, и вбок, поэтому обёртки HeroUI своей прокрутки не делают.
  // Без кромки и тени: у липкой шапки они шли прямой линией мимо скруглённого угла.
  const page = !bare && !site && !cards;
  const pinned = page
    ? ' overflow-visible grid-cols-[minmax(min-content,1fr)] [&>*]:overflow-visible [&_th]:sticky [&_th]:top-0 [&_th]:z-[5] ' + 'md:[&_th:first-child]:pin-corner-l md:[&_th:last-child]:pin-corner-r'
    : '';

  return (
    // Таблица кабинета — своим контейнером над узором оболочки ✳ 16.12.2026 («всё — в контейнерах, без общей обёртки»):
    // поиск, отбор и кнопки — отдельными элементами над узором, стеклом обёрнута только сама таблица.
    <div className={'relative flex min-h-0 flex-1 flex-col ' + (bare || site ? '' : 'gap-3 md:m-3')} data-testid={testId}>
      {site && (search || filters || actions) ? (
        // Полоса — та же, что у остальных страниц сайта (`shared/ui/siteField`) ✳ 28.12.2026.
        <div className="flex shrink-0 items-center gap-2 px-3 pt-4 pb-8 md:flex-wrap md:px-8 md:pt-5 md:pb-10" data-testid="table-site-bar">
          {search && (
            <SiteSearch
              input={{ value: query, onChange: (e) => onQuery(e.target.value), placeholder: search.placeholder, 'data-testid': search.testId }}
              onSubmit={(e) => {
                e.preventDefault();
                // Отбор уже применён — на телефоне убираем клавиатуру, чтобы показать строки.
                (document.activeElement as HTMLElement | null)?.blur();
              }}
            />
          )}
          {filters}
          {actions}
        </div>
      ) : (search || filters || count || actions) && (
        <div data-float className={'flex shrink-0 flex-wrap items-center gap-3 max-md:flex-nowrap ' + (bare ? 'border-b border-neutral-200 px-6 py-3 max-md:px-4' : FLOAT_BAR + ' max-md:px-4 max-md:pt-3')}>
          {search && (
            // На телефоне поиск — на всю строку, значок настроек рядом.
            <SearchField aria-label="Поиск" value={query} onChange={onQuery} className="min-w-0 max-md:flex-1 md:w-72">
              <SearchField.Group className="w-full rounded-xl">
                <SearchField.SearchIcon />
                <SearchField.Input placeholder={search.placeholder} data-testid={search.testId} />
                <SearchField.ClearButton />
              </SearchField.Group>
            </SearchField>
          )}
          {filters}
          {count && !error && !loading && (
            <span className={'text-[0.8125rem] text-neutral-500 ' + (bare ? '' : 'rounded-full bg-shell-page px-2.5 py-1 whitespace-nowrap max-md:hidden')} data-testid="table-count">
              {count(view.total)}
            </span>
          )}
          {/* На телефоне место отдаётся поиску. */}
          <div className="flex-1 max-md:hidden" />
          {actions}
        </div>
      )}

      {/* Прокручивается страница целиком, полоса и вкладки плавают над ней ✳ (31.12.2026). */}
      <div ref={scroller} className={'min-h-0 flex-1 ' + (bare || site ? 'overflow-auto' : cards ? 'overflow-x-hidden overflow-y-auto' : 'overflow-auto md:-mx-3 md:-mb-3 md:px-3 md:pb-6')} data-under-footer={bare || site ? undefined : true} data-testid="table-scroll">
        <div className={page ? 'min-w-min overflow-clip bg-(--glass-fill) max-md:min-h-full md:rounded-3xl' : 'contents'}>
        {error ? (
          <p className="px-6 py-4 text-[0.8125rem] text-red-600" data-testid="table-error">
            {error}
          </p>
        ) : cards ? (
          view.shown.length ? (
            cards(view.shown)
          ) : loading ? (
            <Loading />
          ) : (
            <p className="py-6 text-center text-[0.8125rem] text-neutral-500" data-testid="table-empty">
              {site ? <T>{empty}</T> : empty}
            </p>
          )
        ) : (
          <Table variant="secondary" className={edge + pinned}>
            <Table.ScrollContainer>
              <Table.Content
                aria-label={ariaLabel}
                className={fixed ? 'table-fixed' : undefined}
                sortDescriptor={sort ?? undefined}
                onSortChange={onSort}
                onRowAction={onRowAction ? (key) => byId.get(String(key)) && onRowAction(byId.get(String(key))!) : undefined}
              >
                <Table.Header>
                  {columns.map((c) => {
                    const sortable = c.sortable || !!c.sortValue;
                    return (
                      <Table.Column
                        key={c.id}
                        id={c.id}
                        isRowHeader={c.rowHeader}
                        allowsSorting={sortable}
                        data-testid={sortable ? 'sort-' + c.id : undefined}
                        className={(c.align === 'right' ? 'text-right ' : '') + (c.className ?? '')}
                      >
                        {({ sortDirection }) => (
                          <span
                            className={
                              'inline-flex min-w-0 items-center gap-1 ' + (c.align === 'right' ? 'w-full justify-end' : '')
                            }
                          >
                            <span className="truncate">{site ? <T sense="число">{c.label}</T> : c.label}</span>
                            {sortable && (
                              <SortIcon
                                dir={sortDirection === 'ascending' ? 'asc' : sortDirection === 'descending' ? 'desc' : false}
                              />
                            )}
                          </span>
                        )}
                      </Table.Column>
                    );
                  })}
                </Table.Header>
                <Table.Body
                  renderEmptyState={() =>
                    loading ? (
                      <Loading />
                    ) : (
                      <p className="py-6 text-center text-[0.8125rem] text-neutral-500" data-testid="table-empty">
                        {site ? <T>{empty}</T> : empty}
                      </p>
                    )
                  }
                >
                  {view.shown.map((row, i) => (
                    <Table.Row
                      key={getId(row)}
                      id={getId(row)}
                      className={(onRowAction ? 'cursor-pointer ' : '') + 'tabular-nums ' + (rowClass?.(row) ?? '')}
                      {...rowProps?.(row)}
                    >
                      {columns.map((c) => (
                        <Table.Cell key={c.id} className={c.align === 'right' ? 'text-right' : undefined}>
                          {c.render(row, i)}
                        </Table.Cell>
                      ))}
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        )}
        {/* Страницы — в самом конце списка, после последней строки, а не
            прибиты к низу области ✳ (03.11.2026, решение владельца продукта). */}
        <TablePagination page={view.page} pages={view.pages} onPage={onPage} site={site} />
        </div>
      </div>
    </div>
  );
}
