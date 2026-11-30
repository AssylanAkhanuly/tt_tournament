/* Организация: руководитель и тренеры клуба ✳ (30.11.2026, роли 23–24; flows/23, flows/24): транспорт и
   модель. Единственное место, где фронт ходит в `/api/organization/`. Заявка команды и её состав — ручки
   Лиги (`entities/league`). */

import { request, send, str, strOrNull, type Raw } from '@/shared/lib/http';

export type OrgTeam = {
  id: string;
  name: string;
  status: string;
  seasonId: string;
  seasonName: string;
  seasonClosed: boolean;
  divisionName: string;
  gender: 'm' | 'f';
  membersCount: number;
  coaches: string[];
};

export type StaffKind = 'club_admin' | 'club_coach' | 'club_head_coach';
export const STAFF_KINDS: { id: StaffKind; label: string }[] = [
  { id: 'club_admin', label: 'Администратор клуба' },
  { id: 'club_coach', label: 'Тренер клуба' },
  { id: 'club_head_coach', label: 'Главный тренер клуба' },
];

export type StaffMember = {
  roleId: string;
  kind: StaffKind;
  label: string;
  user: { id: string; name: string; email: string | null; phone: string | null; avatar: string | null; isActive: boolean };
  /** Команды тренера клуба; у остальных — null (главный тренер видит все). */
  teams: { id: string; name: string }[] | null;
  grantedBy: string;
  grantedAt: string | null;
  self: boolean;
};

export type QueueItem = { kind: 'season_not_applied'; seasonId: string; seasonName: string; until: string | null };

export type Organization = {
  clubs: { id: string; name: string }[];
  club: { id: string; name: string; description: string; photo: string | null };
  counts: { teams: number; accepted: number; athletes: number; staff: number };
  queue: QueueItem[];
  teams: OrgTeam[];
  staff: StaffMember[];
};

const team = (t: Raw): OrgTeam => ({
  id: str(t.id),
  name: str(t.name),
  status: str(t.status),
  seasonId: str(t.season_id),
  seasonName: str(t.season_name),
  seasonClosed: Boolean(t.season_closed),
  divisionName: str(t.division_name),
  gender: t.gender === 'f' ? 'f' : 'm',
  membersCount: Number(t.members_count),
  coaches: (t.coaches as string[]) ?? [],
});

const staff = (s: Raw): StaffMember => {
  const u = s.user as Raw;
  return {
    roleId: str(s.role_id),
    kind: s.kind as StaffKind,
    label: str(s.label),
    user: { id: str(u.id), name: str(u.name), email: strOrNull(u.email), phone: strOrNull(u.phone), avatar: strOrNull(u.avatar), isActive: Boolean(u.is_active) },
    teams: s.teams ? (s.teams as Raw[]).map((t) => ({ id: str(t.id), name: str(t.name) })) : null,
    grantedBy: str(s.granted_by),
    grantedAt: strOrNull(s.granted_at),
    self: Boolean(s.self),
  };
};

const organization = (d: Raw): Organization => ({
  clubs: ((d.clubs as Raw[]) ?? []).map((c) => ({ id: str(c.id), name: str(c.name) })),
  club: { id: str((d.club as Raw).id), name: str((d.club as Raw).name), description: str((d.club as Raw).description), photo: strOrNull((d.club as Raw).photo) },
  counts: d.counts as Organization['counts'],
  queue: ((d.queue as Raw[]) ?? []).map((q) => ({ kind: 'season_not_applied', seasonId: str(q.season_id), seasonName: str(q.season_name), until: strOrNull(q.until) })),
  teams: ((d.teams as Raw[]) ?? []).map(team),
  staff: ((d.staff as Raw[]) ?? []).map(staff),
});

export const fetchOrganization = async (club?: string | null) =>
  organization(await request<Raw>('/api/organization/' + (club ? '?club=' + encodeURIComponent(club) : '')));

export const grantStaff = async (clubId: string, input: { contact: string; kind: StaffKind; teamIds: string[] }) =>
  organization(await send<Raw>(`/api/organization/${clubId}/staff/`, 'POST', { contact: input.contact, kind: input.kind, team_ids: input.teamIds }));

export const updateCoachTeams = async (clubId: string, roleId: string, teamIds: string[]) =>
  organization(await send<Raw>(`/api/organization/${clubId}/staff/${roleId}/`, 'PATCH', { team_ids: teamIds }));

export const revokeStaff = (clubId: string, roleId: string) => send<void>(`/api/organization/${clubId}/staff/${roleId}/`, 'DELETE');

// ── Тренер клуба ─────────────────────────────────────────────────────

export type CoachTeam = OrgTeam & { clubName: string; nextTour: { number: number; city: string; startsOn: string | null } | null };
export type SquadPlayer = { id: string; name: string; avatar: string | null; birthYear: number | null; region: string; sex: string; rating: number | null };

const coachTeam = (t: Raw): CoachTeam => ({
  ...team({ ...t, coaches: [] }),
  clubName: str(t.club_name),
  nextTour: t.next_tour ? { number: Number((t.next_tour as Raw).number), city: str((t.next_tour as Raw).city), startsOn: strOrNull((t.next_tour as Raw).starts_on) } : null,
});

export const fetchCoachTeams = async () => ((await request<Raw>('/api/organization/coach/')).teams as Raw[]).map(coachTeam);

export async function fetchCoachTeam(id: string): Promise<CoachTeam & { members: SquadPlayer[] }> {
  const d = await request<Raw>(`/api/organization/coach/teams/${id}/`);
  return {
    ...coachTeam(d),
    members: ((d.members as Raw[]) ?? []).map((m) => ({
      id: str(m.id), name: str(m.name), avatar: strOrNull(m.avatar), birthYear: m.birth_year === null ? null : Number(m.birth_year),
      region: str(m.region), sex: str(m.sex), rating: m.rating === null || m.rating === undefined ? null : Number(m.rating),
    })),
  };
}
