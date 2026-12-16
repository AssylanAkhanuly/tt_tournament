'use client';

/* Плитки обзора турнира на широком экране ✳ 17.12.2026 (просьба владельца продукта: «страницу — заново, по образцу»;
   образец — «Sports Tournament Dashboard UI/UX Design», Juice Lab, dribbble.com/shots/27507137): отдельные стеклянные
   плитки на узоре оболочки, языком главной (`shared/ui/SiteKit`):
   - `OverviewHero` — снимок турнира во всю плитку, название узкой прописными, состояние и вид метками, уровень, система,
     «до N побед», даты и город;
   - `RegionRing` — участники по регионам кольцом из долей (своё SVG: кольцо кита `Donut` берёт цвета `--c-*`, которых
     у приложения нет);
   - `TopBars` — лучшие по рейтингу полосами, как «Most Active Teams» образца;
   - `StatTile` — число и полоса хода (участники от предела, сыграно от всех матчей).
   Числа — из того же турнира, состава и расписания, что у прежнего обзора; новых данных нет. */

import { Button, Modal } from '@heroui/react';
import { CalendarDays, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { FORMAT_LABEL, LEVEL_LABEL, STATUS_LABEL, tournamentPhoto, type TournamentSummary } from '@/entities/tournament';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { CONDENSED, PHOTO_SHADE, Tag } from '@/shared/ui/SiteKit';

export const TILE = 'rounded-3xl glass';

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const dm = (d: Date) => d.getDate() + ' ' + MONTHS[d.getMonth()];
const isoDay = (iso: string) => new Date(iso + 'T12:00');

/** Подпись плитки — золотой узкой прописными, как заголовки блоков главной. */
export const TileTitle = ({ children, aside }: { children: ReactNode; aside?: ReactNode }) => (
  <div className="flex items-center justify-between gap-3">
    <h2 className={`${CONDENSED} m-0 text-[20px] leading-none text-yellow-400`}>{children}</h2>
    {aside}
  </div>
);

export function OverviewHero({ t }: { t: TournamentSummary }) {
  const from = t.startsAt;
  const to = t.endsAt ? isoDay(t.endsAt) : null;
  const when = from ? dm(from) + (to && to.toDateString() !== from.toDateString() ? ' — ' + dm(to) : '') + ' ' + from.getFullYear() : 'Без даты';
  const facts = [LEVEL_LABEL[t.level], FORMAT_LABEL[t.format], 'до ' + t.gamesToWin + ' побед', t.isRating ? 'рейтинговый' : null].filter(Boolean) as string[];
  return (
    <section className="relative isolate flex min-h-[520px] flex-col justify-end overflow-hidden rounded-3xl bg-sky-900 p-7" data-testid="overview-hero">
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок зала из `public` */}
      <img src={tournamentPhoto(t.id)} alt="" aria-hidden className="absolute inset-0 -z-10 size-full object-cover" />
      <span aria-hidden className={`${PHOTO_SHADE} -z-10`} />
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_30%,color-mix(in_srgb,var(--color-sky-950)_92%,transparent)_100%)]" />
      <span className="flex flex-wrap items-center gap-2">
        <Tag tone={t.status === 'cancelled' ? 'red' : 'gold'}>{STATUS_LABEL[t.status]}</Tag>
        {t.kind && <Tag tone="red">{t.kind.name}</Tag>}
      </span>
      <h1 className={`${CONDENSED} m-0 mt-4 text-[44px] leading-[0.95] text-white [overflow-wrap:anywhere]`} data-testid="overview-hero-name">
        {t.name}
      </h1>
      <span className={`${CONDENSED} mt-3 text-[17px] text-white/85`}>
        {when}
        {t.city ? ' · ' + t.city : ''}
      </span>
      <span className="mt-4 flex flex-wrap gap-1.5">
        {facts.map((f) => (
          <span key={f} className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[12px] text-white/90 backdrop-blur-md">
            {f}
          </span>
        ))}
      </span>
    </section>
  );
}

/** Цвета долей — шкалы Tailwind из палитры главной: голубой, золотой и красный флага, потом тише. */
const RING = ['--color-sky-400', '--color-yellow-400', '--color-rose-500', '--color-sky-200', '--color-yellow-200', '--color-white'];

export function RegionRing({ regions }: { regions: string[] }) {
  const counts = new Map<string, number>();
  for (const r of regions) counts.set(r || 'Регион не указан', (counts.get(r || 'Регион не указан') ?? 0) + 1);
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const head = sorted.slice(0, 5);
  const restN = sorted.slice(5).reduce((n, [, v]) => n + v, 0);
  const parts = restN ? [...head, ['Другие', restN] as [string, number]] : head;
  const total = regions.length;
  const R = 52;
  const C = 2 * Math.PI * R;
  let at = 0;
  return (
    <section className={`flex flex-col gap-4 p-6 ${TILE}`} data-testid="overview-regions">
      <TileTitle>По регионам</TileTitle>
      {total ? (
        <div className="flex flex-col items-center gap-4">
          <svg viewBox="0 0 140 140" className="size-32 shrink-0 -rotate-90" aria-label="Участники по регионам">
            <circle cx="70" cy="70" r={R} fill="none" stroke="color-mix(in srgb, white 10%, transparent)" strokeWidth="16" />
            {parts.map(([name, v], i) => {
              const len = (v / total) * C;
              const seg = (
                <circle
                  key={name}
                  cx="70"
                  cy="70"
                  r={R}
                  fill="none"
                  stroke={`var(${RING[i % RING.length]})`}
                  strokeWidth="16"
                  strokeDasharray={`${Math.max(0, len - 2)} ${C}`}
                  strokeDashoffset={-at}
                />
              );
              at += len;
              return seg;
            })}
          </svg>
          <ul className="m-0 flex w-full min-w-0 list-none flex-col gap-2 p-0">
            {parts.map(([name, v], i) => (
              <li key={name} className="flex items-center gap-2 text-[13px]" data-testid="overview-region">
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: `var(${RING[i % RING.length]})` }} />
                <span className="min-w-0 flex-1 truncate text-white/85">{name}</span>
                <span className={`${CONDENSED} text-[15px] text-white tabular-nums`}>{Math.round((v / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="m-0 text-[13px] text-white/60">Участников пока нет</p>
      )}
    </section>
  );
}

export type TopRow = { userId: string; name: string; value: number | null; region: string };

export function TopBars({ rows, allHref }: { rows: TopRow[]; allHref: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value ?? 0));
  return (
    <section className={`flex flex-col gap-4 p-6 ${TILE}`} data-testid="overview-players">
      <TileTitle
        aside={
          <Link href={allHref} className={`${CONDENSED} rounded-md border border-white/30 px-3 py-1.5 text-xs tracking-wide text-white/80 transition hover:border-yellow-400 hover:text-yellow-400`} data-testid="overview-players-all">
            Все спортсмены
          </Link>
        }
      >
        Лучшие по рейтингу
      </TileTitle>
      {rows.length ? (
        <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
          {rows.map((r, i) => (
            <li key={r.userId} className="flex flex-col gap-1.5" data-testid="overview-player">
              <span className="flex items-baseline gap-3">
                <span className={`${CONDENSED} w-5 text-[15px] text-white/50 tabular-nums`}>{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-white">{r.name}</span>
                <span className={`${CONDENSED} text-[18px] text-yellow-400 tabular-nums`}>{r.value === null ? '—' : r.value.toFixed(2).replace('.', ',')}</span>
              </span>
              <span className="ml-8 h-1.5 overflow-hidden rounded-full bg-white/10">
                <span className="block h-full rounded-full bg-[linear-gradient(90deg,var(--color-yellow-400),var(--color-rose-500))]" style={{ width: ((r.value ?? 0) / max) * 100 + '%' }} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[13px] text-white/60">Участников пока нет</p>
      )}
    </section>
  );
}

/** Плитка числа: подпись, число узкой гарнитурой, пометка и полоса хода (доля 0…1), если она есть. */
export function StatTile({ label, value, note, share, live = false, testId }: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  share?: number | null;
  live?: boolean;
  testId: string;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-2 p-5 ${TILE}`} data-testid={testId}>
      <span className="flex items-center justify-between gap-2 text-[13px] text-white/70">
        {label}
        {live && <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-rose-500" />}
      </span>
      <span className={`${CONDENSED} text-[40px] leading-none text-white tabular-nums`}>{value}</span>
      {note && <span className="text-[12px] text-white/60">{note}</span>}
      {share !== undefined && share !== null && (
        <span className="mt-auto h-1.5 overflow-hidden rounded-full bg-white/10">
          <span className="block h-full rounded-full bg-yellow-400" style={{ width: Math.min(100, Math.round(share * 100)) + '%' }} />
        </span>
      )}
    </div>
  );
}

const DOW = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
const MON3 = ['ЯНВ', 'ФЕВ', 'МАР', 'АПР', 'МАЯ', 'ИЮН', 'ИЮЛ', 'АВГ', 'СЕН', 'ОКТ', 'НОЯ', 'ДЕК'];

/** Даты и место — как афиша образца «Boxing Match Event Dashboard» (Nixtio, dribbble.com/shots/27312483): даты крупно
    узкой прописными, место значком, ниже — полоса дней турнира плитками (сегодняшний — золотой). Правка дат — окном
    с прежним календарём (`editor`), правка места — на карте и в её карточке. */
export function DatesTile({ t, editor, readOnly }: { t: TournamentSummary; editor: ReactNode; readOnly: boolean }) {
  const [open, setOpen] = useState(false);
  const from = t.startsAt ? new Date(t.startsAt.getFullYear(), t.startsAt.getMonth(), t.startsAt.getDate()) : null;
  const to = t.endsAt ? isoDay(t.endsAt) : from;
  const days: Date[] = [];
  if (from && to) for (let d = new Date(from); d <= to && days.length < 10; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) days.push(d);
  const today = new Date().toDateString();
  const title = from
    ? from.getDate() + (to && to.toDateString() !== from.toDateString() ? (to.getMonth() === from.getMonth() ? '–' + to.getDate() : ' ' + MON3[from.getMonth()] + ' – ' + to.getDate()) : '') + ' ' + MON3[(to ?? from).getMonth()] + ' ' + (to ?? from).getFullYear()
    : 'Без даты';
  return (
    <section className={`flex flex-col gap-5 p-6 ${TILE}`} data-testid="overview-when">
      <TileTitle
        aside={
          !readOnly && (
            <Button size="sm" variant="secondary" onPress={() => setOpen(true)} data-testid="overview-dates-edit">
              <CalendarDays size={15} /> Даты
            </Button>
          )
        }
      >
        Когда и где
      </TileTitle>
      <span className={`${CONDENSED} text-[52px] leading-none text-white tabular-nums`} data-testid="overview-when-label">
        {title}
      </span>
      <span className="flex items-center gap-2 text-[14px] text-white/80">
        <MapPin size={16} className="shrink-0 text-yellow-400" />
        <span className="truncate">{[t.venue, t.city].filter(Boolean).join(', ') || 'Место не выбрано'}</span>
      </span>
      {days.length > 0 && (
        <span className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2">
          {days.map((d) => {
            const on = d.toDateString() === today;
            return (
              <span key={d.toISOString()} className={`flex flex-col items-center gap-0.5 rounded-2xl py-3 ${on ? 'bg-yellow-400 text-sky-950' : 'border border-white/15 bg-white/[0.07] text-white'}`} data-testid="overview-day">
                <span className={`${CONDENSED} text-[12px] ${on ? '' : 'text-white/60'}`}>{DOW[d.getDay()]}</span>
                <span className={`${CONDENSED} text-[30px] leading-none tabular-nums`}>{d.getDate()}</span>
              </span>
            );
          })}
        </span>
      )}
      <ModalSheet isOpen={open} onOpenChange={setOpen} size="sm" testId="dates-dialog">
        <Modal.CloseTrigger aria-label="Закрыть" />
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">Даты турнира</Modal.Heading>
        </Modal.Header>
        <Modal.Body>{editor}</Modal.Body>
      </ModalSheet>
    </section>
  );
}
