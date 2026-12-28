'use client';

/* Рейтинг-лист. Колонки — по замечаниям федерации ✳ (15.09.2026,
   docs/refs/zamechaniya-reyting-i-vvod-rezultatov-2026-09-15.md): № по порядку в
   показанном списке, рейтинг, ФАМИЛИЯ Имя Отчество, год рождения, регион.
   Матчи, победы и история — в карточке спортсмена, куда ведёт строка.

   Рисуется общим `DataTable` ✳ (28.10.2026, решение владельца продукта: все
   таблицы одинаковые) — в **серверном режиме**: лист постраничный, и сортировка
   на клиенте переставляла бы строки внутри страницы, а не по всему листу —
   первым оказался бы не первый в рейтинге. Таблица показывает состояние и
   сообщает о его смене; запрос собирает экран (`views/rating`), считает бэкенд
   (`GET /api/rating/?sort=…`). Состояние у экрана — в типах TanStack Table
   (`SortingState`, `ColumnFiltersState`, `PaginationState`, решение 16.09.2026),
   здесь оно переводится в язык `DataTable` и обратно.

   Возрастная категория здесь — выборка из общего рейтинга, а не отдельный
   рейтинг (п. 7.2–7.3 Положения): отбор сужает список, значения те же.

   «Выгрузить в Excel» ✳ (01.10.2026) — файл собирает сервер: на экране одна
   страница листа, а в файл идёт весь отбор в том же порядке. С 28.10.2026
   выгрузка и «Добавить спортсмена» — в меню «⋯» справа над таблицей. */

import type { ColumnFiltersState, OnChangeFn, PaginationState, SortingState } from '@tanstack/react-table';
import { Download, FileUp, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { fio, num2, type ListImportResult, type NewAthlete, type RatingList, type RatingProfile } from '@/entities/rating';
import { useNarrow } from '@/shared/kit/app';
import { downloadFile } from '@/shared/lib/download';
import { useInSiteFrame } from '@/shared/lib/siteFrame';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { TableTools, type TableAction } from '@/shared/ui/TableTools';
import { ViewToggle } from '@/shared/ui/ViewToggle';
import { AthleteForm, ImportListForm } from '@/features/rating-admin';

import { RatingCards } from './RatingCards';
import { Button } from '@heroui/react';
import { PersonName } from '@/shared/ui/PersonName';

export const SEX_ITEMS = ['Все', 'Мужчины', 'Женщины'];
export const AGE_ITEMS = ['Все возрасты', 'U11', 'U13', 'U15', 'U17', 'U19', 'U21'];
export const STATUS_ITEMS = ['Активные', 'Неактивные', 'Все'];
/** Первый пункт отбора по региону — «без отбора»; сами регионы приходят с сервера ✳ (30.11.2026). */
export const ALL_REGIONS = 'Все регионы';
/** Первый пункт отбора по стране ✳ (04.12.2026). */
export const ALL_COUNTRIES = 'Все страны';

/** Отбор, которого нет в колонках: пол, возрастная ступень, статус, регион
    ✳ (30.11.2026). Поиск — фильтр колонки «Фамилия Имя Отчество»: он про неё и есть. */
export type RatingFacets = { sex: string; age: string; status: string; region: string; country: string };

const download = downloadFile;

function columns(narrow: boolean, offset: number): DataColumn<RatingProfile>[] {
  const num: DataColumn<RatingProfile> = {
    id: 'num',
    label: '№',
    // Номер сквозной по листу, а не по странице: на второй сотне идёт 101-й.
    render: (_, i) => <span className="text-neutral-500">{offset + i + 1}</span>,
    className: narrow ? 'w-12' : 'w-16',
  };
  const value: DataColumn<RatingProfile> = {
    id: 'value',
    label: 'Рейтинг',
    align: 'right',
    sortable: true,
    // У рейтинга первый щелчок — по убыванию: сильнейший сверху.
    descFirst: true,
    className: narrow ? 'w-20' : 'w-28',
    render: (r) => (
      <span className="font-semibold" data-testid="rating-value">
        {num2(r.value)}
      </span>
    ),
  };
  if (narrow) {
    return [
      num,
      {
        id: 'name',
        label: 'Спортсмен',
        rowHeader: true,
        sortable: true,
        render: (r) => (
          <PersonName name={fio(r.name)} src={r.photo} id={r.userId} sex={r.sex} sub={[r.birthYear, r.region].filter(Boolean).join(' · ') || '—'} />
        ),
      },
      value,
    ];
  }
  return [
    num,
    value,
    {
      id: 'name',
      label: 'Фамилия Имя Отчество',
      rowHeader: true,
      sortable: true,
      render: (r) => <PersonName name={fio(r.name)} src={r.photo} id={r.userId} sex={r.sex} />,
    },
    {
      id: 'birth_year',
      label: 'Год рождения',
      sortable: true,
      render: (r) => <span className="text-neutral-600">{r.birthYear ?? '—'}</span>,
    },
    {
      id: 'region',
      label: 'Регион',
      sortable: true,
      render: (r) => <span className="text-neutral-600">{r.region || '—'}</span>,
    },
  ];
}

export function RatingTable({
  data,
  loading,
  error,
  facets,
  sorting,
  columnFilters,
  pagination,
  exportHref,
  onAddAthlete,
  onCreateAthlete,
  onImport,
  onImported,
  regions = [],
  countries = [],
  onFacets,
  onSortingChange,
  onColumnFiltersChange,
  onPaginationChange,
  cards = false,
  onView,
  cardHref = (id) => '/rating/' + id,
}: {
  /** Адрес карточки спортсмена по строке: на сайте — публичная, в кабинете председателя — его ✳ 04.12.2026. */
  cardHref?: (userId: string) => string;
  /** Вид карточками ✳ (23.11.2026); нет — таблица. */
  cards?: boolean;
  /** «Карточки · Таблица» справа над листом ✳ (24.11.2026); нет — переключателя нет (гость). */
  onView?: (cards: boolean) => void;
  data: RatingList | null;
  loading: boolean;
  error: string | null;
  /** Адрес файла Excel с показанным отбором и сортировкой. */
  exportHref: string;
  /** «Добавить спортсмена» — только председателю ГСК; нет — пункта нет. */
  onAddAthlete?: () => void;
  /** Завести спортсмена из панели настроек на телефоне ✳ (03.11.2026). */
  onCreateAthlete?: (athlete: NewAthlete) => Promise<void>;
  /** «Загрузить из Excel» ✳ (30.11.2026) — только председателю ГСК; нет — пункта нет. */
  onImport?: () => void;
  /** Лист загружен из панели настроек на телефоне — экран перечитывает лист. */
  onImported?: (result: ListImportResult) => void;
  /** Регионы для отбора — список сервера ✳ (30.11.2026); пусто — группы нет. */
  regions?: string[];
  /** Страны для отбора ✳ (04.12.2026) — у председателя ГСК; пусто — группы нет. */
  countries?: string[];
  facets: RatingFacets;
  sorting: SortingState;
  columnFilters: ColumnFiltersState;
  pagination: PaginationState;
  onFacets: (patch: Partial<RatingFacets>) => void;
  onSortingChange: OnChangeFn<SortingState>;
  onColumnFiltersChange: OnChangeFn<ColumnFiltersState>;
  onPaginationChange: OnChangeFn<PaginationState>;
}) {
  const narrow = useNarrow();
  const router = useRouter();
  const rows = data?.results ?? [];
  const query = String(columnFilters.find((f) => f.id === 'name')?.value ?? '');
  const canExport = !error && !!data?.count;

  // Отбор и действия — данными: на телефоне они уходят в одну панель
  // настроек (`TableTools`), на десктопе — «Фильтры» и «⋯» ✳ (03.11.2026).
  const groups = [
    { label: 'Пол', items: SEX_ITEMS, active: facets.sex, onPick: (v: string) => onFacets({ sex: v }) },
    { label: 'Возраст', items: AGE_ITEMS, active: facets.age, onPick: (v: string) => onFacets({ age: v }) },
    { label: 'Статус', items: STATUS_ITEMS, active: facets.status, onPick: (v: string) => onFacets({ status: v }) },
    // Регион ✳ (30.11.2026): закреплённый список сервера. Прежние написания
    // («БҚО») в него не входят и этим отбором не находятся (вопрос 5.21).
    // Страна ✳ (04.12.2026): сервер выводит её из региона карточки (`server/rating/countries.ts`).
    ...(countries.length
      ? [{ label: 'Страна', items: [ALL_COUNTRIES, ...countries], active: facets.country, onPick: (v: string) => onFacets({ country: v }) }]
      : []),
    ...(regions.length
      ? [{ label: 'Регион', items: [ALL_REGIONS, ...regions], active: facets.region, onPick: (v: string) => onFacets({ region: v }) }]
      : []),
  ];
  // Редкие действия — не на виду ✳ (28.10.2026). Пустой отбор выгружать
  // незачем. На телефоне у каждого — свой вид в панели ✳ (03.11.2026): форма
  // спортсмена и что уйдёт в файл.
  const summary = groups.filter((g) => g.active !== g.items[0]).map((g) => g.active);
  const inSite = useInSiteFrame();
  const actions: TableAction[] = [
    ...(onAddAthlete
      ? [
          {
            id: 'add',
            label: 'Добавить спортсмена',
            icon: <UserPlus size="1rem" />,
            testId: 'athlete-open',
            onAction: onAddAthlete,
            panel: onCreateAthlete
              ? ({ close }: { close: () => void }) => (
                  <AthleteForm
                    onSubmit={async (a) => {
                      await onCreateAthlete(a);
                      close();
                    }}
                  />
                )
              : undefined,
          },
        ]
      : []),
    ...(onImport
      ? [
          {
            id: 'import',
            label: 'Загрузить из Excel',
            icon: <FileUp size="1rem" />,
            testId: 'rating-import',
            onAction: onImport,
            panel: onImported ? () => <ImportListForm onDone={onImported} /> : undefined,
          },
        ]
      : []),
    ...(canExport
      ? [
          {
            id: 'export',
            label: 'Выгрузить в Excel',
            icon: <Download size="1rem" />,
            testId: 'rating-export',
            onAction: () => download(exportHref),
            panel: ({ close }: { close: () => void }) => (
              <div className="flex flex-col gap-5" data-testid="export-details">
                <dl className="m-0 text-[0.875rem]">
                  {(
                    [
                      ['Спортсменов в файле', String(data?.count ?? 0)],
                      ['Отбор', summary.length ? summary.join(' · ') : 'Без отбора'],
                      ['Поиск', query || '—'],
                      ['Колонки', '№, рейтинг, ФИО, год рождения, регион'],
                      ['Файл', 'Excel, .xlsx'],
                    ] as [string, string][]
                  ).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[9rem_1fr] gap-3 border-b border-neutral-100 py-2.5 last:border-b-0">
                      <dt className="text-neutral-500">{k}</dt>
                      <dd className="m-0 min-w-0">{v}</dd>
                    </div>
                  ))}
                </dl>
                <Button
                  variant="primary"
                  className="w-full rounded-xl"
                  data-testid="export-download"
                  onPress={() => {
                    download(exportHref);
                    close();
                  }}
                >
                  <Download size="1rem" /> Скачать
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <DataTable
      site={inSite}
      ariaLabel="Рейтинг-лист"
      rows={rows}
      columns={columns(narrow, pagination.pageIndex * pagination.pageSize)}
      getId={(r) => r.userId}
      fixed={narrow}
      loading={loading}
      error={error ? 'Рейтинг не загрузился: ' + error : null}
      empty="По такому отбору никого нет"
      search={{ placeholder: 'Фамилия или регион' }}
      filters={<TableTools place="filters" groups={groups} actions={actions} />}
      actions={
        <>
          {onView && <ViewToggle cards={cards} onChange={onView} testIds={{ cards: 'rating-view-cards', table: 'rating-view-table' }} />}
          {/* На сайте действие одно — сразу кнопкой, без «⋯» ✳ (12.12.2026, просьба владельца продукта); на телефоне — в панели настроек. */}
          {inSite && !narrow ? (
            canExport && (
              <button
                type="button"
                onClick={() => download(exportHref)}
                aria-label="Выгрузить в Excel"
                className="inline-flex shrink-0 cursor-pointer items-center gap-2 border border-neutral-200 bg-white px-5 font-[inherit] text-sm font-medium text-neutral-900 hover:bg-neutral-50"
                data-testid="rating-export"
              >
                <Download className="size-4" aria-hidden /> Excel
              </button>
            )
          ) : (
            <TableTools place="actions" groups={groups} actions={actions} />
          )}
        </>
      }
      onRowAction={(r) => router.push(cardHref(r.userId))}
      rowProps={(r) => ({ 'data-testid': 'rating-row', 'data-player': r.name })}
      cards={cards ? (shown) => <RatingCards site={inSite} rows={shown} first={pagination.pageIndex * pagination.pageSize} onOpen={(id) => router.push(cardHref(id))} /> : undefined}
      server={{
        query,
        // Поиск — фильтр колонки «Фамилия Имя Отчество» (состояние экрана).
        onQuery: (q) => onColumnFiltersChange((old) => [...old.filter((f) => f.id !== 'name'), { id: 'name', value: q }]),
        sort: sorting[0] ? { column: sorting[0].id, direction: sorting[0].desc ? 'descending' : 'ascending' } : null,
        onSort: (d) => onSortingChange([{ id: String(d.column), desc: d.direction === 'descending' }]),
        page: pagination.pageIndex,
        pages: Math.ceil((data?.count ?? 0) / pagination.pageSize),
        onPage: (p) => onPaginationChange((old) => ({ ...old, pageIndex: p })),
      }}
    />
  );
}
