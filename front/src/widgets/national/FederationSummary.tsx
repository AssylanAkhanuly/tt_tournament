'use client';

/* Сводный рапорт ✳ (30.11.2026, NATIONAL.md «Рапорт в федерацию»). Совещание 04.11.2026: главный тренер
   «по полученным рапортам составляет рапорт на имя федерации». Руками его не пишет никто (раздел рапортов
   у штаба снят 22.11.2026): сервер собирает его по мероприятию календаря подготовки из рапортов, которые
   сейчас в федерации. Таблица мероприятий (отбор «Период»: предстоящие, прошедшие, все), строка открывает
   лист — поимённый состав по возрастным группам с тренером, подавшим рапорт, и рапорты-основания. */

import { Drawer } from '@heroui/react';
import { useState } from 'react';

import {
  AGE_GROUP_LABEL,
  dmy,
  EVENT_KIND_LABEL,
  fetchFederationSummary,
  REPORT_STATUS_LABEL,
  useLoad,
  type AgeGroup,
  type SummaryEvent,
  type SummaryPeriod,
} from '@/entities/national';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { SideContent, SideDialog } from '@/shared/ui/SidePanel';
import { TableTools } from '@/shared/ui/TableTools';

const PERIODS: [string, SummaryPeriod][] = [
  ['Предстоящие', 'upcoming'],
  ['Прошедшие', 'past'],
  ['Все', 'all'],
];
const GROUP_ORDER: AgeGroup[] = ['adult', 'junior', 'cadet'];

const WIDE: DataColumn<SummaryEvent>[] = [
  {
    id: 'event',
    label: 'Мероприятие',
    rowHeader: true,
    sortValue: (g) => g.event.title,
    render: (g) => (
      <span className="block min-w-0 leading-tight">
        <span className="block truncate font-medium">{g.event.title}</span>
        <span className="block text-[12px] text-neutral-500">{EVENT_KIND_LABEL[g.event.kind]}</span>
      </span>
    ),
  },
  { id: 'dates', label: 'Сроки', sortValue: (g) => g.event.startsOn, render: (g) => dmy(g.event.startsOn) + ' — ' + dmy(g.event.endsOn) },
  { id: 'city', label: 'Где', sortValue: (g) => g.event.city, render: (g) => g.event.city || '—' },
  { id: 'reports', label: 'Рапортов', align: 'right', sortValue: (g) => g.reports.length, render: (g) => g.reports.length },
  {
    id: 'athletes',
    label: 'Спортсменов',
    align: 'right',
    sortValue: (g) => g.athletes.length,
    render: (g) => <span data-testid="summary-count">{g.athletes.length}</span>,
  },
];

const NARROW: DataColumn<SummaryEvent>[] = [
  {
    id: 'event',
    label: 'Мероприятие',
    rowHeader: true,
    sortValue: (g) => g.event.startsOn,
    render: (g) => (
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-medium">{g.event.title}</span>
          <span className="shrink-0 tabular-nums" data-testid="summary-count">
            {g.athletes.length}
          </span>
        </span>
        <span className="truncate text-[12px] text-neutral-500">
          {[dmy(g.event.startsOn) + ' — ' + dmy(g.event.endsOn), g.event.city].filter(Boolean).join(' · ')}
        </span>
      </span>
    ),
  },
];

function SummarySheet({ group: g }: { group: SummaryEvent }) {
  const groups = GROUP_ORDER.filter((age) => g.athletes.some((a) => a.ageGroup === age));
  return (
    <article className="flex flex-col gap-3 border border-neutral-200 bg-shell-page px-6 py-5 text-neutral-900" data-testid="summary-sheet">
      <header className="text-right text-[13px] leading-snug">Федерации настольного тенниса Республики Казахстан</header>
      <h3 className="m-0 text-center text-[15px] font-semibold">Сводный рапорт</h3>
      <p className="m-0 text-[14px]">
        О командировании на «{g.event.title}» ({EVENT_KIND_LABEL[g.event.kind].toLowerCase()}, {g.event.city || '—'}, {dmy(g.event.startsOn)} —{' '}
        {dmy(g.event.endsOn)}).
      </p>
      {groups.map((age) => (
        <div key={age} data-testid="summary-group" data-group={age}>
          <div className="text-[13px] font-semibold">{AGE_GROUP_LABEL[age]}</div>
          <ol className="m-0 mt-1 pl-5 text-[14px]">
            {g.athletes
              .filter((a) => a.ageGroup === age)
              .map((a) => (
                <li key={a.id} data-testid="summary-athlete" data-name={a.name}>
                  {a.name}
                  <span className="text-neutral-500"> · {[a.birthYear, a.region, a.coach].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
          </ol>
        </div>
      ))}
      {!g.athletes.length && (
        <p className="m-0 text-[13px] text-red-700" data-testid="summary-empty">
          Состав не указан
        </p>
      )}
      <div>
        <div className="text-[13px] font-semibold">Основание</div>
        <ul className="m-0 mt-1 list-none p-0 text-[13px]">
          {g.reports.map((r) => (
            <li key={r.id} data-testid="summary-report" data-status={r.status}>
              Рапорт: {r.author} · {AGE_GROUP_LABEL[r.ageGroup].toLowerCase()} · <span className="text-neutral-500">{REPORT_STATUS_LABEL[r.status]}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export function FederationSummary() {
  const narrow = useNarrow();
  const [label, setLabel] = useState(PERIODS[0][0]);
  const period = PERIODS.find(([l]) => l === label)?.[1] ?? 'upcoming';
  const summary = useLoad(() => fetchFederationSummary(period), 'federation-summary-' + period);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = (summary.data ?? []).find((g) => g.event.id === openId) ?? null;
  return (
    <>
      <DataTable
        ariaLabel="Сводный рапорт"
        testId="fed-summary"
        rows={summary.data ?? []}
        columns={narrow ? NARROW : WIDE}
        fixed={narrow}
        getId={(g) => g.event.id}
        loading={!summary.data && !summary.error}
        error={summary.error}
        empty="Мероприятий с рапортами нет"
        search={{ placeholder: 'Мероприятие или город', text: (g) => g.event.title + ' ' + g.event.city, testId: 'summary-search' }}
        filters={<TableTools place="filters" groups={[{ label: 'Период', items: PERIODS.map(([l]) => l), active: label, onPick: setLabel }]} />}
        defaultSort={{ column: narrow ? 'event' : 'dates', direction: period === 'past' ? 'descending' : 'ascending' }}
        onRowAction={(g) => setOpenId(g.event.id)}
        rowProps={(g) => ({ 'data-testid': 'summary-row', 'data-event': g.event.title })}
      />
      <Drawer.Backdrop isOpen={open !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <SideContent>
          <SideDialog className="sm:w-[34rem]" data-testid="summary-drawer">
            <Drawer.CloseTrigger aria-label="Закрыть" />
            <Drawer.Header>
              <Drawer.Heading className="text-lg font-semibold">Сводный рапорт</Drawer.Heading>
            </Drawer.Header>
            {open && (
              <Drawer.Body>
                <SummarySheet group={open} />
              </Drawer.Body>
            )}
          </SideDialog>
        </SideContent>
      </Drawer.Backdrop>
    </>
  );
}
