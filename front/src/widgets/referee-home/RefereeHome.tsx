'use client';

/* Главная судьи ✳ (01.12.2026, решение владельца продукта: «как у спортсмена»; календаря у судьи больше нет).

   - Приветствие с фото и именем.
   - Тёмная карточка «Сезон судьи»: кольцо — доля отсуженных турниров из назначенных, рядом — турниры, матчи
     за столом, турниры главным судьёй (`useRefereeProfile`).
   - Плитки: «Рейтинг судей», «Профиль» ✳ (08.12.2026: «Документы» сняты; экрана «Мой стол» нет — его матч здесь).
   - «Мой стол» — текущий матч стола (`fetchMyTable`): фото турнира баннером, время, стол, пара с фото, кнопка
     «Старт матча» (начинает матч и открывает табло) / «Продолжить счёт».
   - Ближайшее назначение — большой фотокарточкой с должностью; ниже лентами — «Приём заявок судей» (турниры,
     где приём открыт, flows/00 Э0.9) и остальные назначения. HeroUI + Tailwind. */

import { Spinner } from '@heroui/react';
import { Award, Gavel, MapPin, Table2, Trophy, UserRound } from 'lucide-react';
import Link from 'next/link';

import { fetchMyTable, tournamentPhoto, useRefereeProfile, useTournaments, type RefereeHistoryRow } from '@/entities/tournament';
import { useLoad } from '@/shared/lib/useLoad';
import { dateText, Fig, Greeting, PhotoStrip, SeasonCard, SectionHead, Tile } from '@/shared/ui/HomeKit';

import { currentMatch, TableMatch } from './MyTable';

const day = (v: string | null) => (v ? new Date(v + (v.length === 10 ? 'T00:00' : '')) : null);
function Assignment({ h, href }: { h: RefereeHistoryRow; href: string }) {
  const t = h.tournament;
  return (
    <Link href={href} className="relative block overflow-hidden rounded-[24px] bg-sky-900" data-testid="home-assignment">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={tournamentPhoto(t.id)} alt="" className="aspect-[16/10] w-full object-cover" />
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-sky-950/80 via-sky-950/15 to-transparent" />
      <span className="absolute top-3 left-3 rounded-full bg-white/85 px-2.5 py-1 text-[11.5px] font-medium text-neutral-800 backdrop-blur">{h.positionLabel}</span>
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-white">
        <span className="min-w-0">
          <span className="block truncate text-[17px] font-semibold">{t.name}</span>
          <span className="flex items-center gap-1 text-[12.5px] text-white/80">
            <MapPin size={13} /> {t.city || 'Место уточняется'}
          </span>
        </span>
        <span className="shrink-0 text-[15px] font-semibold">{dateText(day(t.startsAt))}</span>
      </span>
    </Link>
  );
}

export function RefereeHome({ userId, name, avatar, tournamentHref }: { userId: string; name: string; avatar: string | null; tournamentHref: (id: string) => string }) {
  const profile = useRefereeProfile(userId);
  const table = useLoad(fetchMyTable, 'my-table');
  const all = useTournaments();
  const p = profile.data;
  const done = p ? p.history.filter((h) => h.tournament.status === 'finished').length : 0;
  const share = p && p.history.length ? done / p.history.length : null;
  const today = new Date(new Date().toDateString());
  const ahead = (p?.history ?? [])
    .filter((h) => h.tournament.status !== 'finished' && h.tournament.status !== 'cancelled')
    .sort((a, b) => (a.tournament.startsAt ?? '9').localeCompare(b.tournament.startsAt ?? '9'));
  const m = table.data ? currentMatch(table.data) : undefined;
  const featured = ahead.find((h) => h.tournament.id !== m?.tournament.id) ?? null;
  const mine = new Set((p?.history ?? []).map((h) => h.tournament.id));
  const intake = (all.data ?? []).filter((t) => t.refereeRecruitment.active && !mine.has(t.id) && (!t.startsAt || t.startsAt >= today));
  // Две должности на одном турнире — одна карточка с обеими ✳ 27.12.2026.
  const rest = ahead
    .filter((h, i) => h.tournament.id !== featured?.tournament.id && ahead.findIndex((x) => x.tournament.id === h.tournament.id) === i)
    .map((h) => ({ ...h, positionLabel: ahead.filter((x) => x.tournament.id === h.tournament.id).map((x) => x.positionLabel).join(', ') }));

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-5 px-5 py-5 max-md:px-4" data-testid="referee-home">
      <Greeting name={name} avatar={avatar} />

      <SeasonCard title="Сезон судьи" share={share} shareLabel="отсужено" testId="home-referee-season">
        <Fig icon={<Award size={16} />} value={p?.tournaments ?? '—'} label="Турниров" />
        <Fig icon={<Table2 size={16} />} value={p?.matches ?? '—'} label="Матчей за столом" />
        <Fig icon={<Gavel size={16} />} value={p?.asChief ?? '—'} label="Главным судьёй" />
      </SeasonCard>

      <nav className="grid grid-cols-2 gap-2" aria-label="Быстрые переходы">
        <Tile href="/referee/rating" icon={<Trophy size={20} />} label="Рейтинг судей" />
        <Tile href="/referee/profile" icon={<UserRound size={20} />} label="Профиль" />
      </nav>

      {m && <TableMatch m={m} />}

      {!p ? <Spinner className="m-auto self-center" /> : featured ? <Assignment h={featured} href={tournamentHref(featured.tournament.id)} /> : null}

      {intake.length > 0 && (
        <section className="flex flex-col gap-3" data-testid="home-intake">
          <SectionHead title="Приём заявок судей" />
          <PhotoStrip
            items={intake.map((t) => ({ id: t.id, href: tournamentHref(t.id), photo: tournamentPhoto(t.id), title: t.name, sub: dateText(t.startsAt), badge: 'Приём открыт' }))}
          />
        </section>
      )}

      {rest.length > 0 && (
        <section className="flex flex-col gap-3" data-testid="home-assignments">
          <SectionHead title="Мои назначения" />
          <PhotoStrip
            items={rest.map((h) => ({ id: h.tournament.id, href: tournamentHref(h.tournament.id), photo: tournamentPhoto(h.tournament.id), title: h.tournament.name, sub: dateText(day(h.tournament.startsAt)), badge: h.positionLabel }))}
          />
        </section>
      )}
    </div>
  );
}
