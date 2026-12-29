'use client';

/* Страница команды ✳ (29.12.2026): «Заявка · Туры · Доступ» — одна на кабинет представителя (`/team`) и администратора клуба
   (`/club/teams`); части заявки — видами вкладки, как «Список · День» у расписания тура (`?view=`); оболочку кладёт кабинет, адреса строятся от `base`. */

import { Spinner } from '@heroui/react';
import { useRouter, useSearchParams } from 'next/navigation';

import { fetchTeamCard, useLoad } from '@/entities/league';

import type { LeaguePage } from '../useLeaguePages';
import { TeamAccess } from './TeamAccess';
import { TeamApplication } from './TeamApplication';
import { TeamTours } from './TeamTours';
import { TEAM_VIEWS } from './teamViews';

export type TeamSection = 'application' | 'tours' | 'access';
export const TEAM_SECTIONS: { id: TeamSection; label: string }[] = [
  { id: 'application', label: 'Заявка' },
  { id: 'tours', label: 'Туры' },
  { id: 'access', label: 'Доступ' },
];

export function useTeamPage({ id, section, base, home }: { id: string; section: TeamSection; base: string; home: string }): LeaguePage {
  const router = useRouter();
  const team = useLoad(() => fetchTeamCard(id), id);
  const t = team.data;
  // Взнос видит не каждый: тренеру его не отдаёт сервер.
  const views = TEAM_VIEWS.filter((v) => v.id !== 'payment' || !!t?.payment);
  const asked = useSearchParams().get('view');
  const view = views.find((v) => v.id === asked)?.id ?? 'info';
  return {
    title: t?.name ?? '',
    sections: TEAM_SECTIONS.map((s) => ({ label: s.label, href: `${base}/${id}/${s.id}` })),
    section: TEAM_SECTIONS.find((s) => s.id === section)!.label,
    sub: section === 'application' && t ? views.map((v) => ({ label: v.label, href: `${base}/${id}/application${v.id === 'info' ? '' : '?view=' + v.id}`, active: v.id === view, icon: <v.icon size={18} /> })) : undefined,
    home,
    body: team.error ? (
      <p className="p-6 text-[13px] text-red-600" data-testid="team-page-error">
        {team.error}
      </p>
    ) : !t ? (
      <Spinner className="m-auto self-center" />
    ) : section === 'tours' ? (
      // Таблица — во всю область, как «Команды» и «Расписание»: прокручивает сама.
      <TeamTours team={t} onChanged={team.reload} />
    ) : (
      // Рамка кабинета (`bleed`) не прокручивается — прокручивает первый ребёнок, во всю ширину.
      <div className="min-h-0 w-full flex-1 overflow-y-auto" data-testid="team-page">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 pb-10">
          {section === 'application' ? (
            <TeamApplication title={t.name} team={t} view={view} onChanged={team.reload} onGone={() => router.push(home)} />
          ) : (
            <TeamAccess team={t} onChanged={team.reload} />
          )}
        </div>
      </div>
    ),
  };
}
