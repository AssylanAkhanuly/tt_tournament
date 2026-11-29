import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { leagueTeam } from '../db/schema';
import { localToday } from '../http/drf';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { as, club, LEAGUE_TABLES, ratingCard } from '../testing/league';
import * as r from './routes';

/* Перенос back/league/tests/test_club.py ✳ (29.11.2026) — заявка команды клубом: ждёт решения федерации,
   состав клуб правит, пока идёт регистрация и заявка не принята; отказ — с комментарием; подать снова. */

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

describe('club application', () => {
  it('a club application waits; a federation entry is accepted', async () => {
    const res = await apply();
    expect([res.status, res.data.status]).toEqual([201, 'submitted']);
    expect((await w.api.post(r.divisionTeamsRoute, { club_id: w.other.id, name: '' }, w.division)).data.status).toBe('accepted');
  });

  it("a club cannot apply for someone else's club", async () => {
    expect((await apply(w.other.id)).status).toBe(403);
  });

  it('the club edits the squad only while registration runs and the team is not accepted', async () => {
    const team = (await apply()).data.id;
    expect((await add(w.clubApi, team, w.players[0].id)).status).toBe(201);
    expect((await w.clubApi.get(r.teamRoute, team)).data.can_edit).toBe(true);
    const decided = await w.api.post(r.teamDecideRoute, { decision: 'accept' }, team);
    expect([decided.status, decided.data.status]).toEqual([200, 'accepted']);
    const late = await add(w.clubApi, team, w.players[1].id);
    expect(late.status).toBe(400);
    expect(late.data.detail).toContain('принята');
    expect((await w.clubApi.get(r.teamRoute, team)).data.can_edit).toBe(false);
    expect((await add(w.api, team, w.players[1].id)).status).toBe(201);
  });

  it('the squad locks for the club when registration closes', async () => {
    const team = (await apply()).data.id;
    await closeRegistration();
    const res = await add(w.clubApi, team, w.players[0].id);
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('Регистрация');
    expect((await w.clubApi.delete(r.teamMemberRoute, { pk: team, userId: w.players[0].id })).status).toBe(400);
  });

  it('rejecting needs a comment; the club resubmits', async () => {
    const team = (await apply()).data.id;
    expect((await w.api.post(r.teamDecideRoute, { decision: 'reject', comment: '' }, team)).status).toBe(400);
    const rejected = await w.api.post(r.teamDecideRoute, { decision: 'reject', comment: 'Нет чека' }, team);
    expect([rejected.data.status, rejected.data.decision_comment]).toEqual(['rejected', 'Нет чека']);
    const row = (await w.clubApi.get(r.myRoute)).data.teams.find((t: { id: string }) => t.id === team);
    expect([row.status, row.decision_comment, row.can_resubmit]).toEqual(['rejected', 'Нет чека', true]);
    expect((await add(w.clubApi, team, w.players[0].id)).status).toBe(201);
    const again = await w.clubApi.post(r.teamResubmitRoute, {}, team);
    expect([again.status, again.data.status]).toEqual([200, 'submitted']);
  });

  it('only staff decide', async () => {
    const team = (await apply()).data.id;
    expect((await w.clubApi.post(r.teamDecideRoute, { decision: 'accept' }, team)).status).toBe(403);
    expect((await db().select().from(leagueTeam).where(eq(leagueTeam.id, team)))[0].status).toBe('submitted');
  });

  it('tours and the table take only accepted teams', async () => {
    const a = (await apply(w.own.id, 'А')).data.id;
    const b = (await apply(w.own.id, 'Б')).data.id;
    await apply(w.own.id, 'В');
    for (const t of [a, b]) await w.api.post(r.teamDecideRoute, { decision: 'accept' }, t);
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
