'use client';

/* «Столы» целиком — каркас экрана, один у турнира и тура Лиги ✳ (30.12.2026, просьба владельца продукта: «столы Лиги — как у
   обычного турнира»): слева столы карточками или таблицей (`?view=table`) под одним заголовком с поиском, справа две панели
   поровну. Что на столе и что в панелях — решает вызывающий. */

import { Chip, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { LayoutGrid, List } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';

import { shortName } from '@/shared/lib/name';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

import { NUM, Panel, Tabletop } from './TableParts';

/** Карточек столов на странице ✳ (23.11.2026). */
const PAGE = 20;

export function TablesFrame<R extends { table: number }>({
  rows,
  columns,
  search,
  card,
  onRowAction,
  upcoming,
  results,
  children,
}: {
  rows: R[];
  columns: DataColumn<R>[];
  search: { placeholder: string; text: (r: R) => string };
  card: (r: R) => ReactNode;
  onRowAction?: (r: R) => void;
  upcoming: { title: string; items: ReactNode[] };
  results: { title: string; items: ReactNode[] };
  /** Окна и подвал экрана. */
  children?: ReactNode;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const asTable = params.get('view') === 'table';
  // Вид — в адресе (`?view=table`): переживает перезагрузку и ссылку.
  function setView(v: string) {
    const next = new URLSearchParams(params.toString());
    if (v === 'table') next.set('view', 'table');
    else next.delete('view');
    const qs = next.toString();
    router.replace(qs ? '?' + qs : '?', { scroll: false });
  }
  return (
    <div className="h-full min-h-0 w-full overflow-y-auto md:grid md:grid-cols-[4fr_1fr] md:overflow-hidden md:bg-transparent" data-testid="tables-board" data-page-top>
      {/* Один заголовок на оба вида ✳ (23.11.2026, решение владельца продукта):
          поиск и справа переключатель «Карточки · Таблица»; страницы — те же. */}
      <div className="flex min-h-0 flex-col pt-[var(--page-top,0px)] max-md:min-h-[60vh] [&_[data-testid=tables-table]]:bg-transparent">
        <DataTable
          ariaLabel="Столы"
          testId="tables-table"
          rows={rows}
          columns={columns}
          getId={(r) => String(r.table)}
          search={search}
          defaultSort={{ column: 'table', direction: 'ascending' }}
          pageSize={asTable ? 25 : PAGE}
          onRowAction={onRowAction}
          rowProps={(r) => ({ 'data-testid': 'tables-row', 'data-table': String(r.table) })}
          actions={
            <ToggleButtonGroup
              size="sm"
              aria-label="Вид"
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={[asTable ? 'table' : 'cards']}
              onSelectionChange={(keys) => {
                const v = [...keys][0];
                if (v) setView(String(v));
              }}
            >
              <ToggleButton id="cards" aria-label="Карточки" data-testid="tables-view-cards">
                <LayoutGrid size={16} />
              </ToggleButton>
              <ToggleButton id="table" aria-label="Таблица" data-testid="tables-view-table">
                <List size={16} />
              </ToggleButton>
            </ToggleButtonGroup>
          }
          cards={
            asTable
              ? undefined
              : (page) => (
                  <div className="grid min-h-full grid-cols-2 content-start gap-x-4 gap-y-5 p-5 max-md:p-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{page.map(card)}</div>
                )
          }
        />
      </div>
      <aside className="flex min-h-0 flex-col gap-3 p-3 md:pt-[calc(var(--page-top,0px)+12px)] md:grid md:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title={upcoming.title} testId="tables-upcoming">
          <Items items={upcoming.items} />
        </Panel>
        <Panel title={results.title} testId="tables-results">
          <Items items={results.items} />
        </Panel>
      </aside>
      {children}
    </div>
  );
}

const Items = ({ items }: { items: ReactNode[] }) =>
  items.length ? <ul className="m-0 list-none p-0">{items}</ul> : <p className="px-4 py-6 text-center text-[13px] text-neutral-500">Нет</p>;

/** Строка панели: две стороны одна под другой, справа — время или счёт. `onOpen` — вся строка кнопкой. */
export function PanelRow({ a, b, right, onOpen, ...rest }: { a: string; b: string; right: ReactNode; onOpen?: () => void; 'data-testid'?: string; 'data-match'?: number }) {
  const body = (
    <>
      <span className="block min-w-0 flex-1">
        <span className="block truncate font-medium">{a}</span>
        <span className="block truncate font-medium">{b}</span>
      </span>
      {right}
    </>
  );
  const row = 'flex w-full items-center gap-3 px-4 py-2.5 text-left text-[13px]';
  return (
    <li className="border-b border-neutral-100">
      {onOpen ? (
        <button type="button" onClick={onOpen} className={row + ' cursor-pointer outline-none hover:bg-neutral-50 focus-visible:bg-neutral-100'} {...rest}>
          {body}
        </button>
      ) : (
        <div className={row} {...rest}>
          {body}
        </div>
      )}
    </li>
  );
}

export const RowTime = ({ time, table }: { time: string; table: number | null }) => (
  <span className="shrink-0 text-right text-[12px] text-neutral-500">
    <span className="block font-semibold text-neutral-800 tabular-nums">{time}</span>
    стол {table ?? '—'}
  </span>
);

export type TableState = 'live' | 'next' | 'free';

/** Карточка стола: заголовок с состоянием, столешница, под ней — судья и действия. */
export function TableCardFrame({
  table,
  state,
  time,
  tag,
  round,
  onOpen,
  empty,
  sides,
  overlay,
  footer,
}: {
  table: number;
  state: TableState;
  time: string;
  tag?: ReactNode;
  round?: number | null;
  onOpen?: () => void;
  empty: string;
  sides: [ReactNode, ReactNode] | null;
  overlay?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <article className="@container flex min-w-0 flex-col gap-1.5" data-testid="table-card" data-table={table} data-state={state}>
      <header className="flex min-w-0 items-center gap-2 overflow-hidden px-1 whitespace-nowrap">
        <span className="shrink-0 text-[13px] font-semibold">Стол {table}</span>
        {tag}
        {round ? <span className="min-w-0 truncate text-[12px] text-neutral-500">круг {round}</span> : null}
        <span className="ml-auto shrink-0">
          <Chip size="sm" color={state === 'live' ? 'success' : 'default'} variant="soft">
            {state === 'live' ? 'идёт' : state === 'next' ? 'в ' + time : 'свободен'}
          </Chip>
        </span>
      </header>
      <Tabletop label="Внести счёт" onOpen={onOpen}>
        {sides ? (
          <span className="absolute inset-0 flex items-center">
            {sides[0]}
            <span className="w-3 shrink-0" />
            {sides[1]}
          </span>
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-[13px] text-white/70">{empty}</span>
        )}
        {overlay}
      </Tabletop>
      {/* Судья — сбоку стола у сетки. */}
      <div className="flex min-h-7 items-center justify-center gap-1.5 text-[12px]" data-testid="table-referee">
        {footer}
      </div>
    </article>
  );
}

/** Половина стола: кто играет и счёт у сетки. Без подложки ✳ (23.11.2026, решение владельца продукта): фамилия с тенью текста. */
export function TableSide({ face, name, lines, title, wrap, score, lead, align }: { face?: ReactNode; name: string; /** Пара: фамилия на строку — вдвоём в одну не влезают. */ lines?: string[]; title: string; wrap?: boolean; score: number | null; lead: boolean; align: 'left' | 'right' }) {
  return (
    <span className={'flex min-w-0 flex-1 items-center gap-3 px-4 @max-md:gap-1 @max-md:px-2 ' + (score === null ? '@max-md:justify-center ' : '') + (align === 'right' ? 'flex-row-reverse' : '')}>
      <span
        className={
          'flex min-w-0 items-center gap-2 @max-md:flex-col @max-md:gap-1 ' +
          (align === 'right' ? '@md:flex-row-reverse' : '')
        }
      >
        {face}
        <span
          className={'min-w-0 text-[12px] font-semibold text-white [text-shadow:0_1px_3px_var(--color-brand-950),0_0_8px_var(--color-brand-950)] @max-md:text-[10.5px] @md:max-w-none ' + (wrap ? 'line-clamp-2 max-w-full text-center leading-tight' : lines ? 'max-w-full' : 'max-w-[76px] truncate')}
          title={title}
        >
          {lines?.map((x, i) => <span key={i} className="block truncate text-center leading-tight">{x}</span>) ?? name}
        </span>
      </span>
      <span className={'flex-1' + (score === null ? ' @max-md:hidden' : '')} />
      {score !== null && <span className={NUM + ' text-[28px] ' + (lead ? 'text-white' : 'text-white/60')}>{score}</span>}
    </span>
  );
}

export const TableJudgeName = ({ judge }: { judge: { id: string; name: string; avatar?: string | null } }) => (
  <>
    <PersonAvatar name={judge.name} src={judge.avatar} id={judge.id} />
    <span className="truncate text-neutral-700">{shortName(judge.name)}</span>
    <span className="text-neutral-400">судья</span>
  </>
);
