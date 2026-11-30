'use client';

/* Рапорты в федерации ✳ (30.11.2026, NATIONAL.md «Рапорт в федерацию»; флоу Э11.4 «Согласовать — документ
   сам уходит в Федерацию»). Администратор федерации видит рапорты, которые главный тренер согласовал:
   таблица (мероприятие, сроки, группа, автор, состав, когда ушёл, состояние), отбор по состоянию; строка
   открывает тот же лист рапорта, что у штаба, с историей согласования. По рапорту, который ждёт
   федерацию, — «Принять» или «Вернуть автору» с обязательным комментарием. Кнопки — по `canReceive` с
   сервера. HeroUI + Tailwind. */

import { Button, Drawer, Label, TextArea, TextField } from '@heroui/react';
import { useMemo, useState } from 'react';

import {
  AGE_GROUP_LABEL,
  decideAsFederation,
  dmy,
  fetchFederationReports,
  useLoad,
  type ReportStatus,
  type TravelReport,
} from '@/entities/national';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { SideContent, SideDialog } from '@/shared/ui/SidePanel';
import { TableTools } from '@/shared/ui/TableTools';

import { FormDialog } from './PlanBoard';
import { ReportHistory, ReportSheet, ReportStatusChip } from './ReportSheet';

/** Когда рапорт ушёл в федерацию — последнее согласование главного тренера. */
const sentAt = (r: TravelReport) => [...r.history].reverse().find((h) => h.action === 'approved')?.at ?? r.createdAt;

const STATES: [string, ReportStatus | null][] = [
  ['Все', null],
  ['Ждут приёма', 'approved'],
  ['Приняты', 'received'],
  ['На доработке', 'returned'],
  ['У главного тренера', 'submitted'],
];

const WIDE: DataColumn<TravelReport>[] = [
  { id: 'event', label: 'Мероприятие', rowHeader: true, sortValue: (r) => r.event.title, render: (r) => <span className="font-medium">{r.event.title}</span> },
  { id: 'dates', label: 'Сроки', sortValue: (r) => r.event.startsOn, render: (r) => dmy(r.event.startsOn) + ' — ' + dmy(r.event.endsOn) },
  { id: 'group', label: 'Группа', sortValue: (r) => r.ageGroup, render: (r) => AGE_GROUP_LABEL[r.ageGroup] },
  { id: 'author', label: 'Автор', sortValue: (r) => r.author.name, render: (r) => r.author.name },
  { id: 'athletes', label: 'Состав', align: 'right', sortValue: (r) => r.athletes.length, render: (r) => r.athletes.length || '—' },
  { id: 'sent', label: 'Поступил', descFirst: true, sortValue: sentAt, render: (r) => dmy(sentAt(r)) },
  { id: 'status', label: 'Состояние', sortValue: (r) => r.status, render: (r) => <ReportStatusChip status={r.status} /> },
];

const NARROW: DataColumn<TravelReport>[] = [
  {
    id: 'event',
    label: 'Рапорт',
    rowHeader: true,
    sortValue: sentAt,
    descFirst: true,
    render: (r) => (
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate font-medium">{r.event.title}</span>
          <ReportStatusChip status={r.status} />
        </span>
        <span className="truncate text-[12px] text-neutral-500">
          {[dmy(r.event.startsOn), AGE_GROUP_LABEL[r.ageGroup], r.author.name].join(' · ')}
        </span>
      </span>
    ),
  },
];

function ReturnDialog({ report, onDone }: { report: TravelReport; onDone: () => void }) {
  const [comment, setComment] = useState('');
  return (
    <FormDialog
      testId="fed-return"
      title="Вернуть автору"
      submitLabel="Вернуть"
      danger
      ready={!!comment.trim()}
      submit={async () => {
        await decideAsFederation(report.id, 'return', comment);
        setComment('');
        onDone();
      }}
      trigger={
        <Button variant="danger-soft" className="rounded-xl" data-testid="fed-return-open">
          Вернуть автору
        </Button>
      }
    >
      <TextField isRequired value={comment} onChange={setComment}>
        <Label>Комментарий</Label>
        <TextArea rows={3} className="rounded-xl" data-testid="fed-return-comment" />
      </TextField>
    </FormDialog>
  );
}

function FederationDrawer({ report: r, onClose, onChanged }: { report: TravelReport | null; onClose: () => void; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const done = () => {
    onChanged();
    onClose();
  };
  return (
    <Drawer.Backdrop isOpen={r !== null} onOpenChange={(open) => !open && onClose()}>
      <SideContent>
        <SideDialog className="sm:w-[34rem]" data-testid="fed-report-drawer">
          <Drawer.CloseTrigger aria-label="Закрыть" />
          <Drawer.Header>
            <Drawer.Heading className="text-lg font-semibold">Рапорт</Drawer.Heading>
          </Drawer.Header>
          {r && (
            <>
              <Drawer.Body className="flex flex-col gap-6">
                <ReportSheet report={r} />
                <ReportHistory report={r} />
                {error && (
                  <p className="m-0 text-[13px] text-red-600" data-testid="fed-error">
                    {error}
                  </p>
                )}
              </Drawer.Body>
              {r.canReceive && (
                <Drawer.Footer className="flex flex-wrap items-center justify-end gap-2">
                  <ReturnDialog report={r} onDone={done} />
                  <Button
                    variant="primary"
                    className="rounded-xl"
                    isDisabled={busy}
                    onPress={() => {
                      setBusy(true);
                      setError(null);
                      void decideAsFederation(r.id, 'receive')
                        .then(done)
                        .catch((e: Error) => setError(e.message))
                        .finally(() => setBusy(false));
                    }}
                    data-testid="fed-receive"
                  >
                    Принять
                  </Button>
                </Drawer.Footer>
              )}
            </>
          )}
        </SideDialog>
      </SideContent>
    </Drawer.Backdrop>
  );
}

export function FederationReports() {
  const narrow = useNarrow();
  const reports = useLoad(fetchFederationReports, 'federation-reports');
  const [state, setState] = useState(STATES[0][0]);
  const [openId, setOpenId] = useState<string | null>(null);
  const status = STATES.find(([l]) => l === state)?.[1] ?? null;
  const rows = useMemo(() => (reports.data ?? []).filter((r) => !status || r.status === status), [reports.data, status]);
  const open = (reports.data ?? []).find((r) => r.id === openId) ?? null;
  return (
    <>
      <DataTable
        ariaLabel="Рапорты в федерации"
        testId="fed-reports"
        rows={rows}
        columns={narrow ? NARROW : WIDE}
        fixed={narrow}
        getId={(r) => r.id}
        loading={!reports.data && !reports.error}
        error={reports.error}
        empty={status ? 'По отбору рапортов нет' : 'Рапортов нет'}
        search={{ placeholder: 'Мероприятие или автор', text: (r) => r.event.title + ' ' + r.author.name, testId: 'fed-search' }}
        filters={<TableTools place="filters" groups={[{ label: 'Состояние', items: STATES.map(([l]) => l), active: state, onPick: setState }]} />}
        defaultSort={{ column: narrow ? 'event' : 'sent', direction: 'descending' }}
        onRowAction={(r) => setOpenId(r.id)}
        rowProps={(r) => ({ 'data-testid': 'fed-report-row', 'data-event': r.event.title, 'data-status': r.status })}
      />
      <FederationDrawer report={open} onClose={() => setOpenId(null)} onChanged={reports.reload} />
    </>
  );
}
