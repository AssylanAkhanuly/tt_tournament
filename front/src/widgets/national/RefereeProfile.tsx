'use client';

/* Профиль судьи ✳ (24.11.2026, решение владельца продукта: «профиль судьи — как у спортсмена»; ✳ 08.12.2026 — с
   рейтингом судей, раскладкой профиля спортсмена `PlayerProfile`). Серая страница, белые карточки:

   - шапка `ProfileHero` — фигура и аватар (заглушки, снимков у судей нет), над именем — категория (нет принятого
     удостоверения — «Судья» / «Главный судья»), регион учёта, место в рейтинге судей — как место в листе у
     спортсмена;
   - четыре показателя карточками с графиком фоном (`Kpi` профиля спортсмена), без строк-пояснений под числом ✳
     (08.12.2026, просьба владельца продукта): «Рейтинг» R за год (линия нарастающего
     итога), «Турниров» (столбики по месяцам), «Матчей судьёй стола» (столбики по месяцам), «Категорий с баллами»
     (столбики S1…S4);
   - «Динамика рейтинга» — как у спортсмена: место, R и зачёт над линией, год — переключателем;
   - «Журнал начислений» и «История судейства» таблицами; ниже — что положил вызывающий (у председателя —
     документы судьи); у своей карточки (`dialogs`) ✳ (08.12.2026) прежних показателей нет — вместо них четыре
     плитки (аттестация, журнал начислений, документы, история судейства), журнал и история открываются окнами;
   - справа — колонка карточек (`side`), как медкарта у профиля сборной: у своего профиля — аттестация ✳ (08.12.2026).

   Рейтинг судей (REFEREES.md «Рейтинг судей») открыт судьям реестра и комиссии; кому сервер его не отдал (например,
   председателю коллегии региона, если он не судья), профиль показывает прежние показатели без рейтинга. */

import { Chip, Modal, Spinner, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { History, ListOrdered } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { pointsText, RatingLinesTable, ratingPoints, ratingYears, useRefereeRatingCard, type RefereeRatingCard } from '@/entities/referee';
import { Line } from '@/shared/kit/app';

import { STATUS_LABEL, useRefereeProfile, type RefereeHistoryRow, type RefereeProfile as Profile } from '@/entities/tournament';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { ModalSheet } from '@/shared/ui/ModalSheet';

import { ProfileHero } from './profile/Hero';
import { IndicatorTile, MiniBars, SegmentBar } from './profile/IndicatorTile';
import { Kpi } from './profile/Kpis';
import { CARD, Panel } from './profile/ui';

const day = (iso: string | null) => (iso ? new Date(iso.length === 10 ? iso + 'T12:00' : iso).toLocaleDateString('ru-RU') : '—');

function PlainKpi({ label, value, note, testId }: { label: string; value: ReactNode; note?: ReactNode; testId: string }) {
  return (
    <div className={CARD + ' gap-1 p-5'} data-testid={testId}>
      <span className="text-[13px] font-medium text-neutral-500">{label}</span>
      <span className="text-[28px] leading-tight font-bold tabular-nums">{value}</span>
      {note && <span className="text-[12.5px] text-neutral-500">{note}</span>}
    </div>
  );
}

const MONTH_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const monthShort = (ym: string) => MONTH_SHORT[Number(ym.slice(5, 7)) - 1] ?? '';

/** Шесть последних месяцев, от старых к новым: «ГГГГ-ММ». */
const lastMonths = () =>
  Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (5 - i));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

function Stat({ label, value, testId }: { label: string; value: ReactNode; testId?: string }) {
  return (
    <span className="flex flex-col" data-testid={testId}>
      <span className="text-[11.5px] text-neutral-500">{label}</span>
      <span className="text-[15px] font-semibold tabular-nums">{value}</span>
    </span>
  );
}

/** «Динамика рейтинга» судьи — как у спортсмена: место, R и зачёт, год переключателем, линия R нарастающим итогом. */
function RatingDynamics({ card, year, years, onYear }: { card: RefereeRatingCard; year: number; years: number[]; onYear: (y: number) => void }) {
  const points = ratingPoints(card.lines, year);
  return (
    <Panel testId="referee-rating-card" title="Динамика рейтинга">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-end gap-8">
          <Stat label="Место" value={card.place ?? '—'} testId="referee-rating-card-place" />
          <Stat label="R" value={pointsText(card.total)} testId="referee-rating-card-total" />
          {(['s1', 's2', 's3', 's4'] as const).map((k) => (
            <Stat key={k} label={k.toUpperCase()} value={pointsText(card[k])} testId={'referee-rating-card-' + k} />
          ))}
          <Chip size="sm" variant="soft" color={card.counted ? 'success' : 'default'} data-testid="referee-rating-counted">
            {card.counted ? 'в зачёте' : 'не в зачёте'}
          </Chip>
        </div>
        {years.length > 1 && (
          <ToggleButtonGroup
            size="sm"
            aria-label="Год"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[String(year)]}
            onSelectionChange={(keys) => {
              const v = [...keys][0];
              if (v) onYear(Number(v));
            }}
          >
            {years.map((y) => (
              <ToggleButton key={y} id={String(y)} data-testid={'referee-rating-year-' + y}>
                {y}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}
      </div>
      {points.length === 0 ? (
        <p className="m-0 py-10 text-center text-[13px] text-neutral-500">За год начислений нет</p>
      ) : (
        <div data-testid="referee-rating-chart" data-points={points.length}>
          <Line points={points} label="R" height={220} />
        </div>
      )}
    </Panel>
  );
}

const COLUMNS: DataColumn<RefereeHistoryRow>[] = [
  { id: 'date', label: 'Дата', className: 'w-28', sortValue: (h) => h.tournament.startsAt, render: (h) => <span className="tabular-nums text-neutral-500">{day(h.tournament.startsAt)}</span> },
  { id: 'name', label: 'Турнир', rowHeader: true, sortValue: (h) => h.tournament.name, render: (h) => h.tournament.name },
  { id: 'city', label: 'Город', render: (h) => <span className="text-neutral-600">{h.tournament.city || '—'}</span> },
  { id: 'position', label: 'Должность', sortValue: (h) => h.positionLabel, render: (h) => h.positionLabel },
  { id: 'matches', label: 'Матчей', align: 'right', sortValue: (h) => h.matches, render: (h) => <span className="tabular-nums">{h.matches || '—'}</span> },
  {
    id: 'status',
    label: 'Состояние',
    render: (h) => (
      <Chip size="sm" variant="soft" color={h.tournament.status === 'in_progress' ? 'success' : 'default'}>
        {STATUS_LABEL[h.tournament.status]}
      </Chip>
    ),
  },
];

/** История судейства — отдельной карточкой: её же кладут под профиль спортсмена, если он ещё и судья. */
export function RefereeHistory({ profile, tournamentHref }: { profile: Profile; tournamentHref: (id: string) => string }) {
  return (
    <section className={CARD + ' overflow-hidden'} data-testid="referee-history">
      <h2 className="m-0 px-5 pt-5 pb-3 text-[15px] font-semibold">История судейства</h2>
      <RefereeHistoryTable profile={profile} tournamentHref={tournamentHref} />
    </section>
  );
}

/** Таблица «Истории судейства» без рамки — в карточке профиля и в окне. */
function RefereeHistoryTable({ profile, tournamentHref }: { profile: Profile; tournamentHref: (id: string) => string }) {
  const router = useRouter();
  return (
      <DataTable
        ariaLabel="История судейства"
        rows={profile.history}
        columns={COLUMNS}
        getId={(h) => h.tournament.id}
        defaultSort={{ column: 'date', direction: 'descending' }}
        empty="В турнирах ещё не судил"
        onRowAction={(h) => router.push(tournamentHref(h.tournament.id))}
        rowProps={(h) => ({ 'data-testid': 'referee-history-row', 'data-position': h.position })}
      />
  );
}

type SectionId = 'journal' | 'documents' | 'history';


export function RefereeProfile({ userId, tournamentHref, actions, side, dialogs, tiles, children, fallback, rev = 0 }: {
  userId: string;
  /** Плитки вызывающего вместо прежних показателей (`dialogs`) ✳ (08.12.2026): аттестация — первой, документы — третьей;
      журнал и история — свои. */
  tiles?: { attestation?: ReactNode; documents?: ReactNode; journalHref?: string; historyHref?: string };
  /** «Журнал начислений», «Документы» (`children`) и «История судейства» — кнопками в правой колонке, каждая открывает
      окно ✳ (08.12.2026, просьба владельца продукта; своя карточка судьи). Нет — разделы идут друг под другом. */
  dialogs?: boolean;
  /** Колонка карточек справа, как медкарта у профиля сборной ✳ (08.12.2026) — у своего профиля судьи аттестация. */
  side?: ReactNode;
  /** Меняется — рейтинг перечитывается (после решения председателя по документу). */
  rev?: number;
  tournamentHref: (id: string) => string;
  /** Кнопки на шапке — у своей карточки судьи «Изменить данные» ✳ (30.11.2026, flows/00j Э0.8). */
  actions?: ReactNode;
  children?: ReactNode;
  fallback?: ReactNode;
}) {
  const loaded = useRefereeProfile(userId);
  const years = ratingYears();
  const [year, setYear] = useState(years[0] ?? new Date().getFullYear());
  const rating = useRefereeRatingCard(userId, year, rev);
  const [section, setSection] = useState<SectionId | null>(null);
  const router = useRouter();
  if (loaded.loading && !loaded.data) return <Spinner className="m-auto self-center" />;
  const p = loaded.data;
  if (!p || !p.isReferee) return <>{fallback ?? null}</>;
  const r = rating.data;
  const top = p.history.find((h) => h.position === 'chief_referee') ? 'Главный судья' : 'Судья';
  const months = lastMonths();
  const counted = p.history.filter((h) => h.tournament.status !== 'cancelled' && h.position !== 'competition_doctor');
  const perMonth = (value: (h: RefereeHistoryRow) => number) =>
    months.map((m) => counted.filter((h) => (h.tournament.startsAt ?? '').slice(0, 7) === m).reduce((s, h) => s + value(h), 0));
  const earned = r ? [r.s1, r.s2, r.s3, r.s4].filter((x) => x >= 1).length : 0;
  return (
    <div className="h-full min-h-0 overflow-y-auto bg-neutral-100 md:bg-transparent" data-testid="referee-profile">
      <div className={side ? 'grid gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start' : 'flex flex-col gap-4 p-4'}>
        <div className="flex min-w-0 flex-col gap-4">
          <ProfileHero
            who={{ id: p.user.id, name: p.user.name, region: r?.region ?? '', birthYear: null, birthDate: null, sex: '', avatar: p.user.avatar, figure: null }}
            tag={r?.category ?? top}
            place={r?.place ?? undefined}
            contacts={actions}
          />
          {dialogs ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4" data-testid="profile-tiles">
              {tiles?.attestation}
              {r && (
                <IndicatorTile
                  icon={<ListOrdered size={16} />}
                  label="Журнал начислений"
                  value={pointsText(r.total)}
                  unit="R"
                  aside={r.counted ? 'в зачёте' : 'не в зачёте'}
                  visual={
                    <SegmentBar
                      parts={[
                        { label: 'S1', value: r.s1, color: 'bg-brand-500' },
                        { label: 'S2', value: r.s2, color: 'bg-qtt-violet' },
                        { label: 'S3', value: r.s3, color: 'bg-qtt-teal' },
                        { label: 'S4', value: r.s4, color: 'bg-qtt-peach' },
                      ]}
                    />
                  }
                  onPress={() => (tiles?.journalHref ? router.push(tiles.journalHref) : setSection('journal'))}
                  testId="profile-section-journal"
                />
              )}
              {tiles?.documents}
              <IndicatorTile
                icon={<History size={16} />}
                label="История судейства"
                value={p.tournaments}
                unit="турниров"
                aside={`главным ${p.asChief}`}
                visual={<MiniBars values={perMonth(() => 1)} labels={months.map(monthShort)} color="bg-qtt-lilac" />}
                onPress={() => (tiles?.historyHref ? router.push(tiles.historyHref) : setSection('history'))}
                testId="profile-section-history"
              />
            </div>
          ) : r ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4" data-testid="referee-kpis">
              <Kpi
                label="Рейтинг"
                value={pointsText(r.total)}
                testId="kpi-rating"
                chart={{ kind: 'line', values: ratingPoints(r.lines, year).map((x) => x.v), color: '--color-brand-500' }}
              />
              <Kpi
                label="Турниров"
                value={p.tournaments}
                testId="kpi-tournaments"
                chart={{ kind: 'bars', values: perMonth(() => 1), color: '--color-qtt-violet' }}
              />
              <Kpi
                label="Матчей судьёй стола"
                value={p.matches}
                testId="kpi-matches"
                chart={{ kind: 'bars', values: perMonth((h) => h.matches), color: '--color-qtt-teal' }}
              />
              <Kpi
                label="Категорий с баллами"
                value={`${earned} из 4`}
                testId="kpi-components"
                chart={{ kind: 'bars', values: [r.s1, r.s2, r.s3, r.s4], color: '--color-qtt-coral' }}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4" data-testid="referee-kpis">
              <PlainKpi label="Турниров" value={p.tournaments} testId="kpi-tournaments" />
              <PlainKpi label="Главным судьёй" value={p.asChief} testId="kpi-chief" />
              <PlainKpi label="Матчей судьёй стола" value={p.matches} testId="kpi-matches" />
              <PlainKpi label="Последний турнир" value={day(p.last)} testId="kpi-last" />
            </div>
          )}
          {r && <RatingDynamics card={r} year={year} years={years} onYear={setYear} />}
          {!dialogs && r && (
            <section className={CARD + ' overflow-hidden'} data-testid="referee-rating-journal">
              <h2 className="m-0 px-5 pt-5 pb-3 text-[15px] font-semibold">Журнал начислений</h2>
              <RatingLinesTable lines={r.lines} />
            </section>
          )}
          {!dialogs && <RefereeHistory profile={p} tournamentHref={tournamentHref} />}
          {!dialogs && children}
        </div>
        {side && <div className="flex flex-col gap-4 xl:sticky xl:top-4">{side}</div>}
      </div>
      {dialogs && (
        <ModalSheet size="lg" isOpen={section !== null} onOpenChange={(v) => !v && setSection(null)} testId={section ? 'profile-dialog-' + section : undefined}>
          <Modal.CloseTrigger aria-label="Закрыть" />
          <Modal.Header>
            <Modal.Heading className="text-lg font-semibold">
              {section === 'journal' ? 'Журнал начислений' : section === 'documents' ? 'Документы' : 'История судейства'}
            </Modal.Heading>
          </Modal.Header>
          <Modal.Body className="px-0">
            {section === 'journal' && r && (
              <div data-testid="referee-rating-journal">
                <RatingLinesTable lines={r.lines} />
              </div>
            )}
            {section === 'documents' && children}
            {section === 'history' && (
              <div data-testid="referee-history">
                <RefereeHistoryTable profile={p} tournamentHref={tournamentHref} />
              </div>
            )}
          </Modal.Body>
        </ModalSheet>
      )}
    </div>
  );
}
