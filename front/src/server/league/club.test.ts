import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { leagueTeam } from '../db/schema';
import { localToday } from '../http/drf';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { as, club, LEAGUE_TABLES, ratingCard } from '../testing/league';
import * as a from './applicationRoutes';
import * as r from './routes';

/* Перенос back/league/tests/test_club.py ✳ (29.11.2026) — заявка команды клубом ✳ (29.12.2026, LEAGUE.md «Заявка
   команды»): черновик → подана → принята; состав клуб правит, пока идёт регистрация и заявка не подана; возврат — с причиной. */

withTestDatabase(LEAGUE_TABLES);

const plusDays = (n: number) => new Date(Date.parse(`${localToday()}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const chairman = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const clubAdmin = await makeUser({ name: 'Админ клуба', roles: ['club_admin'] });
  const own = await club('Клуб Шымкент', clubAdmin.id);
  const other = await club('Чужой клуб');
  const api = as(chairman.id);
  const season = (await api.post(r.seasonCreateRoute, { year: 2026, name: 'Сезон 2026', registration_until: plusDays(10) })).data;
  const division = (await api.post(r.divisionCreateRoute, { season_id: season.id, gender: 'm', name: 'Суперлига', level: 1 })).data;
  // Без взноса: о взносе — flow.test.ts.
  await api.patch(a.divisionPatchRoute, { fee: '0' }, division.id);
  const players = [];
  for (let i = 0; i < 6; i++) {
    const p = await makeUser({ name: `Игрок ${String(i).padStart(2, '0')}` });
    await ratingCard(p.id, { sex: 'm' });
    players.push(p);
  }
  return { api, clubApi: as(clubAdmin.id), own, other, season: season.id as string, division: division.id as string, players };
}
beforeEach(async () => { w = await makeWorld(); });

const apply = (clubId = w.own.id, name = '') => w.clubApi.post(r.divisionTeamsRoute, { club_id: clubId, name }, w.division);
const add = (api: ReturnType<typeof as>, team: string, userId: string) => api.post(r.teamMembersRoute, { user_id: userId }, team);
const closeRegistration = async () => expect((await w.api.patch(r.seasonPatchRoute, { registration_open: false }, w.season)).status).toBe(200);

const squad = async (team: string, from = 0) => { for (const p of w.players.slice(from, from + 3)) expect((await add(w.clubApi, team, p.id)).status).toBe(201); };
const submit = (team: string) => w.clubApi.post(a.teamSubmitRoute, {}, team);
const decide = (team: string, body: Record<string, unknown>) => w.api.post(r.teamDecideRoute, body, team);

describe('club application', () => {
  it('a club application starts as a draft; a federation entry is accepted', async () => {
    const res = await apply();
    expect([res.status, res.data.status]).toEqual([201, 'draft']);
    expect((await w.api.post(r.divisionTeamsRoute, { club_id: w.other.id, name: '' }, w.division)).data.status).toBe('accepted');
  });

  it("a club cannot apply for someone else's club", async () => {
    expect((await apply(w.other.id)).status).toBe(403);
  });

  it('submitting needs a squad; after that the club only adds, and nothing leaves the application', async () => {
    const team = (await apply()).data.id;
    const empty = await submit(team);
    expect([empty.status, empty.data.detail]).toEqual([400, 'Игроков — не меньше 3.']);
    await squad(team);
    expect((await submit(team)).data.status).toBe('submitted');
    const card = (await w.clubApi.get(a.teamRoute, team)).data;
    expect([card.can_edit, card.can.squad_remove]).toEqual([true, false]);
    expect((await add(w.clubApi, team, w.players[3].id)).status).toBe(201);
    expect((await w.clubApi.delete(r.teamMemberRoute, { pk: team, userId: w.players[3].id })).status).toBe(400);
    expect((await decide(team, { decision: 'accept' })).data.status).toBe('accepted');
    expect((await add(w.clubApi, team, w.players[4].id)).status).toBe(400);
    expect((await add(w.api, team, w.players[4].id)).status).toBe(201);
  });

  it('the squad locks for the club when registration closes', async () => {
    const team = (await apply()).data.id;
    await closeRegistration();
    const res = await add(w.clubApi, team, w.players[0].id);
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('Регистрация');
  });

  it('returning needs a reason; the club fixes and resubmits', async () => {
    const team = (await apply()).data.id;
    await squad(team);
    await submit(team);
    expect((await decide(team, { decision: 'reject', comment: '' })).status).toBe(400);
    const back = await decide(team, { decision: 'reject', comment: 'Нет тренера' });
    expect([back.data.status, back.data.decision_comment]).toEqual(['rejected', 'Нет тренера']);
    expect((await add(w.clubApi, team, w.players[3].id)).status).toBe(201);
    expect((await submit(team)).data.status).toBe('submitted');
  });

  it('only staff decide', async () => {
    const team = (await apply()).data.id;
    await squad(team);
    await submit(team);
    expect((await w.clubApi.post(r.teamDecideRoute, { decision: 'accept' }, team)).status).toBe(403);
    expect((await db().select().from(leagueTeam).where(eq(leagueTeam.id, team)))[0].status).toBe('submitted');
  });

  it('tours and the table take only accepted teams', async () => {
    const first = (await apply(w.own.id, 'А')).data.id;
    const second = (await apply(w.own.id, 'Б')).data.id;
    await apply(w.own.id, 'В');
    for (const [i, t] of [first, second].entries()) { await squad(t, i * 3); await submit(t); await decide(t, { decision: 'accept' }); }
    const tour = await w.api.post(r.divisionToursRoute, { number: 1, city: 'Астана' }, w.division);
    expect([tour.status, tour.data.matches]).toEqual([201, 1]);
    expect((await w.api.get(r.divisionRoute, w.division)).data.table.map((row: { team: string }) => row.team).sort()).toEqual(['А', 'Б']);
  });

  it('my/ lists club teams and open seasons', async () => {
    await apply(w.own.id, 'Шымкент-1');
    const my = (await w.clubApi.get(r.myRoute)).data;
    expect(my.clubs.map((c: { name: string }) => c.name)).toEqual(['Клуб Шымкент']);
    expect(my.teams.map((t: { name: string }) => t.name)).toEqual(['Шымкент-1']);
    expect([my.teams[0].season_name, my.teams[0].division_name]).toEqual(['Сезон 2026', 'Суперлига']);
    expect(my.seasons.map((s: { name: string }) => s.name)).toEqual(['Сезон 2026']);
    expect(my.seasons[0].divisions.map((d: { name: string }) => d.name)).toEqual(['Суперлига']);
    await closeRegistration();
    expect((await w.clubApi.get(r.myRoute)).data.seasons).toEqual([]);
  });
});
