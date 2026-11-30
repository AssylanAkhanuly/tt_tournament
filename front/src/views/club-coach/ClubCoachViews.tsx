'use client';

/* Кабинет тренера клуба ✳ (30.11.2026, роль 24 — тренер и главный тренер клуба; flows/24 Э24.1, Э24.3):
   `/club-coach`, десктоп и телефон.

   - «Мои команды» (Э24.1) — команды, к которым тренера допустил руководитель клуба (главному тренеру —
     все команды клуба): лига, ближайший тур, игроков, заявка; строка — состав;
   - команда — состав на сезон на чтение (часть Э24.2: год рождения, регион, рейтинг);
   - игрок (Э24.3) — профиль по рейтинговой карточке на чтение, «Следующий / предыдущий» по составу.
   Чего нет: состава на тур и «Передать на подачу» — в модели Лиги нет состава тура и окна состава (LEAGUE.md,
   QUESTIONS 22.1); взноса и медицинского допуска игрока Лиги — их нет в системе. ACCESS.md «Чего ещё нет». */

import { Spinner } from '@heroui/react';
import { ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';

import { GENDER_LABEL, type TeamStatus } from '@/entities/league';
import { fetchCoachTeam, fetchCoachTeams, type CoachTeam, type SquadPlayer } from '@/entities/organization';
import { num2, useRatingCard } from '@/entities/rating';
import { ROLE_CLUB_COACH, ROLE_CLUB_HEAD_COACH, useSession } from '@/entities/session';
import { EmptyBox, useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { HeroLink } from '@/shared/ui/HeroLink';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import { TeamStatusChip } from '@/widgets/league';
import { PlayerProfileView } from '@/widgets/national';

const BASE = '/club-coach';

const NAV: RoleNavItem[] = [{ label: 'Мои команды', href: BASE, icon: <Users size={16} /> }];

function CoachShell({ back, title, children }: { back?: { label: string; onPress: () => void }; title?: string; children: ReactNode }) {
  const { hasRole } = useSession();
  return (
    <RoleShell
      kind={[ROLE_CLUB_COACH, ROLE_CLUB_HEAD_COACH]}
      title={hasRole(ROLE_CLUB_HEAD_COACH) ? 'Главный тренер клуба' : 'Тренер клуба'}
      nav={NAV}
      active="Мои команды"
      home={BASE}
      back={back}
      pageTitle={title}
      bleed
    >
      {children}
    </RoleShell>
  );
}

const day = (iso: string | null) => (iso ? new Date(iso + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : 'дата не назначена');

const TEAM_COLUMNS: DataColumn<CoachTeam>[] = [
  {
    id: 'name',
    label: 'Команда',
    rowHeader: true,
    sortValue: (t) => t.name,
    render: (t) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{t.name}</span>
        <span className="truncate text-[12px] text-neutral-500">{t.clubName}</span>
      </span>
    ),
  },
  { id: 'league', label: 'Лига', sortValue: (t) => t.divisionName, render: (t) => t.divisionName + ' · ' + GENDER_LABEL[t.gender].toLowerCase() + ' · ' + t.seasonName },
  {
    id: 'tour',
    label: 'Ближайший тур',
    sortValue: (t) => t.nextTour?.startsOn ?? null,
    render: (t) => (t.nextTour ? <span data-testid="coach-team-tour">{t.nextTour.number}-й тур · {t.nextTour.city || 'город не назначен'} · {day(t.nextTour.startsOn)}</span> : '—'),
  },
  { id: 'members', label: 'Игроков', align: 'right', sortValue: (t) => t.membersCount, render: (t) => t.membersCount },
  { id: 'status', label: 'Заявка', sortValue: (t) => t.status, render: (t) => <TeamStatusChip status={t.status as TeamStatus} /> },
];
const TEAM_PHONE = [TEAM_COLUMNS[0], TEAM_COLUMNS[2]];

export function ClubCoachView() {
  const router = useRouter();
  const narrow = useNarrow();
  const teams = useLoad(fetchCoachTeams, 'mine');
  return (
    <CoachShell>
      <DataTable
        ariaLabel="Мои команды"
        testId="coach-teams"
        rows={teams.data ?? []}
        columns={narrow ? TEAM_PHONE : TEAM_COLUMNS}
        getId={(t) => t.id}
        loading={!teams.data && !teams.error}
        error={teams.error}
        empty="Руководитель организации ещё не дал вам доступ к командам"
        onRowAction={(t) => router.push(BASE + '/teams/' + t.id)}
        rowProps={(t) => ({ 'data-testid': 'coach-team', 'data-name': t.name })}
      />
    </CoachShell>
  );
}

const SQUAD_COLUMNS: DataColumn<SquadPlayer>[] = [
  {
    id: 'name',
    label: 'Игрок',
    rowHeader: true,
    sortValue: (p) => p.name,
    render: (p) => (
      <span className="flex items-center gap-3">
        <PersonAvatar name={p.name} src={p.avatar} id={p.id} sex={p.sex === 'f' ? 'f' : 'm'} />
        {p.name}
      </span>
    ),
  },
  { id: 'year', label: 'Год рождения', sortValue: (p) => p.birthYear, render: (p) => p.birthYear ?? '—' },
  { id: 'region', label: 'Регион', sortValue: (p) => p.region, render: (p) => p.region || '—' },
  { id: 'rating', label: 'Рейтинг', align: 'right', descFirst: true, sortValue: (p) => p.rating, render: (p) => (p.rating === null ? '—' : num2(p.rating)) },
];
const SQUAD_PHONE = [SQUAD_COLUMNS[0], SQUAD_COLUMNS[3]];

export function ClubCoachTeamView({ id }: { id: string }) {
  const router = useRouter();
  const narrow = useNarrow();
  const team = useLoad(() => fetchCoachTeam(id), id);
  return (
    <CoachShell back={{ label: 'Мои команды', onPress: () => router.push(BASE) }} title={team.data?.name ?? ''}>
      {team.error ? (
        <div className="p-6"><EmptyBox title="Команда недоступна" text={team.error} /></div>
      ) : (
        <DataTable
          ariaLabel="Состав команды"
          testId="coach-squad"
          rows={team.data?.members ?? []}
          columns={narrow ? SQUAD_PHONE : SQUAD_COLUMNS}
          getId={(p) => p.id}
          loading={!team.data}
          defaultSort={{ column: 'rating', direction: 'descending' }}
          empty="В составе пока никого"
          onRowAction={(p) => router.push(BASE + '/players/' + p.id + '?team=' + id)}
          rowProps={(p) => ({ 'data-testid': 'coach-player', 'data-name': p.name })}
        />
      )}
    </CoachShell>
  );
}

export function ClubCoachPlayerView({ id }: { id: string }) {
  const router = useRouter();
  const teamId = useSearchParams().get('team');
  const card = useRatingCard(id);
  const team = useLoad(() => (teamId ? fetchCoachTeam(teamId) : Promise.resolve(null)), teamId ?? '');
  // Соседи — по составу, как в таблице команды: по убыванию рейтинга.
  const squad = [...(team.data?.members ?? [])].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
  const at = squad.findIndex((p) => p.id === id);
  const near = (p: SquadPlayer | undefined) => (p ? BASE + '/players/' + p.id + '?team=' + teamId : null);
  const prev = at > 0 ? near(squad[at - 1]) : null;
  const next = at >= 0 && at < squad.length - 1 ? near(squad[at + 1]) : null;
  const actions = (prev || next) && (
    <span className="flex gap-2">
      {prev && <HeroLink href={prev} icon={<ChevronLeft size={16} />} testId="coach-player-prev">Предыдущий</HeroLink>}
      {next && <HeroLink href={next} icon={<ChevronRight size={16} />} testId="coach-player-next">Следующий</HeroLink>}
    </span>
  );
  return (
    <CoachShell
      back={{ label: team.data?.name ?? 'Мои команды', onPress: () => router.push(teamId ? BASE + '/teams/' + teamId : BASE) }}
      title={team.data?.name ?? ''}
    >
      <PlayerProfileView userId={id} card={card} actions={actions || undefined} fallback={<div className="p-6"><EmptyBox title="Карточки нет" text="У игрока нет рейтинговой карточки" /></div>} />
    </CoachShell>
  );
}
