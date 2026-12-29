'use client';

/* Кабинет команды ЕЛНТ ✳ (29.12.2026, LEAGUE.md «Представитель и тренер»): представитель и тренер с доступом. «Команды» →
   страница команды («Заявка · Туры · Доступ»), «Расписание» — встречи своих команд. */

import { CalendarClock, Users } from 'lucide-react';
import { Spinner } from '@heroui/react';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';

import { fetchMyLeague, useLoad, type MyLeague } from '@/entities/league';
import { ROLE_TEAM_COACH, ROLE_TEAM_OWNER, useSession } from '@/entities/session';
import { ApplyTeamDialog } from '@/features/league-application';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import { ParticipantSchedule, TeamsBoard, useTeamPage, type LeaguePage, type TeamSection } from '@/widgets/league';

const BASE = '/team';
/** Меню кабинета команды — ещё и для «Меню» и «Добавить роль» без памяти (`views/menu/shells.tsx`). */
export const TEAM_NAV: RoleNavItem[] = [
  { label: 'Команды', href: BASE, icon: <Users size={16} /> },
  { label: 'Расписание', href: BASE + '/schedule', icon: <CalendarClock size={16} /> },
];

function TeamShell({ active, page, children }: { active: string; page?: LeaguePage; children: ReactNode }) {
  const { hasRole } = useSession();
  return (
    <RoleShell
      kind={[ROLE_TEAM_OWNER, ROLE_TEAM_COACH]}
      title={hasRole(ROLE_TEAM_OWNER) ? 'Представитель команды' : 'Тренер команды'}
      nav={TEAM_NAV}
      active={active}
      home={BASE}
      pageTitle={page?.title}
      sections={page?.sections}
      section={page?.section}
      sub={page?.sub}
      bleed
    >
      {children}
    </RoleShell>
  );
}

function Mine({ children }: { children: (my: MyLeague) => ReactNode }) {
  const my = useLoad(fetchMyLeague, 'my');
  if (my.error) return <p className="p-6 text-[13px] text-red-600">{my.error}</p>;
  return my.data ? <>{children(my.data)}</> : <Spinner className="m-auto self-center" />;
}

export function TeamsView() {
  const router = useRouter();
  const { hasRole } = useSession();
  const open = (id: string) => router.push(`${BASE}/${id}/application`);
  return (
    <TeamShell active="Команды">
      <Mine>{(my) => <TeamsBoard my={my} onOpen={open} actions={hasRole(ROLE_TEAM_OWNER) ? <ApplyTeamDialog my={my} independent onCreated={open} /> : undefined} />}</Mine>
    </TeamShell>
  );
}

export const TeamScheduleView = () => (
  <TeamShell active="Расписание">
    <Mine>{(my) => <ParticipantSchedule matches={my.matches} testId="team-schedule" empty="Расписания пока нет" />}</Mine>
  </TeamShell>
);

export function TeamView({ id, section }: { id: string; section: TeamSection }) {
  const page = useTeamPage({ id, section, base: BASE, home: BASE });
  return (
    <TeamShell active="Команды" page={page}>
      {page.body}
    </TeamShell>
  );
}
