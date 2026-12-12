'use client';

/* Части рейтинга судьи для экранов ✳ (07.12.2026; REFEREES.md «Рейтинг судей»): журнал начислений таблицей и
   точки линии «Динамика рейтинга». Общие для профиля судьи (`widgets/national/RefereeProfile`) и карточки рейтинга
   в кабинете судьи (`widgets/referees/RefereeRatingPanel`) — чтобы журнал выглядел одинаково везде. Считает сервер;
   здесь только показ. */

import type { Point } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';

import { day, pointsText, type RatingLine } from './api';

export const COMPONENT_LABEL: Record<RatingLine['component'], string> = {
  S1: 'S1 · судейство',
  S2: 'S2 · категория',
  S3: 'S3 · квалификация',
  S4: 'S4 · иное',
};

type Row = RatingLine & { key: string };

const COLUMNS: DataColumn<Row>[] = [
  { id: 'date', label: 'Дата', className: 'w-28', sortValue: (l) => l.date, descFirst: true, render: (l) => <span className="tabular-nums text-neutral-500">{day(l.date)}</span> },
  { id: 'component', label: 'Слагаемое', className: 'w-40', sortValue: (l) => l.component, render: (l) => <span className="text-neutral-600">{COMPONENT_LABEL[l.component]}</span> },
  { id: 'title', label: 'За что', rowHeader: true, sortValue: (l) => l.title, render: (l) => <span className="font-medium">{l.title}</span> },
  { id: 'basis', label: 'Как посчитано', render: (l) => <span className="text-neutral-600" data-testid="rating-line-basis">{l.basis}</span> },
  {
    id: 'points',
    label: 'Баллы',
    align: 'right',
    className: 'w-24',
    descFirst: true,
    sortValue: (l) => l.points,
    render: (l) => (
      <span className={'font-semibold tabular-nums ' + (l.points < 0 ? 'text-red-600' : '')} data-testid="rating-line-points">
        {pointsText(l.points)}
      </span>
    ),
  },
];

/** Журнал начислений: за что, как посчитано, сколько; новые сверху, категория — последней (как прислал сервер). */
export function RatingLinesTable({ lines }: { lines: RatingLine[] }) {
  return (
    <DataTable
      ariaLabel="Журнал начислений"
      testId="referee-rating-lines"
      rows={lines.map((l, i) => ({ ...l, key: String(i) }))}
      columns={COLUMNS}
      getId={(l) => l.key}
      empty="Начислений нет"
      pageSize={50}
      rowProps={(l) => ({ 'data-testid': 'rating-line', 'data-component': l.component })}
    />
  );
}

/** Точки линии R за год: категория (S2) с начала года, дальше нарастающим итогом по датам начислений. */
export function ratingPoints(lines: RatingLine[], year: number): Point[] {
  const s2 = lines.filter((l) => l.component === 'S2').reduce((s, l) => s + l.points, 0);
  const dated = lines.filter((l) => l.component !== 'S2').slice().sort((p, q) => (p.date ?? '').localeCompare(q.date ?? ''));
  if (!s2 && !dated.length) return [];
  const round = (x: number) => Math.round(x * 100) / 100;
  let total = s2;
  const points: Point[] = [{ t: `01.01.${year}`, v: round(total), note: 'Начало года', lines: ['категория ' + pointsText(round(s2))] }];
  for (const l of dated) {
    total += l.points;
    points.push({
      t: day(l.date).slice(0, 5),
      v: round(total),
      note: l.title,
      tone: l.points > 0 ? 'up' : l.points < 0 ? 'down' : undefined,
      lines: [day(l.date), COMPONENT_LABEL[l.component] + ' · ' + (l.points > 0 ? '+' : '') + pointsText(l.points), l.basis, 'R ' + pointsText(round(total))],
    });
  }
  return points;
}
