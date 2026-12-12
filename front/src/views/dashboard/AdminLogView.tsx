'use client';

/* «Журнал действий» кабинета администратора федерации ✳ (30.11.2026, flows/01 Э1.7, ТЗ §12;
   ACCESS.md «Журнал»). Таблица в четыре столбца, новые сверху: «Кто» — имя и роль, под которой
   действовал; «Что сделал» — действие и над чем; «Детали» — было (зачёркнуто, притушено) и стало
   (выделено), стрелки нет; «Когда» — справа, цифры ровной ширины. Отбор — «Тип» и «Период», они
   складываются; «Действия по человеку» из карточки пользователя приходят с `?person=` — отбор по нему
   снимается крестиком на чипе. Строка с объектом ведёт на него: турнир, человек. Только чтение. */

import { Chip, CloseButton } from '@heroui/react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';

import { replaceQuery } from '@/shared/lib/replaceQuery';
import { fetchAudit, fetchUser, type AuditEntry } from '@/entities/access';
import { tournamentHref } from '@/entities/tournament';
import { useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { TableTools } from '@/shared/ui/TableTools';

import { AdminShell } from './AdminShell';

const PAGE_SIZE = 50;

const TYPES: [string, string | undefined][] = [
  ['Все действия', undefined],
  ['Роли', 'roles'],
  ['Учётные записи', 'accounts'],
  ['Турниры', 'tournaments'],
  ['Рейтинг', 'rating'],
  ['Сайт', 'site'],
  ['Судьи', 'referees'],
  ['Документы', 'documents'],
  ['Взносы', 'fees'],
];
const PERIODS: [string, string | undefined][] = [
  ['За всё время', undefined],
  ['7 дней', '7'],
  ['30 дней', '30'],
  ['Сезон', 'season'],
];

const when = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function Who({ e }: { e: AuditEntry }) {
  return (
    <span className="block min-w-0 leading-tight">
      <span className="block truncate font-medium">{e.actor.name || '—'}</span>
      {e.actor.roleLabel && <span className="block truncate text-[12px] text-neutral-500">{e.actor.roleLabel}</span>}
    </span>
  );
}

function What({ e }: { e: AuditEntry }) {
  return (
    <span className="block min-w-0 leading-tight">
      <span className="block">{e.actionLabel}</span>
      {e.object?.label && <span className="block truncate text-[12px] text-neutral-500">{e.object.label}</span>}
    </span>
  );
}

function Details({ e }: { e: AuditEntry }) {
  if (!e.details.length) return <span className="text-neutral-400">—</span>;
  return (
    <span className="flex min-w-0 flex-col gap-0.5" data-testid="log-details">
      {e.details.map((d, i) => (
        <span key={i} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-[13px]">
          <span className="text-neutral-500">{d.label}:</span>
          {d.before !== null && (
            <span className="text-neutral-400 line-through" data-testid="log-before">
              {d.before}
            </span>
          )}
          {d.after !== null && (
            <span className="font-semibold text-neutral-900" data-testid="log-after">
              {d.after}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

const WIDE: DataColumn<AuditEntry>[] = [
  { id: 'who', label: 'Кто', rowHeader: true, className: 'w-[22%]', render: (e) => <Who e={e} /> },
  { id: 'what', label: 'Что сделал', className: 'w-[28%]', render: (e) => <What e={e} /> },
  { id: 'details', label: 'Детали', render: (e) => <Details e={e} /> },
  {
    id: 'when',
    label: 'Когда',
    align: 'right',
    className: 'w-40',
    render: (e) => <span className="font-mono text-[12.5px] tabular-nums text-neutral-600">{when(e.at)}</span>,
  },
];

const NARROW: DataColumn<AuditEntry>[] = [
  {
    id: 'what',
    label: 'Действие',
    rowHeader: true,
    render: (e) => (
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-medium">{e.actor.name || '—'}</span>
          <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-neutral-500">{when(e.at)}</span>
        </span>
        <What e={e} />
        <Details e={e} />
      </span>
    ),
  },
];

/** Куда ведёт строка: турнир — в его страницу, человек — в его карточку. */
function target(e: AuditEntry): string | null {
  if (!e.object) return null;
  if (e.object.type === 'tournament' && e.action !== 'tournament_deleted') return tournamentHref('dashboard', e.object.id);
  if (e.object.type === 'user') return '/dashboard/users?user=' + e.object.id;
  if (e.object.type === 'athlete') return '/rating/' + e.object.id;
  if (e.object.type === 'news' && e.action !== 'news_deleted') return '/dashboard/news/' + e.object.id;
  return null;
}

export function AdminLogView() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const narrow = useNarrow();
  const person = params.get('person');
  const [type, setType] = useState(TYPES[0][0]);
  const [period, setPeriod] = useState(PERIODS[0][0]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);

  const query = useMemo(
    () => ({
      category: TYPES.find(([l]) => l === type)?.[1],
      period: PERIODS.find(([l]) => l === period)?.[1],
      person: person ?? undefined,
      q: q.trim() || undefined,
      page: page + 1,
      pageSize: PAGE_SIZE,
    }),
    [type, period, person, q, page],
  );
  const log = useLoad(() => fetchAudit(query), JSON.stringify(query));
  const who = useLoad(() => (person ? fetchUser(person) : Promise.resolve(null)), person ?? 'none');
  const filtered = !!(query.category || query.period || query.person || query.q);

  return (
    <AdminShell active="Журнал" bleed>
      <DataTable
        ariaLabel="Журнал действий"
        testId="log"
        rows={log.data?.results ?? []}
        columns={narrow ? NARROW : WIDE}
        fixed={narrow}
        getId={(e) => String(e.id)}
        loading={!log.data && !log.error}
        error={log.error ? 'Журнал не загрузился: ' + log.error : null}
        // Пусто по отбору и пусто вообще — разные вещи: записи не удаляются (Э1.7).
        empty={filtered ? 'По отбору записей нет' : 'Записей нет'}
        search={{ placeholder: 'Кто или над чем', testId: 'log-search' }}
        filters={
          <>
            <TableTools
              place="filters"
              groups={[
                {
                  label: 'Тип',
                  items: TYPES.map(([l]) => l),
                  active: type,
                  onPick: (v) => {
                    setType(v);
                    setPage(0);
                  },
                },
                {
                  label: 'Период',
                  items: PERIODS.map(([l]) => l),
                  active: period,
                  onPick: (v) => {
                    setPeriod(v);
                    setPage(0);
                  },
                },
              ]}
            />
            {person && (
              <Chip variant="soft" className="pr-1" data-testid="log-person">
                <span className="truncate">{who.data?.name ?? '…'}</span>
                <CloseButton aria-label="Снять отбор по человеку" className="size-5" onPress={() => replaceQuery(path)} />
              </Chip>
            )}
          </>
        }
        onRowAction={(e) => {
          const href = target(e);
          if (href) router.push(href);
        }}
        rowProps={(e) => ({ 'data-testid': 'log-row', 'data-action': e.action, 'data-category': e.category })}
        server={{
          query: q,
          onQuery: (v) => {
            setQ(v);
            setPage(0);
          },
          sort: null,
          onSort: () => {},
          page,
          pages: Math.ceil((log.data?.count ?? 0) / PAGE_SIZE),
          onPage: setPage,
        }}
      />
    </AdminShell>
  );
}
