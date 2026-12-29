'use client';

/* Кабинет администратора клуба ✳ (19.11.2026, роль 13; LEAGUE.md «Заявка команды»). Раздел «Команды» — команды клуба в
   Евразийской лиге: строка ведёт на страницу команды ✳ 29.12.2026 — ту же, что у представителя команды
   (`widgets/league/team`): заявка, туры, доступ тренеру. */

import { Spinner } from '@heroui/react';
import { useRouter } from 'next/navigation';

import { fetchMyLeague, useLoad } from '@/entities/league';
import { ApplyTeamDialog } from '@/features/league-application';
import { TeamsBoard, useTeamPage, type TeamSection } from '@/widgets/league';

import { ClubShell } from './ClubShell';

const BASE = '/club/teams';

export function ClubView() {
  const router = useRouter();
  const my = useLoad(fetchMyLeague, 'my');
  const open = (id: string) => router.push(`${BASE}/${id}/application`);
  return (
    <ClubShell active="Команды">
      {my.error ? (
        <p className="p-6 text-[13px] text-red-600">{my.error}</p>
      ) : !my.data ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <TeamsBoard my={my.data} onOpen={open} actions={<ApplyTeamDialog my={my.data} onCreated={open} />} />
      )}
    </ClubShell>
  );
}

export function ClubTeamView({ id, section }: { id: string; section: TeamSection }) {
  const page = useTeamPage({ id, section, base: BASE, home: '/club' });
  return (
    <ClubShell active="Команды" page={page}>
      {page.body}
    </ClubShell>
  );
}
