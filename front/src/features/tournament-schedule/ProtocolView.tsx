'use client';

/* Вкладка «Результаты» турнира ✳ (01.12.2026, решения владельца продукта: «сыгранный турнир уходит в ГСК — по
   флоу», flows/05 Э5.10; пьедестал — как «Race Result» Formula E, pin 1124422231968969490; стиль — как у
   остальных экранов: белое поле, шрифт и размеры интерфейса, таблица `DataTable`, игрок — `MatchPlayer`).

   Сверху — пьедестал: три плитки 2 · 1 · 3 с фото (фигура из профиля сборной, иначе фото профиля, иначе контур),
   первая выше и светлая, место — плашкой в углу, под плиткой — имя и регион. Ниже — таблица итоговых мест:
   место (призовые — плашкой), спортсмен, регион, победы–поражения; после завершения — рейтинг «было · изменение ·
   стало» (как в таблице рейтинга). Матчи внесены списком (не сетка) ✳ (29.12.2026) — мест нет: ни пьедестала, ни
   колонки «Место», порядок — по победам. Внизу мелко — правки счёта, если были. */

import { Spinner } from '@heroui/react';

import { useProtocol, type Placing } from '@/entities/tournament';
import { placeholderFigure } from '@/shared/lib/figure';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';

import { MatchPlayer } from './MatchPlayer';
import { PrintLink } from './PrintLink';

const FIRST = 'bg-[#efe3c4]';
const num2 = (x: number) => x.toFixed(2).replace('.', ',');
const signed2 = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(2).replace('.', ',');

function Place({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span
      className={
        'grid size-7 shrink-0 place-items-center rounded-lg text-[13px] font-semibold tabular-nums ' +
        (n === 1 ? FIRST + ' text-neutral-900' : n <= 3 ? 'bg-neutral-100 text-neutral-900' : 'text-neutral-500') +
        ' ' + className
      }
    >
      {n}
    </span>
  );
}

function Tile({ p, first = false }: { p: Placing | undefined; first?: boolean }) {
  // Нет ни фигуры, ни фото — контур, как у карточек игроков.
  const src = p ? (p.player.figure ?? p.player.avatar ?? placeholderFigure(p.player.id, p.player.sex)) : null;
  return (
    <div className="flex min-w-0 flex-col gap-2" data-testid="results-podium" data-place={p?.place ?? undefined}>
      <div className={'relative flex items-end overflow-hidden rounded-2xl ' + (first ? 'h-52 ' + FIRST : 'h-40 bg-neutral-100')}>
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt=""
            className={'absolute inset-x-0 bottom-0 mx-auto h-[108%] ' + (p?.player.figure || !p?.player.avatar ? 'object-contain object-bottom' : 'w-full object-cover object-top')}
          />
        )}
        {p?.place != null && <Place n={p.place} className="absolute top-2.5 left-2.5 bg-white/90 shadow-xs" />}
      </div>
      {p && (
        <span className="min-w-0 text-center leading-tight">
          <span className="block truncate text-[14px] font-semibold text-neutral-900">{p.player.name.split(/\s+/).slice(0, 2).join(' ')}</span>
          {p.player.region && <span className="block truncate text-[12px] text-neutral-500">{p.player.region}</span>}
        </span>
      )}
    </div>
  );
}

type Row = Placing & { change?: { before: number; delta: number; after: number } };

const BASE: DataColumn<Row>[] = [
  { id: 'place', label: 'Место', className: 'w-20', sortValue: (r) => r.place, render: (r) => (r.place === null ? null : <Place n={r.place} />) },
  { id: 'player', label: 'Спортсмен', rowHeader: true, sortValue: (r) => r.player.name, render: (r) => <MatchPlayer person={r.player} /> },
  { id: 'region', label: 'Регион', sortValue: (r) => r.player.region || null, render: (r) => <span className="text-neutral-600">{r.player.region || '—'}</span> },
  {
    id: 'wl',
    label: 'Победы – поражения',
    align: 'right',
    sortValue: (r) => r.wins * 1000 - r.losses,
    descFirst: true,
    render: (r) => (
      <span className="tabular-nums text-neutral-700">
        {r.wins} – {r.losses}
      </span>
    ),
  },
];

const RATING: DataColumn<Row>[] = [
  { id: 'before', label: 'Было', align: 'right', sortValue: (r) => r.change?.before ?? null, render: (r) => <span className="tabular-nums text-neutral-500">{r.change ? num2(r.change.before) : '—'}</span> },
  {
    id: 'delta',
    label: 'Изменение',
    align: 'right',
    descFirst: true,
    sortValue: (r) => r.change?.delta ?? null,
    render: (r) =>
      r.change ? (
        <span className={'font-semibold tabular-nums ' + (r.change.delta > 0 ? 'text-green-700' : r.change.delta < 0 ? 'text-red-600' : 'text-neutral-500')} data-testid="results-value">
          {signed2(r.change.delta)}
        </span>
      ) : (
        '—'
      ),
  },
  { id: 'after', label: 'Стало', align: 'right', sortValue: (r) => r.change?.after ?? null, render: (r) => <span className="font-semibold tabular-nums">{r.change ? num2(r.change.after) : '—'}</span> },
];

export function ProtocolView({ tournamentId }: { tournamentId: string }) {
  const loaded = useProtocol(tournamentId);
  const p = loaded.data;
  if (loaded.error) return <p className="p-6 text-[13px] text-red-600">{loaded.error}</p>;
  if (!p) return <Spinner className="m-auto self-center" />;
  const final = p.state === 'final';
  const changes = new Map(p.ratingChanges.map((c) => [c.player.id, c]));
  const rows: Row[] = p.placings.map((x) => ({ ...x, change: changes.get(x.player.id) }));
  const placed = p.placings.some((x) => x.place !== null);
  const base = placed ? BASE : BASE.filter((c) => c.id !== 'place');
  const at = (place: number) => p.placings.find((x) => x.place === place);

  return (
    // Прокручивается страница целиком, с пьедесталом ✳ (07.12.2026); дети не ужимаются (правило 7 в front/CLAUDE.md).
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto [&>*]:shrink-0" data-testid="protocol-view" data-state={p.state}>
      {/* Печатная форма ✳ (30.12.2026) — по всем разрядам турнира, в новой вкладке. */}
      <PrintLink tournamentId={tournamentId} className="mt-4 mr-6 -mb-10 self-end max-md:mr-4 max-md:mb-0" />
      {p.placings.length > 0 ? (
        <>
          {placed && (
            <div className="mx-auto grid w-full max-w-3xl grid-cols-3 items-end gap-3 px-6 pt-8 pb-6 max-md:px-4" data-testid="results-podium-row">
              <Tile p={at(2)} />
              <Tile p={at(1)} first />
              <Tile p={at(3)} />
            </div>
          )}
          {/* Обычный блок вокруг таблицы: `DataTable` заполняет родителя-колонку и прокручивается внутри себя — под
              пьедесталом от неё оставалась полоска, а заголовок уезжал. В блоке она растёт по строкам. */}
          <div>
          <DataTable
            ariaLabel={placed ? 'Итоговые места' : 'Результаты'}
            testId="results-table"
            rows={rows}
            columns={final && p.isRating ? [...base, ...RATING] : base}
            getId={(r) => r.player.id}
            defaultSort={placed ? { column: 'place', direction: 'ascending' } : { column: 'wl', direction: 'descending' }}
            pageSize={100}
            empty="Мест нет"
            rowProps={(r) => ({ 'data-testid': 'results-row', ...(r.place === null ? {} : { 'data-place': String(r.place) }) })}
          />
          </div>
        </>
      ) : (
        <p className="m-0 p-6 text-[14px] text-neutral-500">Итоговых мест нет — результаты вносились вручную.</p>
      )}

      {/* Мелко внизу — только правки счёта, если были ✳ (01.12.2026). */}
      {(p.corrections.length > 0 || (final && !p.isRating)) && (
        <div className="flex flex-col gap-1 px-6 py-4 text-[12px] text-neutral-500 max-md:px-4" data-testid="protocol-meta">
          {p.corrections.map((c, i) => (
            <span key={i} data-testid="protocol-correction">
              Правка: {c.match} · {c.player1} — {c.player2} {c.score1}:{c.score2} · <span data-testid="protocol-correction-reason">{c.reason}</span> · {c.by}
            </span>
          ))}
          {final && !p.isRating && <span>Турнир не рейтинговый</span>}
        </div>
      )}
    </div>
  );
}
