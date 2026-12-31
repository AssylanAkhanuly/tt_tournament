import { and, asc, eq, isNull, ne } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { leagueLeaguetour as tours, leagueTeam as teams, leagueTeammatch as teamMatches, leagueTeammember as members, leagueToursquad as tourSquads } from '../db/schema';
import { localToday } from '../http/drf';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { as, club, LEAGUE_TABLES } from '../testing/league';
import * as r from './routes';
import { tourState } from './services';

/* Перенос back/league/tests/test_schedule.py и test_tour_state.py ✳ (29.11.2026) — расписание тура Лиги
   (черновик, правка, отправка, судьи стола, расписание участникам) и состояние тура для обзора сезона. */

withTestDatabase(LEAGUE_TABLES);

type M = { id: number; table: number; scheduled_at: string; team_a: { id: string; name: string }; team_b: { id: string; name: string }; referee: { id: string } | null; tour: { city: string } };

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const chairman = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const api = as(chairman.id);
  const season = (await api.post(r.seasonCreateRoute, { year: 2026, name: 'Сезон 2026' })).data;
  const division = (await api.post(r.divisionCreateRoute, { season_id: season.id, gender: 'm', name: 'Суперлига', level: 1 })).data;
  for (const n of 'ABCD') {
    const c = await club(`Клуб ${n}`);
    expect((await api.post(r.divisionTeamsRoute, { club_id: c.id, name: n }, division.id)).status).toBe(201);
  }
  const tour = await api.post(r.divisionToursRoute, { number: 1, city: 'Астана', starts_on: '2026-12-05' }, division.id);
  expect(tour.status).toBe(201);
  const refs = [];
  for (let i = 0; i < 3; i++) {
    const ref = await makeUser({ name: `Судья ${i}`, roles: ['referee'] });
    expect((await api.post(r.tourRefereeAddRoute, { user_id: ref.id }, tour.data.id)).status).toBe(201);
    refs.push(ref);
  }
  return { api, season: season.id as string, tour: tour.data.id as string, division: division.id as string, refs };
}
beforeEach(async () => { w = await makeWorld(); });

const build = (data: Record<string, unknown>) => w.api.post(r.tourBuildRoute, data, w.tour);
const matches = async (): Promise<M[]> => (await w.api.get(r.tourRoute, w.tour)).data.matches;
const local = (iso: string) => new Date(Date.parse(iso) + 5 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const editMatch = (id: number, body: Record<string, unknown>) => w.api.patch(r.matchScheduleRoute, body, String(id));

describe('tour schedule', () => {
  it('four teams on two tables take three slots, one match per team and referee', async () => {
    expect((await build({ tables: 2, match_minutes: 120 })).status).toBe(200);
    const ms = await matches();
    expect(ms).toHaveLength(6);
    const slots = new Map<string, M[]>();
    for (const m of ms) {
      expect([1, 2]).toContain(m.table);
      slots.set(m.scheduled_at, [...(slots.get(m.scheduled_at) ?? []), m]);
    }
    expect(slots.size).toBe(3);
    for (const group of slots.values()) {
      const ts = group.flatMap((m) => [m.team_a.id, m.team_b.id]);
      expect(new Set(ts).size).toBe(ts.length);
      const refs = group.map((m) => m.referee!.id);
      expect(new Set(refs).size).toBe(refs.length);
    }
    expect([...slots.keys()].map(local).sort()).toEqual(['2026-12-05 10:00', '2026-12-05 12:00', '2026-12-05 14:00']);
    const s = (await w.api.get(r.tourRoute, w.tour)).data.schedule;
    expect([s.status, s.tables, s.match_minutes]).toEqual(['draft', 2, 120]);
  });

  it('not fitting into the days says how many slots', async () => {
    const res = await build({ tables: 1, match_minutes: 180, days: [{ date: '2026-12-05', start: '10:00', end: '16:00' }] });
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('нужно 6, есть 2');
  });

  it('editing refuses a busy table and a busy team', async () => {
    await build({ tables: 3, match_minutes: 120 });
    const ms = (await matches()).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at) || a.table - b.table);
    const [first, other] = [ms[0], ms.at(-1)!];
    expect(other.scheduled_at).not.toBe(first.scheduled_at);
    const table = await editMatch(other.id, { table: first.table, scheduled_at: first.scheduled_at });
    expect([table.status, table.data.detail.toLowerCase().includes('стол')]).toEqual([400, true]);
    const team = await editMatch(other.id, { table: 3, scheduled_at: first.scheduled_at });
    expect([team.status, team.data.detail.toLowerCase().includes('команд')]).toEqual([400, true]);
    const later = new Date(Date.parse(first.scheduled_at) + 8 * 3600000).toISOString();
    const ok = await editMatch(other.id, { table: 1, scheduled_at: later });
    expect(ok.status).toBe(200);
    expect(Date.parse(ok.data.scheduled_at)).toBe(Date.parse(later));
  });

  it('a finalized schedule is locked', async () => {
    await build({ tables: 2, match_minutes: 120 });
    const res = await w.api.post(r.tourFinalizeRoute, {}, w.tour);
    expect([res.status, res.data.status]).toEqual([200, 'final']);
    const [m] = await matches();
    expect((await editMatch(m.id, { table: 2 })).status).toBe(400);
    expect((await build({ tables: 3, match_minutes: 60 })).status).toBe(400);
    expect(await db().select().from(teamMatches).where(isNull(teamMatches.scheduledAt))).toHaveLength(0);
  });

  it('a tour without a date needs days', async () => {
    await db().update(tours).set({ startsOn: null }).where(eq(tours.id, w.tour));
    const res = await build({ tables: 2, match_minutes: 120 });
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('дн');
    expect((await build({ tables: 2, match_minutes: 120, days: [{ date: '2026-12-06', start: '09:00', end: '18:00' }] })).status).toBe(200);
  });

  it('only league staff build', async () => {
    const outsider = await makeUser({ name: 'Посторонний' });
    expect((await as(outsider.id).post(r.tourBuildRoute, { tables: 2, match_minutes: 120 }, w.tour)).status).toBe(403);
  });
});

describe('tour referees', () => {
  it('no referees — no schedule', async () => {
    for (const ref of w.refs) await w.api.delete(r.tourRefereeRemoveRoute, { pk: w.tour, userId: ref.id });
    const res = await build({ tables: 2, match_minutes: 120 });
    expect(res.status).toBe(400);
    expect(res.data.detail.toLowerCase()).toContain('суд');
  });

  it('without table referees the schedule is built and sent', async () => {
    for (const ref of w.refs) await w.api.delete(r.tourRefereeRemoveRoute, { pk: w.tour, userId: ref.id });
    expect((await w.api.post(r.tourSettingsRoute, { no_table_referees: true }, w.tour)).data.no_table_referees).toBe(true);
    expect((await build({ tables: 2, match_minutes: 120 })).status).toBe(200);
    const ms = await matches();
    expect(ms.every((m) => m.referee === null && m.table && m.scheduled_at)).toBe(true);
    expect((await editMatch(ms[0].id, { referee_id: w.refs[0].id })).data.detail).toContain('без судей');
    expect((await w.api.post(r.tourFinalizeRoute, {}, w.tour)).data.status).toBe('final');
    expect((await w.api.post(r.tourSettingsRoute, { no_table_referees: false }, w.tour)).status).toBe(400);
  });

  it('switching to no table referees clears the draft', async () => {
    await build({ tables: 2, match_minutes: 120 });
    await w.api.post(r.tourSettingsRoute, { no_table_referees: true }, w.tour);
    expect((await matches()).every((m) => m.referee === null)).toBe(true);
  });

  it('a referee must have the role and not play in the season', async () => {
    expect((await w.api.post(r.tourRefereeAddRoute, { user_id: (await makeUser({ name: 'Без роли' })).id }, w.tour)).status).toBe(400);
    const player = await makeUser({ name: 'Игрок-судья', roles: ['referee'] });
    const [team] = await db().select().from(teams).where(eq(teams.divisionId, w.division)).orderBy(asc(teams.createdAt));
    expect((await w.api.post(r.teamMembersRoute, { user_id: player.id }, team.id)).status).toBe(201);
    const res = await w.api.post(r.tourRefereeAddRoute, { user_id: player.id }, w.tour);
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('состав');
    expect((await w.api.get(r.tourRefereeCandidatesRoute, w.tour)).data.map((c: { id: string }) => c.id)).not.toContain(player.id);
  });

  it('editing refuses a busy referee', async () => {
    await build({ tables: 2, match_minutes: 120 });
    const ms = (await matches()).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at) || a.table - b.table);
    expect(ms[0].scheduled_at).toBe(ms[1].scheduled_at);
    const res = await editMatch(ms[1].id, { referee_id: ms[0].referee!.id });
    expect(res.status).toBe(400);
    expect(res.data.detail.toLowerCase()).toContain('судья');
  });

  it('participants see only the sent schedule', async () => {
    const [team] = await db().select().from(teams).where(eq(teams.divisionId, w.division)).orderBy(asc(teams.createdAt));
    const clubAdmin = await makeUser({ name: 'Админ клуба', roles: ['club_admin'] });
    const { clubsClubadmin } = await import('../db/schema');
    await db().insert(clubsClubadmin).values({ clubId: team.clubId!, userId: clubAdmin.id, addedAt: new Date().toISOString(), addedById: null });
    const clubApi = as(clubAdmin.id);
    const refApi = as(w.refs[0].id);
    await build({ tables: 2, match_minutes: 120 });
    expect((await clubApi.get(r.myRoute)).data.matches).toEqual([]);
    expect((await refApi.get(r.myRoute)).data.judging).toEqual([]);
    await w.api.post(r.tourFinalizeRoute, {}, w.tour);
    const mine: M[] = (await clubApi.get(r.myRoute)).data.matches;
    expect(mine).toHaveLength(3);
    expect(mine.every((m) => [m.team_a.name, m.team_b.name].includes(team.name))).toBe(true);
    expect(mine.every((m) => m.referee && m.table && m.scheduled_at)).toBe(true);
    expect(mine[0].tour.city).toBe('Астана');
    const judged: M[] = (await refApi.get(r.myRoute)).data.judging;
    expect(judged.length).toBeGreaterThan(0);
    expect(judged.every((m) => m.referee!.id === w.refs[0].id)).toBe(true);
    // Отметки на тур — только своей команды: чужой состав до игры не виден, судье — ничей.
    const rival = (await db().select().from(teams).where(and(eq(teams.divisionId, team.divisionId), ne(teams.id, team.id))))[0];
    const mk = async (teamId: string) => db().insert(members).values({ teamId, userId: (await makeUser({ name: `Состав ${teamId.slice(0, 4)}` })).id, createdAt: new Date().toISOString() });
    await mk(team.id); await mk(rival.id);
    const [ours] = await db().select().from(members).where(eq(members.teamId, team.id));
    const [theirs] = await db().select().from(members).where(eq(members.teamId, rival.id));
    await db().insert(tourSquads).values([{ tourId: w.tour, teamId: team.id, userId: ours.userId }, { tourId: w.tour, teamId: rival.id, userId: theirs.userId }]);
    const [m] = (await clubApi.get(r.myRoute)).data.matches.filter((v: M) => [v.team_a.id, v.team_b.id].includes(rival.id));
    const [us, them] = m.team_a.id === team.id ? [m.people_a, m.people_b] : [m.people_b, m.people_a];
    expect(m.own_side).toBe(m.team_a.id === team.id ? 'a' : 'b');
    expect(us.map((p: { id: string }) => p.id)).toEqual([ours.userId]);
    expect(them).toEqual([]);
    expect((await refApi.get(r.myRoute)).data.judging.every((v: { people_a: unknown[]; people_b: unknown[] }) => !v.people_a.length && !v.people_b.length)).toBe(true);
  });
});

describe('tour state for the season overview', () => {
  const TODAY = '2026-12-01';
  const plus = (base: string, n: number) => new Date(Date.parse(`${base}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  async function tour(number: number, startsOn: string | null) {
    const res = await w.api.post(r.divisionToursRoute, { number, city: 'Астана', starts_on: startsOn }, w.division);
    expect(res.status).toBe(201);
    return res.data.id as string;
  }
  const state = async (id: string, today = TODAY) => {
    const [t] = await db().select().from(tours).where(eq(tours.id, id));
    return tourState(t, await db().select().from(teamMatches).where(eq(teamMatches.tourId, id)), today);
  };

  it('all played — done; past date with an unscored match — a problem', async () => {
    const done = await tour(2, plus(TODAY, -5));
    await db().update(teamMatches).set({ status: 'finished' }).where(eq(teamMatches.tourId, done));
    expect(await state(done)).toEqual(['done', '']);
    expect(await state(await tour(3, plus(TODAY, -1)))).toEqual(['issue', 'Не внесён счёт']);
  });

  it('a draft without a referee is a problem', async () => {
    const t = await tour(2, plus(TODAY, 30));
    await db().update(tours).set({ scheduleStatus: 'draft' }).where(eq(tours.id, t));
    expect(await state(t)).toEqual(['issue', 'Нет судей стола']);
    await db().update(teamMatches).set({ refereeId: w.refs[0].id }).where(eq(teamMatches.tourId, t));
    expect(await state(t)).toEqual(['draft', '']);
  });

  it('no schedule close to the date — a problem; far — planned; sent — ready', async () => {
    expect(await state(await tour(2, plus(TODAY, 10)))).toEqual(['issue', 'Нет расписания']);
    expect(await state(await tour(3, plus(TODAY, 60)))).toEqual(['planned', '']);
    const sent = await tour(4, plus(TODAY, 3));
    await db().update(tours).set({ scheduleStatus: 'final' }).where(eq(tours.id, sent));
    expect(await state(sent)).toEqual(['ready', '']);
  });

  it('the season detail lists tours with state', async () => {
    await db().update(tours).set({ startsOn: plus(localToday(), -3) }).where(eq(tours.id, w.tour));
    await db().update(teamMatches).set({ status: 'finished' }).where(eq(teamMatches.tourId, w.tour));
    await tour(2, plus(localToday(), 90));
    const d = (await w.api.get(r.seasonRoute, w.season)).data.divisions[0];
    expect(d.tour_list.map((x: { number: number; state: string }) => [x.number, x.state])).toEqual([[1, 'done'], [2, 'planned']]);
  });
});

describe('scoring from the table', () => {
  const live = (api: ReturnType<typeof as>, id: number, body: Record<string, unknown>) => api.post(r.matchLiveRoute, body, String(id));
  async function ready() {
    await build({ tables: 2, match_minutes: 120 });
    await w.api.post(r.tourFinalizeRoute, {}, w.tour);
    const m = (await matches()).find((v) => v.referee!.id === w.refs[0].id)!;
    for (const team of [m.team_a.id, m.team_b.id]) {
      const have = (await db().select().from(members).where(eq(members.teamId, team))).length;
      for (let i = have; i < 3; i++) await db().insert(members).values({ teamId: team, userId: (await makeUser({ name: `Игрок ${team.slice(0, 4)}-${i}` })).id, createdAt: new Date().toISOString() });
    }
    const api = as(w.refs[0].id);
    const d = (await api.get(r.matchRoute, String(m.id))).data;
    const ids = (list: { id: string }[]) => list.slice(0, 3).map((p) => p.id);
    return { m, api, start: { action: 'start', lineup_a: ids(d.squad_a), lineup_b: ids(d.squad_b) } };
  }
  const win = async (api: ReturnType<typeof as>, id: number, rubber: number) => {
    let res;
    for (let index = 0; index < 3; index++) res = await live(api, id, { action: 'game', rubber, index, a: 11, b: 5 });
    return res!;
  };

  it('only the table referee starts and scores', async () => {
    const { m, api, start } = await ready();
    expect((await live(w.api, m.id, start)).status).toBe(403);
    expect((await live(api, m.id, { action: 'game', rubber: 0, index: 0, a: 11, b: 5 })).status).toBe(400);
    const res = await live(api, m.id, start);
    expect(res.data).toMatchObject({ status: 'live', live: { index: 0, a: { id: start.lineup_a[0] }, b: { id: start.lineup_b[0] } } });
  });

  it('games add up to rubbers and to the team score; a repeated request adds nothing', async () => {
    const { m, api, start } = await ready();
    await live(api, m.id, start);
    expect((await live(api, m.id, { action: 'game', rubber: 0, index: 0, a: 11, b: 10 })).status).toBe(400);
    await live(api, m.id, { action: 'game', rubber: 0, index: 0, a: 11, b: 5 });
    expect((await live(api, m.id, { action: 'game', rubber: 0, index: 0, a: 11, b: 5 })).data.points).toEqual([[[11, 5]]]);
    expect((await live(api, m.id, { action: 'game', rubber: 1, index: 0, a: 11, b: 5 })).status).toBe(400);
    expect((await win(api, m.id, 0)).data).toMatchObject({ rubbers: [[3, 0]], rubbers_a: 1, live: { index: 1 } });
    expect((await live(api, m.id, { action: 'submit' })).status).toBe(400);
    await win(api, m.id, 1);
    await win(api, m.id, 2);
    expect((await live(api, m.id, { action: 'game', rubber: 3, index: 0, a: 11, b: 5 })).status).toBe(400);
    expect((await live(api, m.id, { action: 'submit' })).data).toMatchObject({ status: 'finished', winner: 'a', rubbers_a: 3, rubbers_b: 0 });
    expect((await live(api, m.id, { action: 'game', rubber: 0, index: 0, a: 5, b: 11 })).status).toBe(400);
  });

  it('a final result entered over a running match drops the games that no longer fit', async () => {
    const { m, api, start } = await ready();
    await live(api, m.id, start);
    await win(api, m.id, 0);
    const result = (rubbers: number[][]) => w.api.post(r.matchResultRoute, { lineup_a: start.lineup_a, lineup_b: start.lineup_b, rubbers }, String(m.id));
    expect((await result([[3, 0], [0, 3]])).status).toBe(400);
    expect((await result([[0, 3], [0, 3], [1, 3]])).data).toMatchObject({ status: 'finished', winner: 'b', points: [] });
  });
});
