'use client';

/* Главная судьи ✳ (01.12.2026, решение владельца продукта: «как у спортсмена»). Календарь турниров вернулся отдельным
   разделом ✳ (08.12.2026, просьба владельца продукта: «календарь, чтобы подавать заявки») — `RefereeCalendarView`. */

import { useMyProfile, useSession } from '@/entities/session';
import { positionsAt, refereeTournamentHref } from '@/entities/tournament';
import { RefereeHome } from '@/widgets/referee-home';
import { boardViews, TournamentBoard, useBoardView } from '@/widgets/tournament-board';

import { RefereeShell } from './RefereeShell';

export function RefereeView() {
  const { user } = useSession();
  const mine = useMyProfile();
  return (
    <RefereeShell active="Главная" bleed>
      <div className="h-full overflow-y-auto ">
        {user && <RefereeHome userId={user.id} name={user.name} avatar={mine.data?.avatar ?? null} tournamentHref={(id) => refereeTournamentHref(user.roles, id)} />}
      </div>
    </RefereeShell>
  );
}

/** «Календарь» судьи: турниры месяцем или таблицей; «Подробнее» — турнир: работа своей должности
 *  или, без неё, сведения и заявка на судейство ✳ 27.12.2026. */
export function RefereeCalendarView() {
  const roles = useSession().user?.roles ?? [];
  return (
    <RefereeShell active="Календарь" bleed sub={boardViews('/referee/calendar', useBoardView())}>
      <TournamentBoard detailsPath={(id) => refereeTournamentHref(roles, id)} leaguePath={() => '/referee/league'} badges={(id) => positionsAt(roles, id)} canCreate={false} />
    </RefereeShell>
  );
}
