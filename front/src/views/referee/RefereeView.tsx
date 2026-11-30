'use client';

/* Главная судьи ✳ (01.12.2026, решение владельца продукта: «как у спортсмена», календаря у судьи нет). */

import { useMyProfile, useSession } from '@/entities/session';
import { tournamentHref } from '@/entities/tournament';
import { RefereeHome } from '@/widgets/referee-home';

import { RefereeShell } from './RefereeShell';

export function RefereeView() {
  const { user } = useSession();
  const mine = useMyProfile();
  return (
    <RefereeShell active="Главная" bleed>
      <div className="min-h-full bg-neutral-100">
        {user && <RefereeHome userId={user.id} name={user.name} avatar={mine.data?.avatar ?? null} tournamentHref={(id) => tournamentHref('referee', id)} />}
      </div>
    </RefereeShell>
  );
}
