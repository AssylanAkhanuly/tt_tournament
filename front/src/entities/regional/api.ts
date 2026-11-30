/* Председатель судейской коллегии региона ✳ (30.11.2026, роль 15; flows/15): транспорт и модель.
   Единственное место, где фронт ходит в `/api/regional/`. Что можно, решает сервер: у турнира — `editable`. */

import { request, send, str, strOrNull, type Raw } from '@/shared/lib/http';

type BriefTournament = { id: string; name: string; startsAt: string | null; status: string };
export type RegionAssignment = { tournament: BriefTournament; position: string; positionLabel: string };

export type RegionReferee = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  avatar: string | null;
  isActive: boolean;
  /** Категория по последнему принятому удостоверению; нет — ждёт подтверждения. */
  category: string | null;
  tournaments: number;
  asChief: number;
  /** Ближайшая должность: идущий турнир, потом предстоящий. */
  current: RegionAssignment | null;
  last: BriefTournament | null;
};

export type RegionCounts = { total: number; active: number; upcoming: number };
export type RegionReferees = { regions: string[]; region: string; referees: RegionReferee[]; counts: RegionCounts };

export type BrigadeMember = { id: string; name: string; avatar: string | null; position: string; positionLabel: string; ours: boolean };
export type RegionTournament = {
  id: string;
  name: string;
  level: string;
  status: string;
  city: string;
  startsAt: string | null;
  endsAt: string | null;
  /** Региональный старт своего региона до начала — наряд собирает председатель. */
  editable: boolean;
  brigade: BrigadeMember[];
};

const brief = (t: Raw): BriefTournament => ({ id: str(t.id), name: str(t.name), startsAt: strOrNull(t.starts_at), status: str(t.status) });

const referee = (r: Raw): RegionReferee => ({
  id: str(r.id),
  name: str(r.name),
  email: strOrNull(r.email),
  phone: strOrNull(r.phone),
  avatar: strOrNull(r.avatar),
  isActive: Boolean(r.is_active),
  category: strOrNull(r.category),
  tournaments: Number(r.tournaments),
  asChief: Number(r.as_chief),
  current: r.current ? { tournament: brief((r.current as Raw).tournament as Raw), position: str((r.current as Raw).position), positionLabel: str((r.current as Raw).position_label) } : null,
  last: r.last ? brief(r.last as Raw) : null,
});

const tournament = (t: Raw): RegionTournament => ({
  id: str(t.id),
  name: str(t.name),
  level: str(t.level),
  status: str(t.status),
  city: str(t.city),
  startsAt: strOrNull(t.starts_at),
  endsAt: strOrNull(t.ends_at),
  editable: Boolean(t.editable),
  brigade: ((t.brigade as Raw[]) ?? []).map((b) => ({
    id: str(b.id), name: str(b.name), avatar: strOrNull(b.avatar), position: str(b.position), positionLabel: str(b.position_label), ours: Boolean(b.ours),
  })),
});

const query = (region?: string | null) => (region ? '?region=' + encodeURIComponent(region) : '');

export async function fetchRegionReferees(region?: string | null): Promise<RegionReferees> {
  const d = await request<Raw>('/api/regional/' + query(region));
  return {
    regions: (d.regions as string[]) ?? [],
    region: str(d.region),
    referees: ((d.referees as Raw[]) ?? []).map(referee),
    counts: d.counts as RegionCounts,
  };
}

export async function fetchRegionTournaments(region?: string | null): Promise<{ regions: string[]; region: string; tournaments: RegionTournament[] }> {
  const d = await request<Raw>('/api/regional/tournaments/' + query(region));
  return { regions: (d.regions as string[]) ?? [], region: str(d.region), tournaments: ((d.tournaments as Raw[]) ?? []).map(tournament) };
}

export const addToBrigade = (tournamentId: string, userId: string, position: string) =>
  send<Raw>(`/api/regional/tournaments/${tournamentId}/referees/`, 'POST', { user_id: userId, position });

export const removeFromBrigade = (tournamentId: string, userId: string) =>
  send<void>(`/api/regional/tournaments/${tournamentId}/referees/${userId}/`, 'DELETE');
