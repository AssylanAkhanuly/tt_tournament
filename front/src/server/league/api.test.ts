import { asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { leagueLeaguerules as rulesTable, leagueTeammatch as teamMatches, leagueTeammember as members } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { as, club, LEAGUE_TABLES } from '../testing/league';
import { teamRoute } from './applicationRoutes';
import * as r from './routes';

/* Перенос back/league/tests/test_api.py ✳ (29.11.2026) — Лига через ручки: команды и составы, тур по
   круговой, счёт встречи и таблица, неявка, правила — настройка, лига в календаре. */

withTestDatabase(LEAGUE_TABLES);

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const chairman = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const clubAdmin = await makeUser({ name: 'Админ клуба' });
  const clubs = [];
  for (const c of 'ABCD') clubs.push(await club(`Клуб ${c}`, c === 'A' ? clubAdmin.id : undefined));
  const players = [];
  for (let i = 0; i < 20; i++) players.push(await makeUser({ name: `Игрок ${String(i).padStart(2, '0')}` }));
  const api = as(chairman.id);
  const season = await api.post(r.seasonCreateRoute, { year: 2026, name: 'Сезон 2026', registration_until: '2099-12-31' });
  expect(season.status).toBe(201);
  const division = await api.post(r.divisionCreateRoute, { season_id: season.data.id, gender: 'm', name: 'Суперлига', level: 1 });
  expect(division.status).toBe(201);
  return { chairman, clubAdmin, clubs, players, api, division: division.data.id as string };
}
beforeEach(async () => { w = await makeWorld(); });

async function registerTeam(api: ReturnType<typeof as>, division: string, clubId: string, name: string) {
  const res = await api.post(r.divisionTeamsRoute, { club_id: clubId, name }, division);
  expect(res.status).toBe(201);
  return res.data.id as string;
}
async function addMembers(api: ReturnType<typeof as>, team: string, users: { id: string }[]) {
  for (const u of users) expect((await api.post(r.teamMembersRoute, { user_id: u.id }, team)).status).toBe(201);
}

async function fourTeams() {
  const teams = [];
  for (const c of w.clubs) teams.push(await registerTeam(w.api, w.division, c.id, c.name));
  for (const [i, team] of teams.entries()) await addMembers(w.api, team, w.players.slice(i * 4, (i + 1) * 4));
  const tour = await w.api.post(r.divisionToursRoute, { number: 1, city: 'Астана', starts_on: '2026-12-05' }, w.division);
  expect(tour.status).toBe(201);
  return { teams, tour: tour.data.id as string };
}
const firstMatch = async (tour: string) => (await db().select().from(teamMatches).where(eq(teamMatches.tourId, tour)).orderBy(asc(teamMatches.id)))[0];
const lineup = async (teamId: string, n = 3) => (await db().select().from(members).where(eq(members.teamId, teamId)).orderBy(asc(members.id))).slice(0, n).map((m) => m.userId);
const table = async () => (await w.api.get(r.divisionRoute, w.division)).data.table as { team_id: string; points: number; won: number }[];

describe('teams and squads', () => {
  it('a club admin registers their own club only', async () => {
    const api = as(w.clubAdmin.id);
    expect((await api.post(r.divisionTeamsRoute, { club_id: w.clubs[0].id, name: 'A' }, w.division)).status).toBe(201);
    expect((await api.post(r.divisionTeamsRoute, { club_id: w.clubs[1].id, name: 'B' }, w.division)).status).toBe(403);
  });

  it('squad limit and one team per season', async () => {
    const a = await registerTeam(w.api, w.division, w.clubs[0].id, 'A');
    const b = await registerTeam(w.api, w.division, w.clubs[1].id, 'B');
    await addMembers(w.api, a, w.players.slice(0, 10));
    const eleventh = await w.api.post(r.teamMembersRoute, { user_id: w.players[10].id }, a);
    expect(eleventh.status).toBe(400);
    expect(eleventh.data.detail).toContain('10');
    const twice = await w.api.post(r.teamMembersRoute, { user_id: w.players[0].id }, b);
    expect([twice.status, twice.data.detail]).toEqual([400, 'Игрок 00 уже в составе команды «A» этого сезона.']);
  });

  it('a squad member can be removed', async () => {
    const team = await registerTeam(w.api, w.division, w.clubs[0].id, 'A');
    await addMembers(w.api, team, w.players.slice(0, 2));
    expect((await w.api.delete(r.teamMemberRoute, { pk: team, userId: w.players[0].id })).status).toBe(204);
    expect((await w.api.get(teamRoute, team)).data.members.map((m: { name: string }) => m.name)).toEqual(['Игрок 01']);
  });
});

describe('tours and matches', () => {
  it('a tour builds a round robin', async () => {
    const { tour } = await fourTeams();
    expect(await db().select().from(teamMatches).where(eq(teamMatches.tourId, tour))).toHaveLength(6);
    expect((await w.api.get(r.tourRoute, tour)).data.matches).toHaveLength(6);
  });

  it('recording a result updates the table', async () => {
    const { tour } = await fourTeams();
    const m = await firstMatch(tour);
    const res = await w.api.post(r.matchResultRoute, { lineup_a: await lineup(m.teamAId), lineup_b: await lineup(m.teamBId), rubbers: [[3, 1], [3, 0], [1, 3], [3, 2]] }, String(m.id));
    expect(res.status).toBe(200);
    expect([res.data.rubbers_a, res.data.rubbers_b, res.data.winner, res.data.status]).toEqual([3, 1, 'a', 'finished']);
    const t = await table();
    expect([t[0].team_id, t[0].points, t[0].won]).toEqual([m.teamAId, 2, 1]);
    expect(t.find((row) => row.team_id === m.teamBId)!.points).toBe(1);
  });

  it('a lineup from outside the squad is refused', async () => {
    const { tour } = await fourTeams();
    const m = await firstMatch(tour);
    const stranger = await makeUser({ name: 'Чужой' });
    const res = await w.api.post(r.matchResultRoute, { lineup_a: [...(await lineup(m.teamAId, 2)), stranger.id], lineup_b: await lineup(m.teamBId), rubbers: [[3, 0], [3, 0], [3, 0]] }, String(m.id));
    expect(res.status).toBe(400);
    expect((await firstMatch(tour)).status).toBe('pending');
  });

  it('an extra rubber after the decision is refused', async () => {
    const { tour } = await fourTeams();
    const m = await firstMatch(tour);
    const res = await w.api.post(r.matchResultRoute, { lineup_a: await lineup(m.teamAId), lineup_b: await lineup(m.teamBId), rubbers: [[3, 0], [3, 0], [3, 0], [3, 0]] }, String(m.id));
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('решена');
  });

  it('a no-show gives zero points', async () => {
    const { tour } = await fourTeams();
    const m = await firstMatch(tour);
    expect((await w.api.post(r.matchNoShowRoute, { absent: 'b' }, String(m.id))).status).toBe(200);
    const t = Object.fromEntries((await table()).map((row) => [row.team_id, row]));
    expect([t[m.teamBId].points, t[m.teamAId].points]).toEqual([0, 2]);
  });

  it('only the chairman records results', async () => {
    const { tour } = await fourTeams();
    const m = await firstMatch(tour);
    expect((await as(w.clubAdmin.id).post(r.matchNoShowRoute, { absent: 'b' }, String(m.id))).status).toBe(403);
  });
});

describe('rules', () => {
  it('the rules are a setting', async () => {
    const { tour } = await fourTeams();
    const res = await w.api.patch(r.rulesPatchRoute, { points_loss: 0 });
    expect(res.status).toBe(200);
    expect((await db().select().from(rulesTable))[0].pointsLoss).toBe(0);
    const m = await firstMatch(tour);
    await w.api.post(r.matchNoShowRoute, { absent: 'a' }, String(m.id));
    expect(Object.fromEntries((await table()).map((row) => [row.team_id, row]))[m.teamBId].points).toBe(2);
    expect((await w.api.patch(r.rulesPatchRoute, { order: 'A-X,B' })).status).toBe(400);
    expect((await as(w.clubAdmin.id).patch(r.rulesPatchRoute, { points_loss: 1 })).status).toBe(403);
  });

  it('the rules are readable by anyone', async () => {
    const res = await callJson(r.rulesRoute, {});
    expect([res.status, res.data.order, res.data.wins_needed, res.data.squad_max]).toEqual([200, 'A-X,B-Y,C-Z,A-Y,B-X', 3, 10]);
  });
});

describe('the division in the calendar', () => {
  it('the division list carries calendar dates', async () => {
    const { tour } = await fourTeams();
    expect((await w.api.post(r.divisionToursRoute, { number: 2, city: 'Алматы', starts_on: '2027-02-14' }, w.division)).status).toBe(201);
    expect((await w.api.post(r.divisionToursRoute, { number: 3, city: 'Астана' }, w.division)).status).toBe(201);
    const m = await firstMatch(tour);
    await db().update(teamMatches).set({ status: 'finished' }).where(eq(teamMatches.id, m.id));
    const row = (await w.api.get(r.divisionsRoute)).data.find((d: { id: string }) => d.id === w.division);
    expect([row.starts_on, row.ends_on, row.cities]).toEqual(['2026-12-05', '2027-02-14', ['Астана', 'Алматы']]);
    expect([row.teams, row.tours, row.matches, row.finished]).toEqual([4, 3, 18, 1]);
  });

  it('a division without tours has no date', async () => {
    const row = (await w.api.get(r.divisionsRoute)).data[0];
    expect([row.starts_on, row.ends_on, row.cities, row.tours]).toEqual([null, null, [], 0]);
  });
});
