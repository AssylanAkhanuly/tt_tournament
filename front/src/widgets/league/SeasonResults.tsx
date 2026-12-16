'use client';

/* «Итоги» сезона Лиги ✳ (30.11.2026, LEAGUE.md «Итоги сезона»): одна таблица
   на все лиги — лига, место, команда, клуб, игр, очки и переход (вверх, вниз,
   остаётся) с лигой следующего сезона. До закрытия — предпросмотр по живым
   таблицам, после — записанное. В полосе — «Закрыть сезон» (с подтверждением)
   или «Вернуть сезон»; число несыгранных встреч — фишкой: пока они есть,
   сервер сезон не закроет. Считает всё сервер. HeroUI + Tailwind. */

import { AlertDialog, Button, Chip, Spinner } from '@heroui/react';
import { ArrowDown, ArrowUp, Flag, RotateCcw } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import {
  closeSeason,
  fetchSeasonResults,
  GENDER_LABEL,
  reopenSeason,
  useLoad,
  type LeagueGender,
  type SeasonResultRow,
} from '@/entities/league';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { AlertSheet } from '@/shared/ui/ModalSheet';

type Row = SeasonResultRow & { divisionName: string; gender: LeagueGender; level: number };

function MovementChip({ row }: { row: Row }) {
  if (row.movement === 'stay') return <span className="text-neutral-400" data-testid="result-movement" data-movement="stay">—</span>;
  const up = row.movement === 'up';
  return (
    <Chip size="sm" variant="soft" color={up ? 'success' : 'danger'} data-testid="result-movement" data-movement={row.movement}>
      {up ? <ArrowUp size={12} /> : <ArrowDown size={12} />} {row.nextName}
    </Chip>
  );
}

const COLUMNS: DataColumn<Row>[] = [
  {
    id: 'league',
    label: 'Лига',
    sortValue: (r) => (r.gender === 'm' ? 0 : 1) * 1000 + r.level,
    render: (r) => (
      <span>
        {r.divisionName}
        <span className="block text-[12px] text-neutral-500">{GENDER_LABEL[r.gender]}</span>
      </span>
    ),
  },
  { id: 'place', label: '№', align: 'right', sortValue: (r) => r.place, render: (r) => r.place },
  { id: 'team', label: 'Команда', rowHeader: true, sortValue: (r) => r.team, render: (r) => <span className="font-medium">{r.team}</span> },
  { id: 'club', label: 'Клуб', sortValue: (r) => r.club, render: (r) => r.club },
  { id: 'played', label: 'И', align: 'right', sortable: false, render: (r) => r.played },
  { id: 'points', label: 'Очки', align: 'right', sortable: false, render: (r) => <span className="font-semibold">{r.points}</span> },
  { id: 'movement', label: 'Переход', sortValue: (r) => r.movement, render: (r) => <MovementChip row={r} /> },
];

/** Подтверждение в полосе таблицы: кнопка, вопрос, главное действие. */
function Confirm({
  label,
  question,
  icon,
  danger,
  testId,
  onConfirm,
}: {
  label: string;
  question: string;
  icon: ReactNode;
  danger?: boolean;
  testId: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <Button variant={danger ? 'outline' : 'primary'} size="sm" className="rounded-xl" data-testid={testId}>
        {icon} {label}
      </Button>
      <AlertSheet testId={testId + '-confirm'}>
        <AlertDialog.Header>
          <AlertDialog.Heading>{question}</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Footer>
          <Button slot="close" variant="tertiary" className="rounded-xl">
            Отмена
          </Button>
          <Button slot="close" variant={danger ? 'danger' : 'primary'} className="rounded-xl" onPress={onConfirm} data-testid={testId + '-ok'}>
            {label}
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </AlertDialog>
  );
}

export function SeasonResults({ seasonId, canEdit, onChanged }: { seasonId: string; canEdit: boolean; onChanged: () => void }) {
  const results = useLoad(() => fetchSeasonResults(seasonId), seasonId);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const r = results.data;

  async function act(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      results.reload();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (results.error) return <p className="p-6 text-[13px] text-red-600">{results.error}</p>;
  if (!r) return <Spinner className="m-auto self-center" />;

  const rows: Row[] = r.divisions.flatMap((d) => d.rows.map((x) => ({ ...x, divisionName: d.name, gender: d.gender, level: d.level })));
  const ups = rows.filter((x) => x.movement === 'up').length;
  const downs = rows.filter((x) => x.movement === 'down').length;

  const toolbar = (
    <div className="flex flex-wrap items-center justify-end gap-2" data-testid="season-results-bar">
      {error && (
        <span className="text-[13px] text-red-600" data-testid="season-results-error">
          {error}
        </span>
      )}
      {!r.closed && r.pending > 0 && (
        <Chip size="sm" variant="soft" color="warning" data-testid="season-results-pending">
          Не сыграно встреч: {r.pending}
        </Chip>
      )}
      <Chip size="sm" variant="soft" color={r.recorded ? 'success' : 'default'} data-testid="season-results-state" data-recorded={String(r.recorded)}>
        {r.recorded ? 'Итоги записаны' : r.closed ? 'Сезон завершён' : 'Предпросмотр'}
      </Chip>
      {canEdit && !busy && !r.closed && (
        <Confirm
          label="Закрыть сезон"
          question={`Закрыть сезон? Вверх: ${ups}, вниз: ${downs}`}
          icon={<Flag size={16} />}
          testId="season-close"
          onConfirm={() => void act(() => closeSeason(seasonId))}
        />
      )}
      {canEdit && !busy && r.closed && (
        <Confirm
          label="Вернуть сезон"
          question="Вернуть сезон? Итоги будут стёрты"
          icon={<RotateCcw size={16} />}
          danger
          testId="season-reopen"
          onConfirm={() => void act(() => reopenSeason(seasonId))}
        />
      )}
    </div>
  );

  return (
    <DataTable
      ariaLabel="Итоги сезона"
      testId="season-results"
      rows={rows}
      columns={COLUMNS}
      getId={(x) => x.teamId}
      empty="Итогов нет"
      search={{ placeholder: 'Команда, клуб, лига', testId: 'season-results-search', text: (x) => [x.team, x.club, x.divisionName].join(' ') }}
      defaultSort={{ column: 'league', direction: 'ascending' }}
      pageSize={200}
      actions={toolbar}
      rowProps={(x) => ({ 'data-testid': 'season-result-row', 'data-team': x.team, 'data-movement': x.movement })}
    />
  );
}
