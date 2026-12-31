import { randomUUID } from 'node:crypto';

import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { auditEntry, clubsClubadmin, clubsCoachteam, usersRole } from '../db/schema';
import { localToday } from '../http/drf';
import * as league from '../league/routes';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { as, club, LEAGUE_TABLES, ratingCard } from '../testing/league';
import { scopeFor } from '../users/grants';
import * as r from './routes';

/* Руководитель и тренер клуба ✳ (30.11.2026, роли 23–24; flows/23 Э23.1–Э23.3, flows/24 Э24.1–Э24.2):
   руководитель видит свою организацию, заявляет команды, выдаёт и снимает доступ сотрудникам своего
   клуба; тренер видит только команды, к которым допущен, главный тренер — все команды клуба. */

withTestDatabase([...LEAGUE_TABLES, 'clubs_coachteam', 'audit_entry']);

const plusDays = (n: number) => new Date(Date.parse(`${localToday()}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

async function clubRole(userId: string, kind: string, clubId: string) {
  const [role] = await db().insert(usersRole).values({
    id: randomUUID(), userId, kind, scope: 'club', scopeId: clubId, region: '', ageGroup: '', grantedById: null, createdAt: new Date().toISOString(),
  }).returning();
  return role;
}

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const chairman = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const head = await makeUser({ name: 'Руководитель', email: 'head@club.kz' });
  const own = await club('Клуб Шымкент');
  const other = await club('Чужой клуб');
  await clubRole(head.id, 'club_head', own.id);
  const coach = await makeUser({ name: 'Тренер Иванов', email: 'coach@club.kz', phone: '+77011112233' });
  const admin = await makeUser({ name: 'Админ Петров', email: 'admin@club.kz' });
  const api = as(chairman.id);
  const season = (await api.post(league.seasonCreateRoute, { year: 2026, name: 'Сезон 2026', registration_until: plusDays(10) })).data;
  const division = (await api.post(league.divisionCreateRoute, { season_id: season.id, gender: 'm', name: 'Суперлига', level: 1 })).data;
  const teamA = (await api.post(league.divisionTeamsRoute, { club_id: own.id, name: 'Шымкент-1' }, division.id)).data;
  const teamB = (await api.post(league.divisionTeamsRoute, { club_id: own.id, name: 'Шымкент-2' }, division.id)).data;
  const foreignTeam = (await api.post(league.divisionTeamsRoute, { club_id: other.id, name: 'Чужие' }, division.id)).data;
  const player = await makeUser({ name: 'Игрок Ахметов' });
  await ratingCard(player.id, { sex: 'm', birthYear: 2005, value: '42.50' });
  expect((await api.post(league.teamMembersRoute, { user_id: player.id }, teamA.id)).status).toBe(201);
  return { chairman, head, own, other, coach, admin, division: division.id as string, teamA: teamA.id as string, teamB: teamB.id as string, foreignTeam: foreignTeam.id as string, player };
}
beforeEach(async () => { w = await makeWorld(); });

const headApi = () => as(w.head.id);
const overview = async (user = w.head.id) => (await as(user).get(r.overviewRoute)).data;
const grant = (body: Record<string, unknown>, clubId = w.own.id, user = w.head.id) => as(user).post(r.staffGrantRoute, body, clubId);

describe('club roles scope', () => {
  it('club head, coach and head coach are club-scoped; the regional chair is region-scoped', () => {
    expect(() => scopeFor({ kind: 'club_head' })).toThrow(/клуб/);
    expect(scopeFor({ kind: 'club_coach', clubId: w.own.id })).toEqual({ scope: 'club', scopeId: w.own.id, region: '', ageGroup: '' });
    expect(scopeFor({ kind: 'regional_referee_chair', region: 'Алматы' })).toMatchObject({ scope: 'region', region: 'Алматы' });
    expect(scopeFor({ kind: 'sports_manager' })).toMatchObject({ scope: 'system' });
    expect(scopeFor({ kind: 'lawyer' })).toMatchObject({ scope: 'system' });
  });
});

describe('club head: organization', () => {
  it('sees his club: counters, teams, empty staff; others are refused', async () => {
    const o = await overview();
    expect(o.club.name).toBe('Клуб Шымкент');
    expect(o.teams.map((t: { name: string }) => t.name)).toEqual(['Шымкент-1', 'Шымкент-2']);
    expect(o.counts).toEqual({ teams: 2, accepted: 2, athletes: 1, staff: 0 });
    expect(o.queue).toEqual([]);
    expect((await headApi().get(r.overviewRoute, undefined, 'http://test/x/?club=' + w.other.id)).status).toBe(403);
    expect((await as(w.coach.id).get(r.overviewRoute)).status).toBe(403);
  });

  it('the queue names an open season the club has not applied to', async () => {
    const other = await makeUser({ name: 'Руководитель 2' });
    await clubRole(other.id, 'club_head', w.other.id);
    const fresh = await club('Новый клуб');
    await clubRole(other.id, 'club_head', fresh.id);
    const o = (await as(other.id).get(r.overviewRoute, undefined, 'http://test/x/?club=' + fresh.id)).data;
    expect(o.queue.map((q: { season_name: string }) => q.season_name)).toEqual(['Сезон 2026']);
  });

  it('applies a team like the club admin and fills the squad of the team he owns', async () => {
    const res = await headApi().post(league.divisionTeamsRoute, { club_id: w.own.id, name: 'Шымкент-3' }, w.division);
    expect([res.status, res.data.status]).toEqual([201, 'draft']);
    expect((await headApi().post(league.divisionTeamsRoute, { club_id: w.other.id, name: 'Не моя' }, w.division)).status).toBe(403);
    const my = (await headApi().get(league.myRoute)).data;
    expect(my.clubs.map((c: { name: string }) => c.name)).toEqual(['Клуб Шымкент']);
    // Свою заявку он ведёт, остальные команды клуба — на чтение.
    expect(my.teams.every((t: { id: string; can_edit: boolean; can_resubmit: boolean }) => t.can_edit === (t.id === res.data.id) && !t.can_resubmit)).toBe(true);
    const extra = await makeUser({ name: 'Игрок 2' });
    await ratingCard(extra.id, { sex: 'm' });
    expect((await headApi().post(league.teamMembersRoute, { user_id: extra.id }, res.data.id)).status).toBe(201);
  });
});

describe('club head: staff and access', () => {
  it('grants a coach by email with teams of his club; the coach sees only those', async () => {
    const res = await grant({ contact: 'COACH@club.kz', kind: 'club_coach', team_ids: [w.teamA] });
    expect(res.status).toBe(201);
    const staff = res.data.staff;
    expect(staff.map((s: { user: { name: string }; label: string; teams: { name: string }[] }) => [s.user.name, s.label, s.teams.map((t) => t.name)]))
      .toEqual([['Тренер Иванов', 'Тренер клуба', ['Шымкент-1']]]);
    expect(res.data.teams.find((t: { name: string }) => t.name === 'Шымкент-1').coaches).toEqual(['Тренер Иванов']);
    const mine = (await as(w.coach.id).get(r.coachRoute)).data.teams;
    expect(mine.map((t: { name: string }) => t.name)).toEqual(['Шымкент-1']);
    const team = await as(w.coach.id).get(r.coachTeamRoute, w.teamA);
    expect(team.data.members.map((m: { name: string; birth_year: number; rating: string }) => [m.name, m.birth_year, m.rating])).toEqual([['Игрок Ахметов', 2005, '42.50']]);
    expect((await as(w.coach.id).get(r.coachTeamRoute, w.teamB)).status).toBe(403);
    const [entry] = await db().select().from(auditEntry);
    expect([entry.action, entry.actorRole, entry.details]).toEqual(['role_granted', 'club_head', [
      { label: 'Роль', before: null, after: 'Тренер клуба · Клуб Шымкент' }, { label: 'Команды', before: null, after: 'Шымкент-1' },
    ]]);
  });

  it('finds people by phone too; refuses unknown contacts, foreign teams, unknown kinds, other clubs and non-heads', async () => {
    expect((await grant({ contact: '+7 701 111 22 33', kind: 'club_head_coach' })).status).toBe(201);
    expect((await grant({ contact: 'nobody@club.kz', kind: 'club_coach' })).status).toBe(404);
    expect((await grant({ contact: 'admin@club.kz', kind: 'club_coach', team_ids: [w.foreignTeam] })).status).toBe(400);
    expect((await grant({ contact: 'admin@club.kz', kind: 'federation_admin' })).status).toBe(400);
    expect((await grant({ contact: 'admin@club.kz', kind: 'club_admin' }, w.other.id)).status).toBe(403);
    expect((await grant({ contact: 'admin@club.kz', kind: 'club_admin' }, w.own.id, w.coach.id)).status).toBe(403);
    expect((await db().select().from(usersRole).where(eq(usersRole.userId, w.admin.id)))).toHaveLength(0);
  });

  it('a head coach sees every team of the club; a club admin gets the club membership', async () => {
    await grant({ contact: 'coach@club.kz', kind: 'club_head_coach' });
    expect((await as(w.coach.id).get(r.coachRoute)).data.teams.map((t: { name: string }) => t.name)).toEqual(['Шымкент-1', 'Шымкент-2']);
    await grant({ contact: 'admin@club.kz', kind: 'club_admin' });
    expect(await db().select().from(clubsClubadmin).where(and(eq(clubsClubadmin.userId, w.admin.id), eq(clubsClubadmin.clubId, w.own.id)))).toHaveLength(1);
  });

  it('changes the coach’s teams and revokes the access; the head cannot drop his own', async () => {
    const roleId = (await grant({ contact: 'coach@club.kz', kind: 'club_coach', team_ids: [w.teamA] })).data.staff[0].role_id;
    const ok = await callStaff('PATCH', roleId, { team_ids: [w.teamB] });
    expect(ok.status).toBe(200);
    expect((await as(w.coach.id).get(r.coachRoute)).data.teams.map((t: { name: string }) => t.name)).toEqual(['Шымкент-2']);
    const changed = (await db().select().from(auditEntry)).find((e) => e.action === 'coach_teams_changed')!;
    expect(changed.details).toEqual([{ label: 'Команды', before: 'Шымкент-1', after: 'Шымкент-2' }]);
    expect((await callStaff('DELETE', roleId)).status).toBe(204);
    expect(await db().select().from(clubsCoachteam)).toHaveLength(0);
    expect((await as(w.coach.id).get(r.coachRoute)).data.teams).toEqual([]);
    // Себе: руководитель с ролью администратора своего клуба её не снимет.
    const selfRole = (await grant({ contact: 'head@club.kz', kind: 'club_admin' })).data.staff.find((s: { self: boolean }) => s.self).role_id;
    expect((await callStaff('DELETE', selfRole)).status).toBe(400);
  });
});

/** PATCH / DELETE строки сотрудника — у ручки два параметра адреса. */
function callStaff(method: 'PATCH' | 'DELETE', roleId: string, body?: Record<string, unknown>) {
  return callJson(method === 'PATCH' ? r.staffUpdateRoute : r.staffRevokeRoute, { user: w.head.id, method, body, params: { pk: w.own.id, roleId } });
}
