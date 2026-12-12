'use client';

/* «Календарь» председателя ГСК ✳ (28.10.2026) — тот же раздел, что главная у
   администратора федерации: все турниры календарём и таблицей
   (`TournamentBoard`). «Новый турнир» председателю не показываем: заводить
   турниры сервер разрешает только `is_staff` и админам клуба. Сезоны
   Евразийской лиги — строками рядом с турнирами, как у администратора ✳
   (30.11.2026): открываются страницами `/gsk/league/…` (`GskLeagueViews`).

   Раздел только председателю: гостя уводим на вход. Права проверяет сервер. */

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { useSession } from '@/entities/session';
import { tournamentHref } from '@/entities/tournament';
import { RatingShell } from '@/views/rating';
import { leagueHrefs } from '@/widgets/league';
import { boardViews, TournamentBoard, useBoardView } from '@/widgets/tournament-board';

import { GSK_LEAGUE_BASE } from './GskLeagueViews';

const league = leagueHrefs(GSK_LEAGUE_BASE);

export function CalendarView() {
  const router = useRouter();
  const { loading, isGskChairman } = useSession();

  useEffect(() => {
    if (!loading && !isGskChairman) router.replace('/login?next=/gsk/calendar');
  }, [loading, isGskChairman, router]);

  return (
    <RatingShell active="Календарь" bleed sub={boardViews('/gsk/calendar', useBoardView())}>
      {isGskChairman && (
        <TournamentBoard
          detailsPath={(id) => tournamentHref('gsk', id)}
          leaguePath={(id) => league.season(id)}
          // «Новый турнир» — и председателю ГСК ✳ (03.11.2026, решение владельца продукта).
          canCreate
          // Черновики и публикация — только у ГСК и администратора ✳ (09.12.2026, решение владельца продукта).
          publish
          publishedOnly={false}
        />
      )}
    </RatingShell>
  );
}
