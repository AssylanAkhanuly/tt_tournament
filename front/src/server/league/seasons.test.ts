import { asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { leagueLeagueseason, leagueTeammatch as teamMatches } from '../db/schema';
import { localToday } from '../http/drf';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { as, club, LEAGUE_TABLES } from '../testing/league';
import * as r from './routes';

/* Перенос back/league/tests/test_seasons.py ✳ (29.11.2026) — сезон Лиги: регистрация закрыта, пока нет
   срока; клуб заявляется только в окно; завершённый сезон отбивает любые изменения; сезон в календаре. */

withTestDatabase(LEAGUE_TABLES);

const plusDays = (n: number) => new Date(Date.parse(`${localToday()}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const chairman = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const clubAdmin = await makeUser({ name: 'Админ клуба' });
  const own = await club('Клуб Сезона', clubAdmin.id);
  const api = as(chairman.id);
  const season = await api.post(r.seasonCreateRoute, { year: 2026, name: 'Сезон 2026' });
  expect(season.status).toBe(201);
  const division = await api.post(r.divisionCreateRoute, { season_id: season.data.id, gender: 'm', name: 'Суперлига', level: 1 });
  expect(division.status).toBe(201);
  return { api, clubApi: as(clubAdmin.id), own, season: season.data.id as string, division: division.data.id as string };
}
beforeEach(async () => { w = await makeWorld(); });

const register = (api: ReturnType<typeof as>, name = 'Команда') => api.post(r.divisionTeamsRoute, { club_id: w.own.id, name }, w.division);
async function patch(data: Record<string, unknown>) {
  const res = await w.api.patch(r.seasonPatchRoute, data, w.season);
  expect(res.status).toBe(200);
  return res.data;
}

describe('league season', () => {
  it('a new season has registration closed until a date is set', async () => {
    expect((await w.api.get(r.seasonRoute, w.season)).data.registration).toEqual({ open: false, until: null, active: false });
    const until = plusDays(10);
    expect((await w.api.post(r.seasonCreateRoute, { year: 2027, name: 'Сезон 2027', registration_until: until })).data.registration).toEqual({ open: true, until, active: true });
  });

  it('the year is corrected in the settings', async () => {
    expect((await patch({ year: 2028 })).year).toBe(2028);
    expect((await w.api.patch(r.seasonPatchRoute, { year: 1990 }, w.season)).status).toBe(400);
    expect((await w.api.get(r.seasonRoute, w.season)).data.year).toBe(2028);
  });

  it('a club admin registers only while registration runs', async () => {
    const closed = await register(w.clubApi);
    expect(closed.status).toBe(400);
    expect(closed.data.detail).toContain('Регистрация');
    await patch({ registration_open: true });
    expect((await register(w.clubApi)).status).toBe(201);
    expect((await patch({ registration_until: plusDays(-1) })).registration.active).toBe(false);
    expect((await register(w.clubApi, 'Вторая')).status).toBe(400);
  });

  it('the chairman enters a team with registration closed', async () => {
    expect((await register(w.api)).status).toBe(201);
  });

  it('a closed season refuses every change', async () => {
    const teams = [(await register(w.api, 'А')).data.id, (await register(w.api, 'Б')).data.id];
    const player = await makeUser({ name: 'Игрок' });
    expect((await w.api.post(r.teamMembersRoute, { user_id: player.id }, teams[0])).status).toBe(201);
    const tour = await w.api.post(r.divisionToursRoute, { number: 1, city: 'Астана' }, w.division);
    expect(tour.status).toBe(201);
    const [match] = await db().select().from(teamMatches).where(eq(teamMatches.tourId, tour.data.id));
    // Закрывается сезон только сыгранный ✳ (30.11.2026, LEAGUE.md «Итоги сезона»).
    expect((await w.api.patch(r.seasonPatchRoute, { closed: true }, w.season)).status).toBe(400);
    expect((await w.api.post(r.matchNoShowRoute, { absent: 'b' }, String(match.id))).status).toBe(200);
    const s = await patch({ closed: true });
    expect([s.closed, s.registration.active]).toEqual([true, false]);
    const refused = [
      await w.api.post(r.divisionCreateRoute, { season_id: w.season, gender: 'f', name: 'Суперлига', level: 1 }),
      await register(w.api, 'В'),
      await w.api.post(r.teamMembersRoute, { user_id: (await makeUser({ name: 'Ещё' })).id }, teams[1]),
      await w.api.delete(r.teamMemberRoute, { pk: teams[0], userId: player.id }),
      await w.api.post(r.divisionToursRoute, { number: 2, city: 'Алматы' }, w.division),
      await w.api.post(r.matchNoShowRoute, { absent: 'a' }, String(match.id)),
    ];
    expect(refused.map((x) => x.status)).toEqual([400, 400, 400, 400, 400, 400]);
    expect(refused.every((x) => String(x.data.detail).includes('Сезон завершён'))).toBe(true);
    await patch({ closed: false });
    expect((await register(w.api, 'В')).status).toBe(201);
  });

  it('a league level and gender do not repeat in a season', async () => {
    expect((await w.api.post(r.divisionCreateRoute, { season_id: w.season, gender: 'm', name: 'Другая', level: 1 })).status).toBe(400);
    expect((await w.api.post(r.divisionCreateRoute, { season_id: w.season, gender: 'f', name: 'Суперлига', level: 1 })).status).toBe(201);
  });

  it('the season list carries calendar dates and progress', async () => {
    for (const n of ['А', 'Б', 'В']) await register(w.api, n);
    const tour = (await w.api.post(r.divisionToursRoute, { number: 1, city: 'Астана', starts_on: '2026-12-05' }, w.division)).data.id;
    await w.api.post(r.divisionToursRoute, { number: 2, city: 'Алматы', starts_on: '2027-02-14' }, w.division);
    const [first] = await db().select().from(teamMatches).where(eq(teamMatches.tourId, tour)).orderBy(asc(teamMatches.id));
    await db().update(teamMatches).set({ status: 'finished' }).where(eq(teamMatches.id, first.id));
    const row = (await w.api.get(r.seasonsRoute)).data.find((s: { id: string }) => s.id === w.season);
    expect([row.starts_on, row.ends_on, row.cities]).toEqual(['2026-12-05', '2027-02-14', ['Астана', 'Алматы']]);
    expect([row.leagues, row.teams, row.tours, row.matches, row.finished]).toEqual([1, 3, 2, 6, 1]);
    const detail = (await w.api.get(r.seasonRoute, w.season)).data;
    expect(detail.divisions.map((d: { name: string }) => d.name)).toEqual(['Суперлига']);
    expect(detail.divisions[0].teams).toBe(3);
  });

  it('only league staff create and edit seasons', async () => {
    expect((await w.clubApi.post(r.seasonCreateRoute, { year: 2030, name: 'Чужой' })).status).toBe(403);
    expect((await w.clubApi.patch(r.seasonPatchRoute, { closed: true }, w.season)).status).toBe(403);
    expect((await db().select().from(leagueLeagueseason).where(eq(leagueLeagueseason.id, w.season)))[0].closed).toBe(false);
  });

  it('a season needs a sane year', async () => {
    expect((await w.api.post(r.seasonCreateRoute, { year: 'abc', name: 'x' })).status).toBe(400);
    expect((await w.api.post(r.seasonCreateRoute, { year: 1990, name: 'x' })).status).toBe(400);
  });

  it('the season lists teams of all its leagues', async () => {
    const women = (await w.api.post(r.divisionCreateRoute, { season_id: w.season, gender: 'f', name: 'Женская Суперлига', level: 1 })).data.id;
    const a = (await register(w.api, 'Мужская')).data.id;
    await w.api.post(r.divisionTeamsRoute, { club_id: w.own.id, name: 'Женская' }, women);
    await w.api.post(r.teamMembersRoute, { user_id: (await makeUser({ name: 'Игрок' })).id }, a);
    const teams = (await w.api.get(r.seasonRoute, w.season)).data.team_list;
    expect(teams.map((t: { name: string; division_name: string; club_name: string; members: number }) => [t.name, t.division_name, t.club_name, t.members])).toEqual([
      ['Женская', 'Женская Суперлига', 'Клуб Сезона', 0],
      ['Мужская', 'Суперлига', 'Клуб Сезона', 1],
    ]);
  });
});
