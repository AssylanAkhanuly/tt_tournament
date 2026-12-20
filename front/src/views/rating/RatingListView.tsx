'use client';

/* Рейтинг игроков — публичная страница (ТЗ §3, экран Э0.4).

   Открыта без входа: таблица с отбором, строка ведёт в карточку спортсмена.
   Данные приходят с бэкенда; расчёта на фронте нет вовсе. Значение живое:
   посчитали — сразу действует.

   Состояние таблицы — TanStack Table ✳ (16.09.2026): сортировка, фильтр
   колонки и страница живут здесь и уходят в запрос. Считает сервер: лист
   постраничный, и сортировка на клиенте переставляла бы строки внутри
   страницы, а не по всему листу.

   Выгрузка в Excel ✳ (01.10.2026) берёт тот же запрос без страницы: в файле
   весь отбор в показанном порядке, собирает его сервер.

   Председателю ГСК ✳ (11.09.2026) — «Добавить спортсмена»: карточка
   заводится со стартом по Положению, и сразу открывается. С 28.10.2026 пункт
   вместе с выгрузкой — в меню «⋯» над таблицей. */

import type { ColumnFiltersState, OnChangeFn, PaginationState, SortingState } from '@tanstack/react-table';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { replaceQuery } from '@/shared/lib/replaceQuery';
import { createAthlete, ratingExportUrl, useCountries, useRatingList, useRegions, type NewAthlete } from '@/entities/rating';
import { useSession } from '@/entities/session';
import { AthleteDialog, ImportListDialog } from '@/features/rating-admin';
import { useInSiteFrame } from '@/shared/lib/siteFrame';
import { ALL_COUNTRIES, ALL_REGIONS, RatingTable, type RatingFacets } from '@/widgets/rating';
import { useCardHref } from './cardHref';
import { RatingShell } from './RatingShell';

/** Подписи отбора → значения запроса. Перевод один и в одном месте. */
const SEX_QUERY: Record<string, string | undefined> = {
  Все: undefined,
  Мужчины: 'm',
  Женщины: 'f',
};
const STATUS_QUERY: Record<string, { status?: string; all?: boolean }> = {
  Активные: {},
  Неактивные: { status: 'inactive' },
  Все: { all: true },
};

const PAGE_SIZE = 100;
/** Карточек на странице сайта — делится на две и три колонки. */
const SITE_PAGE_SIZE = 30;

/** `shell` ✳ (30.11.2026) — оболочка другого кабинета (менеджеры-наблюдатели, `/manager/rating`): тот же лист
 *  на чтение, без правки председателя; по умолчанию — `RatingShell`. */
/** `regions` ✳ (09.12.2026, кабинет старшего тренера региона): лист открывается на первом из них, в отборе «Регион» —
 *  только они. */
export function RatingListView({ shell, regions: own }: { shell?: (children: ReactNode) => ReactNode; regions?: string[] } = {}) {
  const router = useRouter();
  const { isGskChairman, loading: sessionLoading } = useSession();
  const path = usePathname();
  // Вид листа ✳ (23.11.2026): таблица или карточки (`?view=cards`) — переключателем
  // справа над листом ✳ (24.11.2026), как у состава турнира и сборной.
  // На сайте — только карточками ✳ (12.12.2026, просьба владельца продукта).
  const inSite = useInSiteFrame();
  const asked = useSearchParams().get('view') === 'cards';
  const cards = inSite || asked;
  const setView = (c: boolean) => replaceQuery(path, c ? 'view=cards' : '');
  // Лист председателя — в его кабинете (`/gsk`) ✳ (24.11.2026), как у остальных ролей. `/rating` — страница сайта
  // для всех, и для вошедшего тоже ✳ (04.12.2026, решение владельца продукта: «гость платформы не видит, в неё —
  // только через вход»): никуда не уводит и правки председателя не показывает. Гостя из кабинета — на вход.
  const editor = isGskChairman && path !== '/rating';
  const href = useCardHref();
  const redirecting = !sessionLoading && !isGskChairman && path === '/gsk';
  useEffect(() => {
    if (redirecting) router.replace('/login?next=/gsk');
  }, [redirecting, router]);
  const [adding, setAdding] = useState(false);
  /** Завести и сразу открыть карточку — из окна и из панели на телефоне. */
  const create = async (athlete: NewAthlete) => {
    const created = await createAthlete(athlete);
    router.push(href(created.userId));
  };

  // «Загрузить из Excel» ✳ (30.11.2026) — окно председателя; после загрузки лист перечитывается.
  const [importing, setImporting] = useState(false);
  const regions = useRegions();
  const countries = useCountries();

  const [facets, setFacets] = useState<RatingFacets>({ sex: 'Все', age: 'Все возрасты', status: 'Активные', region: own?.[0] ?? ALL_REGIONS, country: ALL_COUNTRIES });
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: inSite ? SITE_PAGE_SIZE : PAGE_SIZE });

  const q = String(columnFilters.find((f) => f.id === 'name')?.value ?? '');
  const sort = sorting[0] ? (sorting[0].desc ? '-' : '') + sorting[0].id : undefined;

  const query = useMemo(
    () => ({
      sex: SEX_QUERY[facets.sex],
      age: facets.age === 'Все возрасты' ? undefined : facets.age,
      region: facets.region === ALL_REGIONS ? undefined : facets.region,
      country: facets.country === ALL_COUNTRIES ? undefined : facets.country,
      q: q.trim() || undefined,
      sort,
      ...STATUS_QUERY[facets.status],
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
    }),
    [facets, q, sort, pagination],
  );

  const { data, loading, error, reload } = useRatingList(query);

  /** Сменили отбор или сортировку — страница снова первая: на седьмой
      странице нового отбора может не быть ни одной строки. */
  const toFirstPage = () => setPagination((p) => (p.pageIndex === 0 ? p : { ...p, pageIndex: 0 }));

  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    setSorting((prev) => (typeof updater === 'function' ? updater(prev) : updater));
    toFirstPage();
  };
  const onColumnFiltersChange: OnChangeFn<ColumnFiltersState> = (updater) => {
    setColumnFilters((prev) => (typeof updater === 'function' ? updater(prev) : updater));
    toFirstPage();
  };

  // Пока уводим — пусто: набранное в поиске до перехода пропало бы.
  if (redirecting) return null;

  return (
    /* Без заголовка и пояснений ✳ (10.09.2026, решение владельца продукта):
       экран начинается прямо с отбора и таблицы. */
    <Shell shell={shell}>
      <RatingTable
        cards={cards}
        onView={editor ? setView : undefined}
        cardHref={href}
        data={data}
        loading={loading}
        error={error}
        facets={facets}
        sorting={sorting}
        columnFilters={columnFilters}
        pagination={pagination}
        exportHref={ratingExportUrl(query)}
        onAddAthlete={editor ? () => setAdding(true) : undefined}
        onCreateAthlete={editor ? create : undefined}
        onImport={editor ? () => setImporting(true) : undefined}
        onImported={editor ? reload : undefined}
        regions={own?.length ? own : (regions.data ?? [])}
        // Отбор по стране — у председателя ГСК ✳ (04.12.2026, просьба владельца продукта «в рейтинге у ГСК»).
        countries={editor ? (countries.data ?? []) : []}
        onFacets={(patch) => {
          setFacets((f) => ({ ...f, ...patch }));
          toFirstPage();
        }}
        onSortingChange={onSortingChange}
        onColumnFiltersChange={onColumnFiltersChange}
        onPaginationChange={setPagination}
      />
      {adding && (
        <AthleteDialog
          onClose={() => setAdding(false)}
          onSubmit={create}
        />
      )}
      {editor && <ImportListDialog isOpen={importing} onOpenChange={setImporting} onDone={reload} />}
    </Shell>
  );
}

const Shell = ({ shell, children }: { shell?: (children: ReactNode) => ReactNode; children: ReactNode }) =>
  shell ? <>{shell(children)}</> : <RatingShell bleed plain>{children}</RatingShell>;
