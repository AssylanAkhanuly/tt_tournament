'use client';

/* Вкладка «Протокол» турнира ✳ (01.12.2026, решение владельца продукта: «сыгранный турнир уходит в ГСК — по
   флоу», flows/05 Э5.10: «видит закрытый протокол на вкладке «Протокол» карточки турнира»). Главный судья
   закрывает протокол — «Отправить в ГСК»; у председателя ГСК (и администратора) появляется эта вкладка: кто и
   когда закрыл, до какого времени идёт правка, правки счёта с основаниями, после завершения — изменение рейтинга. */

import { Spinner } from '@heroui/react';
import type { ReactNode } from 'react';

import { useProtocol, type ProtocolState } from '@/entities/tournament';
import { DataTable } from '@/shared/ui/DataTable';

import { RATING_COLUMNS } from './ratingColumns';

const pad = (n: number) => String(n).padStart(2, '0');
const when = (d: Date) => pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes());

const STATE_LABEL: Record<ProtocolState, string> = {
  playing: 'Идёт',
  played: 'Сыгран',
  closed: 'Закрыт, идёт правка',
  final: 'Закрыт окончательно',
};

function Fact({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-[14px]" data-testid={testId}>
      <span className="text-neutral-500">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

export function ProtocolView({ tournamentId }: { tournamentId: string }) {
  const loaded = useProtocol(tournamentId);
  const p = loaded.data;
  if (loaded.error) return <p className="p-6 text-[13px] text-red-600">{loaded.error}</p>;
  if (!p) return <Spinner className="m-auto" />;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto bg-white p-6 max-md:p-4" data-testid="protocol-view" data-state={p.state}>
      <div className="max-w-xl divide-y divide-neutral-100">
        <Fact label="Состояние" testId="protocol-state-row">
          {STATE_LABEL[p.state]}
        </Fact>
        {p.closedAt && (
          <Fact label="Закрыл и отправил" testId="protocol-closed">
            {p.closedBy ? p.closedBy + ' · ' : ''}
            {when(p.closedAt)}
          </Fact>
        )}
        {p.state === 'closed' && p.editableUntil && (
          <Fact label="Правка до" testId="protocol-until">
            {when(p.editableUntil)}
          </Fact>
        )}
      </div>

      <section className="max-w-xl" data-testid="protocol-corrections">
        <h3 className="m-0 mb-2 text-[15px] font-semibold">Правки счёта</h3>
        {p.corrections.length ? (
          <ul className="m-0 flex list-none flex-col divide-y divide-neutral-100 p-0">
            {p.corrections.map((c, i) => (
              <li key={i} className="flex flex-col gap-0.5 py-2 text-[13px]" data-testid="protocol-correction">
                <span className="flex items-baseline gap-2">
                  <span className="font-semibold">{c.match}</span>
                  <span className="min-w-0 flex-1 truncate text-neutral-600">
                    {c.player1} — {c.player2}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {c.score1}:{c.score2}
                  </span>
                </span>
                <span className="text-neutral-800" data-testid="protocol-correction-reason">
                  {c.reason}
                </span>
                <span className="text-[12px] text-neutral-500">
                  {c.by} · {when(new Date(c.at))}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[13px] text-neutral-500">Правок нет</p>
        )}
      </section>

      {p.state === 'final' && (
        <section className="-mx-6 flex min-h-48 flex-col max-md:-mx-4" data-testid="protocol-rating">
          <h3 className="m-0 mb-1 px-6 text-[15px] font-semibold max-md:px-4">Рейтинг</h3>
          <DataTable
            ariaLabel="Изменение рейтинга"
            testId="protocol-rating-table"
            rows={p.ratingChanges}
            columns={RATING_COLUMNS}
            getId={(c) => c.player.id}
            defaultSort={{ column: 'delta', direction: 'descending' }}
            pageSize={50}
            empty={p.isRating ? 'Изменений нет' : 'Турнир не рейтинговый'}
            rowProps={(c) => ({ 'data-testid': 'protocol-rating-row', 'data-player': c.player.name })}
          />
        </section>
      )}
    </div>
  );
}
