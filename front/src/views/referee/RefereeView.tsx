'use client';

/* Главная судьи ✳ (01.12.2026, решение владельца продукта: «как у спортсмена»). Календарь турниров вернулся отдельным
   разделом ✳ (08.12.2026, просьба владельца продукта: «календарь, чтобы подавать заявки») — `RefereeCalendarView`. */

import { useMyProfile, useSession } from '@/entities/session';
import { refereeTournamentHref, tournamentHref } from '@/entities/tournament';
import { RefereeHome } from '@/widgets/referee-home';
import { boardViews, TournamentBoard, useBoardView } from '@/widgets/tournament-board';

import { RefereeShell } from './RefereeShell';

export function RefereeView() {
  const { user } = useSession();
  const mine = useMyProfile();
  return (
    <RefereeShell active="Главная" bleed>
      <div className="h-full overflow-y-auto bg-neutral-100 md:bg-transparent">
        {user && <RefereeHome userId={user.id} name={user.name} avatar={mine.data?.avatar ?? null} tournamentHref={(id) => refereeTournamentHref(user.roles, id)} />}
      </div>
    </RefereeShell>
  );
}

/** «Календарь» судьи: турниры месяцем или таблицей; «Подробнее» — страница турнира с заявкой на судейство. */
export function RefereeCalendarView() {
  return (
    <RefereeShell active="Календарь" bleed sub={boardViews('/referee/calendar', useBoardView())}>
      <TournamentBoard detailsPath={(id) => tournamentHref('referee', id)} canCreate={false} />
    </RefereeShell>
  );
}
