import { and, asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { auditEntry, leagueLeagueseason, leagueLeaguetour as tours, leagueSeasonresult as results, leagueTeammatch as teamMatches } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { as, club, LEAGUE_TABLES } from '../testing/league';
import * as r from './routes';

/* Итоги сезона ✳ (30.11.2026, LEAGUE.md «Итоги сезона»): «Закрыть сезон» — только когда сыграны все
   встречи; таблица каждой лиги → переходы → строки `league_seasonresult`; «Вернуть сезон» итоги стирает.
   Арифметика переходов — `engine.test.ts` («season outcome»), здесь — запись и права. */

withTestDatabase([...LEAGUE_TABLES, 'audit_entry']);

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const chairman = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const clubAdmin = await makeUser({ name: 'Админ клуба' });
  const own = await club('Клуб', clubAdmin.id);
  const api = as(chairman.id);
  const season = (await api.post(r.seasonCreateRoute, { year: 2026, name: 'Сезон 2026' })).data.id as string;
  const league = async (name: string, level: number, prefix: string) => {
    const d = (await api.post(r.divisionCreateRoute, { season_id: season, gender: 'm', name, level })).data.id as string;
    const teams: string[] = [];
    for (let i = 1; i <= 4; i++) teams.push((await api.post(r.divisionTeamsRoute, { club_id: own.id, name: `${prefix}${i}` }, d)).data.id);
    const tour = await api.post(r.divisionToursRoute, { number: 1, city: 'Астана', starts_on: '2026-12-05' }, d);
    expect(tour.status).toBe(201);
    return { id: d, teams, tour: tour.data.id as string };
  };
  const superleague = await league('Суперлига', 1, 'S');
  const second = await league('Вторая лига', 2, 'U');
  return { api, clubApi: as(clubAdmin.id), season, superleague, second };
}
beforeEach(async () => { w = await makeWorld(); });

/** Все встречи тура — неявкой команды «b»: в паре (i, j) «a» заявлена раньше, значит места — по заявке. */
async function playAll(tour: string) {
  for (const m of await db().select().from(teamMatches).where(eq(teamMatches.tourId, tour)).orderBy(asc(teamMatches.id))) {
    expect((await w.api.post(r.matchNoShowRoute, { absent: 'b' }, String(m.id))).status).toBe(200);
  }
}

const close = () => w.api.post(r.seasonCloseRoute, {}, w.season);
const recorded = async () => Object.fromEntries((await db().select().from(results).where(eq(results.seasonId, w.season))).map((x) => [x.teamId, [x.place, x.movement, x.nextLevel]]));

describe('closing a season', () => {
  it('is refused while a match is unplayed', async () => {
    await playAll(w.superleague.tour);
    const res = await close();
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('Не сыграно встреч: 6');
    expect((await db().select().from(leagueLeagueseason).where(eq(leagueLeagueseason.id, w.season)))[0].closed).toBe(false);
    expect(await recorded()).toEqual({});
  });

  it('records places, movements and next levels, then closes the season', async () => {
    await playAll(w.superleague.tour);
    await playAll(w.second.tour);
    const res = await close();
    expect(res.status).toBe(200);
    const [s1, s2, s3, s4] = w.superleague.teams;
    const [u1, u2, u3, u4] = w.second.teams;
    expect(await recorded()).toEqual({
      [s1]: [1, 'stay', 1], [s2]: [2, 'stay', 1], [s3]: [3, 'down', 2], [s4]: [4, 'down', 2],
      [u1]: [1, 'up', 1], [u2]: [2, 'up', 1], [u3]: [3, 'stay', 2], [u4]: [4, 'stay', 2],
    });
    expect(res.data.closed).toBe(true);
    expect(res.data.recorded).toBe(true);
    const second = res.data.divisions.find((d: { name: string }) => d.name === 'Вторая лига');
    expect(second.rows.map((x: { team: string; movement: string; next_name: string }) => [x.team, x.movement, x.next_name])).toEqual([
      ['U1', 'up', 'Суперлига'], ['U2', 'up', 'Суперлига'], ['U3', 'stay', 'Вторая лига'], ['U4', 'stay', 'Вторая лига'],
    ]);
    const log = await db().select().from(auditEntry).where(and(eq(auditEntry.action, 'league_season_closed'), eq(auditEntry.objectId, w.season)));
    expect(log.map((e) => e.actorName)).toEqual(['Председатель']);
    // Закрытый сезон отбивает изменения, итоги не пересчитываются вторым закрытием.
    expect((await close()).status).toBe(400);
  });

  it('shows the same outcome as a preview before closing', async () => {
    await playAll(w.superleague.tour);
    await playAll(w.second.tour);
    const preview = (await w.api.get(r.seasonResultsRoute, w.season)).data;
    expect([preview.closed, preview.recorded, preview.pending]).toEqual([false, false, 0]);
    const moves = (data: typeof preview) => data.divisions.flatMap((d: { rows: { team: string; movement: string }[] }) => d.rows.map((x) => x.team + ':' + x.movement));
    const before = moves(preview);
    expect(before).toContain('S4:down');
    expect(moves((await close()).data)).toEqual(before);
  });

  it('returning the season wipes the results; the settings switch closes the same way', async () => {
    await playAll(w.superleague.tour);
    await playAll(w.second.tour);
    expect((await close()).status).toBe(200);
    const back = await w.api.post(r.seasonReopenRoute, {}, w.season);
    expect([back.status, back.data.closed, back.data.recorded]).toEqual([200, false, false]);
    expect(await recorded()).toEqual({});
    const patched = await w.api.patch(r.seasonPatchRoute, { closed: true }, w.season);
    expect([patched.status, patched.data.closed]).toEqual([200, true]);
    expect(Object.keys(await recorded())).toHaveLength(8);
  });

  it('a league without tours is not in the results', async () => {
    const third = (await w.api.post(r.divisionCreateRoute, { season_id: w.season, gender: 'm', name: 'Третья лига', level: 3 })).data.id;
    await playAll(w.superleague.tour);
    await playAll(w.second.tour);
    const res = await close();
    expect(res.data.divisions.map((d: { id: string }) => d.id)).not.toContain(third);
    // Её уровень — ступень: двое последних второй лиги идут в третью.
    const [, , u3, u4] = w.second.teams;
    const rec = await recorded();
    expect([rec[u3], rec[u4]]).toEqual([[3, 'down', 3], [4, 'down', 3]]);
  });

  it('only league staff close and return a season', async () => {
    await playAll(w.superleague.tour);
    await playAll(w.second.tour);
    expect((await w.clubApi.post(r.seasonCloseRoute, {}, w.season)).status).toBe(403);
    expect((await close()).status).toBe(200);
    expect((await w.clubApi.post(r.seasonReopenRoute, {}, w.season)).status).toBe(403);
    expect((await db().select().from(tours)).length).toBe(2);
  });
});
