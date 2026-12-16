'use client';

/* Аналитика спортсмена ✳ (30.11.2026, flows/14 Э14.6; RATING.md «Аналитика спортсмена»). Серая страница
   с белыми карточками, как профиль. Сверху — сезон (календарный год) переключателем, «Все» — вся история;
   дальше показатели (матчи, доля побед, изменение рейтинга, форма), победы и поражения по месяцам и по силе
   соперника — Chart.js (`SplitBars` кита), и «История турниров» таблицей: строка открывает турнир.

   Все числа — с сервера (`useAnalytics`): экран не складывает, поэтому сумма по месяцам, по силе соперника
   и по турнирам равна итогу. Динамика рейтинга кривой и личные встречи по соперникам — на профиле
   (`RatingBlock`, `HeadToHead`), здесь их не повторяем. */

import { Spinner, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { num2, ruDate, signed2, useAnalytics, type AnalyticsTournament } from '@/entities/rating';
import { SplitBars, useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';

const CARD = 'flex min-w-0 flex-col rounded-2xl border border-neutral-200/80 bg-shell-page';
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const monthLabel = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(2, 4);
const tone = (v: number) => (v > 0 ? 'text-green-700' : v < 0 ? 'text-red-600' : 'text-neutral-500');
const streakWord = (kind: 'W' | 'L', n: number) =>
  (kind === 'W' ? (n === 1 ? 'победа' : n < 5 ? 'победы' : 'побед') : n === 1 ? 'поражение' : n < 5 ? 'поражения' : 'поражений');

function Kpi({ label, value, note, testId }: { label: string; value: ReactNode; note?: ReactNode; testId: string }) {
  return (
    <div className={CARD + ' gap-1 p-5'} data-testid={testId}>
      <span className="text-[13px] font-medium text-neutral-500">{label}</span>
      <span className="text-[28px] leading-tight font-bold tabular-nums">{value}</span>
      {note && <span className="text-[12.5px] text-neutral-500">{note}</span>}
    </div>
  );
}

function Panel({ title, testId, children }: { title: string; testId: string; children: ReactNode }) {
  return (
    <section className={CARD + ' p-5'} data-testid={testId}>
      <h2 className="m-0 mb-4 text-[15px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const COLUMNS: DataColumn<AnalyticsTournament>[] = [
  { id: 'date', label: 'Дата', className: 'w-28', sortValue: (t) => t.date, render: (t) => <span className="text-neutral-500 tabular-nums">{ruDate(t.date)}</span> },
  { id: 'name', label: 'Турнир', rowHeader: true, sortValue: (t) => t.name, render: (t) => t.name },
  {
    id: 'wl',
    label: 'В : П',
    align: 'right',
    sortValue: (t) => t.wins - t.losses,
    render: (t) => (
      <span className="tabular-nums" data-testid="analytics-tournament-wl">
        {t.wins} : {t.losses}
      </span>
    ),
  },
  { id: 'delta', label: 'Изменение', align: 'right', sortValue: (t) => t.delta, descFirst: true, render: (t) => <span className={'font-semibold tabular-nums ' + tone(t.delta)}>{signed2(t.delta)}</span> },
  { id: 'after', label: 'Рейтинг после', align: 'right', sortValue: (t) => t.after, descFirst: true, render: (t) => <span className="tabular-nums">{num2(t.after)}</span> },
];

/** На телефоне — турнир с датой под ним, «В : П» и изменение: пять колонок в 390 px не помещаются. */
const PHONE_COLUMNS: DataColumn<AnalyticsTournament>[] = [
  {
    id: 'name',
    label: 'Турнир',
    rowHeader: true,
    sortValue: (t) => t.date,
    render: (t) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate">{t.name}</span>
        <span className="text-[12px] text-neutral-500 tabular-nums">{ruDate(t.date)}</span>
      </span>
    ),
  },
  COLUMNS[2],
  COLUMNS[3],
];

export function AnalyticsBoard({ userId, tournamentHref }: { userId: string; tournamentHref: (id: string) => string }) {
  const router = useRouter();
  const narrow = useNarrow();
  const [season, setSeason] = useState<number | null>(null);
  const loaded = useAnalytics(userId, season);
  const a = loaded.data;

  if (!a) {
    return loaded.error ? (
      <p className="m-0 p-6 text-[13px] text-neutral-500" data-testid="analytics-error">
        {loaded.error}
      </p>
    ) : (
      <Spinner className="m-auto self-center" />
    );
  }
  const t = a.totals;
  const share = t.matches ? Math.round((t.wins / t.matches) * 100) : null;
  return (
    <div className="h-full min-h-0 overflow-y-auto bg-neutral-100 md:bg-transparent" data-testid="analytics">
      <div className="flex flex-col gap-4 p-4">
        {a.seasons.length > 0 && (
          <ToggleButtonGroup
            size="sm"
            aria-label="Сезон"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={new Set([season === null ? 'all' : String(season)])}
            onSelectionChange={(keys) => {
              const k = [...keys][0];
              setSeason(k === 'all' || k === undefined ? null : Number(k));
            }}
            className="self-start"
            data-testid="analytics-seasons"
          >
            <ToggleButton id="all" data-testid="analytics-season-all">
              Все
            </ToggleButton>
            {a.seasons.map((s) => (
              <ToggleButton key={s} id={String(s)} data-testid={'analytics-season-' + s}>
                {s}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}

        {t.matches === 0 ? (
          <p className="m-0 py-10 text-center text-[14px] text-neutral-500" data-testid="analytics-empty">
            Матчей нет
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4" data-testid="analytics-kpis" data-loading={loaded.loading ? 'yes' : 'no'}>
              <Kpi label="Матчей" value={t.matches} note={`турниров: ${t.tournaments}`} testId="analytics-matches" />
              <Kpi
                label="Доля побед"
                value={share === null ? '—' : share + '%'}
                note={
                  <span data-testid="analytics-wl">
                    {t.wins} : {t.losses}
                  </span>
                }
                testId="analytics-share"
              />
              <Kpi
                label="Изменение рейтинга"
                value={<span className={tone(t.delta)}>{signed2(t.delta)}</span>}
                note={'сейчас ' + num2(a.rating)}
                testId="analytics-delta"
              />
              <Kpi
                label="Форма"
                value={
                  <span className="flex gap-1 pt-2" data-testid="analytics-form">
                    {a.form.last.map((r, i) => (
                      <span
                        key={i}
                        title={r === 'W' ? 'Победа' : 'Поражение'}
                        className={'grid size-6 place-items-center rounded text-[11px] font-bold text-white ' + (r === 'W' ? 'bg-green-600' : 'bg-red-500')}
                        data-result={r}
                      >
                        {r === 'W' ? 'В' : 'П'}
                      </span>
                    ))}
                  </span>
                }
                note={a.form.streak && <span data-testid="analytics-streak">Серия: {a.form.streak.length} {streakWord(a.form.streak.kind, a.form.streak.length)}</span>}
                testId="analytics-form-card"
              />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Panel title="По месяцам" testId="analytics-months">
                <SplitBars label="Победы и поражения по месяцам" items={a.months.map((m) => ({ t: monthLabel(m.month), wins: m.wins, losses: m.losses }))} />
              </Panel>
              <Panel title="По силе соперника" testId="analytics-bands">
                <SplitBars
                  horizontal
                  label="Победы и поражения по силе соперника"
                  items={a.bands.map((b) => ({ t: b.label, wins: b.wins, losses: b.losses }))}
                />
                <ul className="m-0 mt-3 grid list-none gap-1 p-0 text-[13px]">
                  {a.bands
                    .filter((b) => b.wins + b.losses > 0)
                    .map((b) => (
                      <li key={b.key} className="flex justify-between gap-3" data-testid="analytics-band" data-band={b.key}>
                        <span className="text-neutral-600">{b.label}</span>
                        <span className="font-semibold tabular-nums">
                          {b.wins} : {b.losses}
                        </span>
                      </li>
                    ))}
                </ul>
              </Panel>
            </div>

            <section className={CARD + ' overflow-hidden'} data-testid="analytics-tournaments">
              <h2 className="m-0 px-5 pt-5 pb-3 text-[15px] font-semibold">История турниров</h2>
              <DataTable
                ariaLabel="История турниров"
                rows={a.tournaments}
                columns={narrow ? PHONE_COLUMNS : COLUMNS}
                fixed={narrow}
                getId={(x) => x.id}
                defaultSort={{ column: narrow ? 'name' : 'date', direction: 'descending' }}
                empty="Турниров нет"
                onRowAction={(x) => router.push(tournamentHref(x.id))}
                rowProps={(x) => ({ 'data-testid': 'analytics-tournament', 'data-tournament': x.id })}
              />
            </section>
          </>
        )}
      </div>
    </div>
  );
}
