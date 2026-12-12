'use client';

/* Сведения о турнире для кабинетов без правки — судья и старший тренер региона (`/referee/tournaments/<id>`,
   `/coach/tournaments/<id>/info`). Заявка — полосой внизу или вкладкой «Заявлены» у тренера.

   ✳ (09.12.2026, просьба владельца продукта: «улучшить вид — с баннером»; до того — строго «поле — значение», решение
   01.11.2026): сверху баннер во всю ширину — фото зала (`tournamentPhoto`: тот же снимок, что у турнира на сайте и у
   спортсмена) под тёмной шторкой, на нём вид соревнования,
   состояние, название, даты и место; ниже — плитки главного (система, матч, участники, уровень) и остальные условия
   строками в две колонки. Без пояснений и без обёрток вокруг — от края до края (`bleed` у оболочки). Строки допуска
   (квота, предел, пол, ценз) — из условий допуска турнира; строки «Заявку подаёт» нет ✳ (09.12.2026, просьба владельца
   продукта). */

import { Chip } from '@heroui/react';
import { CalendarDays, Medal, MapPin, Network, Trophy, UsersRound } from 'lucide-react';
import type { ReactNode } from 'react';

import { num2 } from '@/entities/rating/lib/format';
import {
  ageRange,
  FORMAT_LABEL,
  KindBadge,
  LEVEL_LABEL,
  placeLabel,
  SEX_LABEL,
  STATUS_LABEL,
  tournamentDate,
  tournamentPhoto,
  type TournamentSummary,
} from '@/entities/tournament';
import { CancelledNote } from '@/features/tournament-cancel';
import { PublicationBar } from '@/features/tournament-publication';

const STATUS_COLOR: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'accent'> = {
  open: 'success',
  in_progress: 'warning',
  finished: 'default',
  cancelled: 'danger',
};

function Tile({ icon, label, value, testId }: { icon: ReactNode; label: string; value: ReactNode; testId: string }) {
  return (
    // Значок — цветной полосой во всю высоту плитки, без полей вокруг ✳ (09.12.2026, просьба владельца продукта).
    <div className="flex min-w-0 items-stretch overflow-hidden rounded-xl border border-solid border-neutral-200 bg-white" data-testid={testId}>
      <span className="grid w-12 shrink-0 place-items-center bg-brand-50 text-brand-700">{icon}</span>
      <span className="flex min-w-0 flex-col justify-center px-3 py-3">
        <span className="truncate text-[12px] text-neutral-500">{label}</span>
        <span className="truncate text-[16px] font-semibold text-neutral-900">{value}</span>
      </span>
    </div>
  );
}

export function TournamentOverview({ t }: { t: TournamentSummary }) {
  const ends = t.endsAt && t.endsAt !== t.startsAt?.toLocaleDateString('sv-SE') ? t.endsAt.split('-').reverse().join('.') : null;
  const where = [placeLabel(t), t.venue].filter(Boolean).join(', ');
  const ages = ageRange(t.ageMin, t.ageMax);
  const cutoff = [t.ratingMin !== null ? 'от ' + num2(t.ratingMin) : '', t.ratingMax !== null ? 'до ' + num2(t.ratingMax) : ''].filter(Boolean).join(' ');
  const date = t.startsAt ? tournamentDate(t.startsAt) + (ends ? ' — ' + ends : '') : 'Без даты';

  const rows: [string, ReactNode][] = [
    ['Дата начала', t.startsAt ? tournamentDate(t.startsAt) : 'Без даты'],
    ...(ends ? ([['Дата окончания', ends]] as [string, ReactNode][]) : []),
    ...(where ? ([['Место проведения', where]] as [string, ReactNode][]) : []),
    ...(t.format === 'groups' || t.format === 'group_playoff' ? ([['Игроков в группе', t.groupSize]] as [string, ReactNode][]) : []),
    ...(ages ? ([['Возраст', ages]] as [string, ReactNode][]) : []),
    ...(t.kind ? ([['Вид соревнования', t.kind.name]] as [string, ReactNode][]) : []),
    ...(t.regionQuota !== null ? ([['Квота региона', t.regionQuota]] as [string, ReactNode][]) : []),
    ...(t.participantLimit !== null ? ([['Предел участников', t.participantLimit]] as [string, ReactNode][]) : []),
    ...(t.sex ? ([['Пол', SEX_LABEL[t.sex]]] as [string, ReactNode][]) : []),
    ...(cutoff ? ([['Ценз по рейтингу', cutoff]] as [string, ReactNode][]) : []),
    ...(t.clubName ? ([['Клуб', t.clubName]] as [string, ReactNode][]) : []),
  ];

  return (
    <section className="w-full bg-white" data-testid="tournament-about">
      {/* Баннер: фото зала под шторкой, сверху вид и состояние, снизу название, даты и место. */}
      <div className="relative isolate flex h-72 w-full items-end overflow-hidden md:h-80" data-testid="tournament-banner">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={tournamentPhoto(t.id)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
        <span className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-t from-brand-950/90 via-brand-950/55 to-brand-950/10" />
        <div className="flex w-full flex-col gap-3 px-6 pt-6 pb-6 md:px-8">
          <div className="flex flex-wrap items-center gap-2">
            {/* Светлый значок вида на тёмной шторке пропадает — под ним белая подложка. */}
            {t.category && (
              <span className="inline-flex rounded-full bg-white">
                <KindBadge category={t.category} />
              </span>
            )}
            <Chip size="sm" variant="primary" color={STATUS_COLOR[t.status] ?? 'default'} data-testid="tournament-status">
              {STATUS_LABEL[t.status]}
            </Chip>
            {!t.isRating && (
              <Chip size="sm" variant="soft">
                Без рейтинга
              </Chip>
            )}
          </div>
          <h1 className="m-0 text-2xl leading-tight font-semibold text-white [overflow-wrap:anywhere] md:text-3xl">{t.name}</h1>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px] text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={16} /> {date}
            </span>
            {where && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin size={16} /> {where}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Отметка «Отменён»; сведений о публикации у турнира нет ✳ (30.11.2026, решение владельца продукта). */}
      {t.status === 'cancelled' && (
        <div className="border-b border-neutral-200 px-6 py-3">
          <PublicationBar t={t} before={<CancelledNote t={t} />} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 px-6 py-5 md:px-8 lg:grid-cols-4" data-testid="tournament-tiles">
        <Tile icon={<Network size={18} />} label="Система" value={FORMAT_LABEL[t.format] ?? t.format} testId="tournament-tile-format" />
        <Tile icon={<Trophy size={18} />} label="Матч" value={'до ' + t.gamesToWin + ' побед'} testId="tournament-tile-games" />
        <Tile
          icon={<UsersRound size={18} />}
          label="Участников"
          value={t.participantLimit !== null ? `${t.participants} из ${t.participantLimit}` : t.participants}
          testId="tournament-tile-participants"
        />
        <Tile icon={<Medal size={18} />} label="Уровень" value={LEVEL_LABEL[t.level]} testId="tournament-tile-level" />
      </div>

      {/* `m-0` — глобального сброса нет, у `dl`/`dd` браузерные отступы. */}
      <dl className="m-0 grid border-t border-neutral-200 text-[14px] lg:grid-cols-2" data-testid="tournament-facts">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-1 border-b border-neutral-200 px-6 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4 md:px-8" data-testid="tournament-fact">
            <dt className="text-neutral-500">{label}</dt>
            <dd className="m-0 min-w-0 whitespace-pre-line">{value}</dd>
          </div>
        ))}
      </dl>

      {t.description && (
        <div className="px-6 py-5 text-[14px] leading-relaxed whitespace-pre-line text-neutral-700 md:px-8" data-testid="tournament-description">
          {t.description}
        </div>
      )}
    </section>
  );
}
