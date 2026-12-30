'use client';

/* Сведения о турнире для кабинетов без правки — судья и старший тренер региона (`/referee/tournaments/<id>`,
   `/coach/tournaments/<id>/info`).

   ✳ (27.12.2026, решение владельца продукта: «баннер и просто список параметров») Сверху снимок, на нём название и
   состояние; ниже — один список «поле — значение». Плиток, рисунков и карточек сбоку нет. Снимок один — зал с
   соревнования федерации: прежний, свой у каждого турнира (`tournamentPhoto`), бывал портретом, и широкая полоса резала
   лица. Ничего не повторяется: даты и место — только в списке. Условие без ограничения в список не попадает.

   `action` — действие кабинета на баннере (у судьи — заявка), `extra` — его строки в списке. Строки «Заявку подаёт» нет
   ✳ (09.12.2026, просьба владельца продукта). */

import type { ReactNode } from 'react';

import { num2 } from '@/entities/rating/lib/format';
import { ageRange, DISCIPLINE_LABEL, DISCIPLINE_SIDES, FORMAT_LABEL, KindBadge, LEVEL_LABEL, placeLabel, SEX_LABEL, STATUS_LABEL, type TournamentSummary } from '@/entities/tournament';
import { CancelledNote } from '@/features/tournament-cancel';
import { PublicationBar } from '@/features/tournament-publication';
import { DIVISION_LABEL } from '@/shared/lib/divisions';

const BANNER = '/landing/hero/slide-hall.webp';

type Row = [string, ReactNode];

const dayMonth = (d: Date) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

/** «30 декабря 2026, среда», «28 — 30 декабря 2026», «31 декабря 2026 — 2 января 2027». */
function dates(t: TournamentSummary): string {
  const from = t.startsAt;
  if (!from) return 'Не назначены';
  const to = t.endsAt && t.endsAt !== from.toLocaleDateString('sv-SE') ? new Date(t.endsAt + 'T12:00') : null;
  if (!to) return dayMonth(from) + ' ' + from.getFullYear() + ', ' + from.toLocaleDateString('ru-RU', { weekday: 'long' });
  const year = from.getFullYear() === to.getFullYear();
  const start = year && from.getMonth() === to.getMonth() ? String(from.getDate()) : dayMonth(from) + (year ? '' : ' ' + from.getFullYear());
  return start + ' — ' + dayMonth(to) + ' ' + to.getFullYear();
}

export function TournamentOverview({ t, action, extra = [] }: { t: TournamentSummary; action?: ReactNode; extra?: Row[] }) {
  const place = [placeLabel(t), t.venue].filter(Boolean).join(', ');
  const ages = ageRange(t.ageMin, t.ageMax);
  const rating = [t.ratingMin !== null ? 'от ' + num2(t.ratingMin) : '', t.ratingMax !== null ? 'до ' + num2(t.ratingMax) : ''].filter(Boolean).join(' ');
  const groups = t.format === 'groups' || t.format === 'group_playoff';
  const rows = (
    [
      ['Даты', dates(t)],
      ['Место', place],
      ['Система проведения', (FORMAT_LABEL[t.format] ?? t.format) + (groups ? ', по ' + t.groupSize + ' в группе' : '')],
      ['Разряд', DISCIPLINE_LABEL[t.discipline]],
      [t.discipline === 'team' ? 'Встреча' : 'Матч', 'до ' + t.gamesToWin + ' побед'],
      ['Уровень', LEVEL_LABEL[t.level]],
      ['Вид соревнования', t.kind?.name],
      ['Команда', DIVISION_LABEL[t.division]],
      ['Рейтинговый', t.isRating ? 'Да' : 'Нет'],
      [DISCIPLINE_SIDES[t.discipline] === 'Спортсмены' ? 'Участников' : DISCIPLINE_SIDES[t.discipline], t.participantLimit !== null ? `${t.participants} из ${t.participantLimit}` : String(t.participants)],
      ['Пол', t.sex ? SEX_LABEL[t.sex] : null],
      ['Возраст', ages],
      ['Рейтинг', rating],
      ['Квота региона', t.regionQuota !== null ? String(t.regionQuota) : null],
      ['Клуб', t.clubName],
      ...extra,
      ['Описание', t.description?.trim()],
    ] as Row[]
  ).filter(([, value]) => !!value);

  return (
    <div className="flex w-full flex-col gap-3 p-3" data-testid="tournament-about">
      <header className="relative isolate flex min-h-[300px] items-end overflow-hidden rounded-3xl bg-sky-950 p-8 text-white max-md:min-h-[240px] max-md:p-5" data-testid="tournament-banner">
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из `public` */}
        <img src={BANNER} alt="" className="absolute inset-0 -z-10 size-full object-cover object-[50%_72%]" />
        <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,color-mix(in_srgb,var(--color-sky-950)_92%,transparent),color-mix(in_srgb,var(--color-sky-950)_35%,transparent)_60%,transparent)]" />
        <div className="flex w-full items-end justify-between gap-6 max-md:flex-col max-md:items-stretch max-md:gap-4">
          <div className="flex min-w-0 flex-col items-start gap-3">
            <span className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white px-3 py-1 text-[13px] font-semibold text-sky-950" data-testid="tournament-status">
                {STATUS_LABEL[t.status]}
              </span>
              {t.category && (
                <span className="inline-flex rounded-full bg-white">
                  <KindBadge category={t.category} />
                </span>
              )}
            </span>
            <h1 className="m-0 text-[40px] leading-[1.05] font-semibold tracking-tight text-white [overflow-wrap:anywhere] max-md:text-[28px]">{t.name}</h1>
          </div>
          {action}
        </div>
      </header>

      {/* Отметка «Отменён»; сведений о публикации у турнира нет ✳ (30.11.2026, решение владельца продукта). */}
      {t.status === 'cancelled' && (
        <div className="rounded-3xl glass px-8 py-3 max-md:px-5">
          <PublicationBar t={t} before={<CancelledNote t={t} />} />
        </div>
      )}

      {/* `m-0` — глобального сброса нет, у `dl`/`dd` браузерные отступы. */}
      <dl className="m-0 rounded-3xl glass px-8 py-2 max-md:px-5" data-testid="tournament-facts">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[220px_minmax(0,1fr)] gap-6 border-b border-neutral-200 py-3.5 text-[15px] last:border-b-0 max-md:grid-cols-[128px_minmax(0,1fr)] max-md:gap-4 max-md:text-[14px]" data-testid="tournament-fact">
            <dt className="text-neutral-600">{label}</dt>
            <dd className="m-0 min-w-0 font-medium whitespace-pre-line text-sky-950 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
