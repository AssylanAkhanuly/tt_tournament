'use client';

/* Изменение рейтинга участников по турниру — было, изменение, стало ✳ (03.11.2026; вынесено 30.11.2026): одни
   колонки у «Завершить турнир» ручного режима и у итогового протокола (`ProtocolDrawer`). */

import type { RatingChange } from '@/entities/tournament';
import type { DataColumn } from '@/shared/ui/DataTable';

import { MatchPlayer } from './MatchPlayer';

const num2 = (x: number) => x.toFixed(2).replace('.', ',');
const signed2 = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(2).replace('.', ',');

export const RATING_COLUMNS: DataColumn<RatingChange>[] = [
  {
    id: 'player',
    label: 'Спортсмен',
    rowHeader: true,
    sortValue: (c) => c.player.name,
    render: (c) => <MatchPlayer person={c.player} />,
  },
  {
    id: 'before',
    label: 'Было',
    align: 'right',
    sortValue: (c) => c.before,
    render: (c) => <span className="tabular-nums text-neutral-500">{num2(c.before)}</span>,
  },
  {
    id: 'delta',
    label: 'Изменение',
    align: 'right',
    descFirst: true,
    sortValue: (c) => c.delta,
    render: (c) => (
      <span
        className={
          'font-semibold tabular-nums ' +
          (c.delta > 0 ? 'text-green-700' : c.delta < 0 ? 'text-red-600' : 'text-neutral-500')
        }
        data-testid="rating-delta"
      >
        {signed2(c.delta)}
      </span>
    ),
  },
  {
    id: 'after',
    label: 'Стало',
    align: 'right',
    sortValue: (c) => c.after,
    render: (c) => <span className="font-semibold tabular-nums">{num2(c.after)}</span>,
  },
];

