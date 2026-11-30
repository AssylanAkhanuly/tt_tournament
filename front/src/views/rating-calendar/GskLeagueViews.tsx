'use client';

/* Евразийская лига в кабинете председателя ГСК ✳ (30.11.2026, LEAGUE.md «Лига
   у председателя ГСК»): председатель вносит счёт, ведёт туры, судей и
   закрывает сезон, а раздела у него не было — Лига открывалась только у
   администратора федерации. Сезоны стоят в его «Календаре» рядом с
   турнирами (`CalendarView`, как у администратора — решение владельца
   продукта 19.11.2026: не отдельной вкладкой), страницы — те же, что у
   администратора (`widgets/league/useLeaguePages`), под `/gsk/league/…`;
   оболочка — его кабинета (`RatingShell`). Не председателя уводим на вход;
   права проверяет сервер. */

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

import { useSession } from '@/entities/session';
import { RatingShell } from '@/views/rating';
import {
  useDivisionPage,
  useSeasonPage,
  useTourPage,
  type DivisionSection,
  type LeaguePage,
  type SeasonSection,
  type TourScheduleView,
  type TourSection,
} from '@/widgets/league';

export const GSK_LEAGUE_BASE = '/gsk/league';

function Page({ page }: { page: LeaguePage }) {
  const router = useRouter();
  const path = usePathname() || GSK_LEAGUE_BASE;
  const { loading, isGskChairman } = useSession();
  useEffect(() => {
    if (!loading && !isGskChairman) router.replace('/login?next=' + encodeURIComponent(path));
  }, [loading, isGskChairman, router, path]);
  return (
    <RatingShell
      active="Календарь"
      title={page.title}
      sections={page.sections}
      section={page.section}
      sub={page.sub}
      home={page.home ?? '/gsk/calendar'}
      bleed
    >
      {isGskChairman && page.body}
    </RatingShell>
  );
}

export function GskSeasonView({ id, section }: { id: string; section: SeasonSection }) {
  return <Page page={useSeasonPage({ id, section, base: GSK_LEAGUE_BASE })} />;
}

export function GskDivisionView({ id, section }: { id: string; section: DivisionSection }) {
  return <Page page={useDivisionPage({ id, section, base: GSK_LEAGUE_BASE })} />;
}

export function GskTourView({ id, section }: { id: string; section: TourSection }) {
  const view: TourScheduleView = useSearchParams().get('view') === 'day' ? 'day' : 'list';
  return <Page page={useTourPage({ id, section, base: GSK_LEAGUE_BASE, view })} />;
}
