import 'server-only';

import { and, asc, count, desc, eq, inArray, or } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import {
  clubsClub, clubsClubadmin, leagueLeaguedivision as divisions, leagueLeaguerules as rulesTable, leagueLeagueseason as seasons, leagueLeaguetour as tours,
  leagueTeam as teams, leagueTeammatch as teamMatches, leagueTeammember as members, leagueToursquad as tourSquads, ratingRatingprofile as profiles, usersUser,
} from '../db/schema';
import { denied, withLogin, withUser, type User } from '../auth/session';
import { fileUrl } from '../files/storage';
import { isoPy, json, noContent, notFound, readData } from '../http/drf';
import { pyInt, truthy } from '../http/py';
import { allowed, grantsFor, myTeamIds, sideOf } from './access';
import * as closing from './closing';
import { headClubIds } from '../organization/scope';
import * as engine from './engine';
import * as protocol from './protocol';
import { allows } from './rights';
import * as schedule from './schedule';
import * as scoring from './scoring';
import * as s from './services';
import * as t from './teams';

/* Ручки Евразийской лиги ✳ (перенос back/league/views.py — 29.11.2026; LEAGUE.md) — только переводят
   `services.ts` и `schedule.ts` в HTTP. Формы ответов — те же, что у Django. */

export type Ctx = { params: Promise<{ pk: string }> };
export type UserCtx = { params: Promise<{ pk: string; userId: string }> };

const refused = (e: s.LeagueError) => json({ detail: e.detail }, { status: e.status });

/** Работа с переводом отказа правил в ответ; запись — в транзакции. */
export async function run(work: (x: Exec) => Promise<Response>): Promise<Response> {
  try {
    return await db().transaction(work);
  } catch (e) {
    if (e instanceof s.LeagueError) return refused(e);
    throw e;
  }
}

// ── Формы ответов ────────────────────────────────────────────────────

const RULE_FIELDS = [
  ['order', 'order'], ['players', 'players'], ['wins_needed', 'winsNeeded'], ['games_to_win', 'gamesToWin'], ['points_win', 'pointsWin'],
  ['points_loss', 'pointsLoss'], ['points_no_show', 'pointsNoShow'], ['promote', 'promote'], ['relegate', 'relegate'], ['squad_max', 'squadMax'],
  ['squad_min', 'squadMin'], ['officials_max', 'officialsMax'], ['tour_min', 'tourMin'], ['tour_max', 'tourMax'],
] as const;

const rulesData = (r: s.RulesRow) => Object.fromEntries(RULE_FIELDS.map(([wire, key]) => [wire, r[key]]));

export const divisionData = (d: s.Division, season: s.Season) => ({
  id: d.id, season: season.year, season_id: season.id, season_name: season.name, season_closed: season.closed, gender: d.gender, name: d.name, level: d.level, fee: d.fee,
});

/** Сводка для календаря: дата — первый тур, окончание — последний, города по порядку туров, ход встреч. */
function calendar(tourRows: s.Tour[], ms: s.TeamMatch[]) {
  const dates = tourRows.map((t) => t.startsOn).filter((v): v is string => !!v).sort();
  const cities: string[] = [];
  const byDate = [...tourRows].sort((a, b) => (a.startsOn ?? '9999-12-31').localeCompare(b.startsOn ?? '9999-12-31') || a.number - b.number);
  for (const t of byDate) if (t.city && !cities.includes(t.city)) cities.push(t.city);
  return {
    tours: tourRows.length, starts_on: dates[0] ?? null, ends_on: dates.at(-1) ?? null, cities,
    matches: ms.length, finished: ms.filter((m) => m.status === 'finished').length,
  };
}

const toursOf = (x: Exec, divisionIds: string[]) =>
  divisionIds.length ? x.select().from(tours).where(inArray(tours.divisionId, divisionIds)).orderBy(asc(tours.number), asc(tours.id)) : Promise.resolve([] as s.Tour[]);
const matchesOfTours = (x: Exec, tourIds: string[]) =>
  tourIds.length ? x.select().from(teamMatches).where(inArray(teamMatches.tourId, tourIds)).orderBy(asc(teamMatches.id)) : Promise.resolve([] as s.TeamMatch[]);

/** Лиги сезона по умолчанию Django: розыгрыш, уровень. */
const divisionsOf = (x: Exec, seasonIds: string[]) =>
  seasonIds.length ? x.select().from(divisions).where(inArray(divisions.seasonId, seasonIds)).orderBy(asc(divisions.gender), asc(divisions.level), asc(divisions.id)) : Promise.resolve([] as s.Division[]);

async function divisionRow(x: Exec, d: s.Division, season: s.Season) {
  const tr = await toursOf(x, [d.id]);
  const [{ n }] = await x.select({ n: count() }).from(teams).where(and(eq(teams.divisionId, d.id), eq(teams.status, s.ACCEPTED)));
  return { ...divisionData(d, season), teams: n, ...calendar(tr, await matchesOfTours(x, tr.map((t) => t.id))) };
}

async function seasonRow(x: Exec, season: s.Season) {
  const ds = await divisionsOf(x, [season.id]);
  const ids = ds.map((d) => d.id);
  const ts = ids.length ? await x.select({ status: teams.status }).from(teams).where(inArray(teams.divisionId, ids)) : [];
  const tr = await toursOf(x, ids);
  const ms = await matchesOfTours(x, tr.map((t) => t.id));
  return {
    id: season.id, year: season.year, name: season.name, closed: season.closed,
    registration: { open: season.registrationOpen, until: season.registrationUntil, active: s.registrationActive(season) },
    leagues: ds.length,
    teams: ts.filter((t) => t.status === s.ACCEPTED).length,
    pending: ts.filter((t) => t.status === s.SUBMITTED).length,
    ...calendar(tr, ms),
  };
}

export async function teamData(x: Exec, t: s.Team, clubName?: string) {
  const name = clubName ?? (t.clubId ? (await x.select({ name: clubsClub.name }).from(clubsClub).where(eq(clubsClub.id, t.clubId)))[0]?.name : '') ?? '';
  const [{ n }] = await x.select({ n: count() }).from(members).where(eq(members.teamId, t.id));
  return { status: t.status, decision_comment: t.decisionComment, id: t.id, name: t.name, club_id: t.clubId, club_name: name, members_count: n };
}

export async function people(x: Exec, userIds: string[]) {
  if (!userIds.length) return [];
  const rows = await x.select({ u: usersUser, card: profiles }).from(usersUser).leftJoin(profiles, eq(profiles.userId, usersUser.id)).where(inArray(usersUser.id, userIds));
  const byId = new Map(rows.map((r) => [r.u.id, r]));
  return userIds.map((id) => byId.get(id)!).filter(Boolean).map(({ u, card }) => ({ id: u.id, name: u.name, region: card ? card.region : '', rating: card ? card.value : null, avatar: fileUrl(u.avatar), sex: card?.sex ?? null, birth_year: card?.birthYear ?? null }));
}

async function matchData(x: Exec, ms: s.TeamMatch[]) {
  const teamIds = [...new Set(ms.flatMap((m) => [m.teamAId, m.teamBId]))];
  const names = new Map(teamIds.length ? (await x.select({ id: teams.id, name: teams.name }).from(teams).where(inArray(teams.id, teamIds))).map((t) => [t.id, t.name]) : []);
  const refIds = [...new Set(ms.map((m) => m.refereeId).filter((v): v is string => !!v))];
  const refs = new Map(refIds.length ? (await x.select({ id: usersUser.id, name: usersUser.name }).from(usersUser).where(inArray(usersUser.id, refIds))).map((u) => [u.id, u.name]) : []);
  // Идущая встреча ✳ 30.12.2026 («Столы»): какая личная встреча на столе, кто играет и счёт её партий.
  const running = ms.filter((m) => m.status === 'live');
  const rules = running.length ? s.toRules(await s.activeRules(x)) : null;
  const [order, wins] = rules ? [engine.rubberOrder(rules), rules.winsNeeded] : [[], 0];
  const onTable = new Map(running.map((m) => {
    const points = m.points as [number, number][][];
    // Все сыграны, но не подтверждены — на столе последняя.
    const decided = Math.max(m.rubbersA, m.rubbersB) === wins;
    const index = (m.rubbers as unknown[]).length - (decided ? 1 : 0);
    return [m.id, { index, a: (m.lineupA as string[])[order[index][0]], b: (m.lineupB as string[])[order[index][1]], games: points[index] ?? [] }];
  }));
  // Кто вышел на встречу — из расстановок: до начала их нет, состав соперника не раскрывается.
  const lineup = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  const faces = new Map((await people(x, [...new Set(ms.flatMap((m) => [...lineup(m.lineupA), ...lineup(m.lineupB)]))])).map((p) => [p.id, p]));
  const who = (v: unknown) => lineup(v).flatMap((id) => faces.get(id) ?? []);
  const live = (id: number) => {
    const v = onTable.get(id);
    return v ? { index: v.index, a: faces.get(v.a) ?? null, b: faces.get(v.b) ?? null, games: v.games } : null;
  };
  return ms.map((m) => ({
    id: m.id, tour_id: m.tourId, status: m.status, points: m.points, live: live(m.id),
    team_a: { id: m.teamAId, name: names.get(m.teamAId) }, team_b: { id: m.teamBId, name: names.get(m.teamBId) },
    rubbers_a: m.rubbersA, rubbers_b: m.rubbersB, winner: m.winner, no_show: m.noShow, rubbers: m.rubbers, lineup_a: m.lineupA, lineup_b: m.lineupB, people_a: who(m.lineupA), people_b: who(m.lineupB),
    round_number: m.roundNumber, table: m.table, scheduled_at: isoPy(m.scheduledAt),
    referee: m.refereeId ? { id: m.refereeId, name: refs.get(m.refereeId) } : null,
  }));
}

/** Встречи участнику. `people_*` — кто вышел на встречу, когда счёт внесён; до того — отмеченные на тур игроки только своих
 *  команд (`own`): чужой состав до игры не показываем ✳ 29.12.2026. */
async function participantMatch(x: Exec, ms: s.TeamMatch[], own: string[]) {
  const base = await matchData(x, ms);
  const tourIds = [...new Set(ms.map((m) => m.tourId))];
  const ctx = new Map(tourIds.length ? (await x.select({ t: tours, d: divisions, season: seasons }).from(tours).innerJoin(divisions, eq(divisions.id, tours.divisionId))
    .innerJoin(seasons, eq(seasons.id, divisions.seasonId)).where(inArray(tours.id, tourIds))).map((r) => [r.t.id, r]) : []);
  const marks = tourIds.length && own.length ? await x.select().from(tourSquads).where(and(inArray(tourSquads.tourId, tourIds), inArray(tourSquads.teamId, own))) : [];
  const side = (m: s.TeamMatch, teamId: string, lineup: unknown) =>
    Array.isArray(lineup) && lineup.length ? lineup.map(String) : m.status === 'finished' ? [] : marks.filter((k) => k.tourId === m.tourId && k.teamId === teamId).map((k) => k.userId);
  const sides = ms.map((m) => [side(m, m.teamAId, m.lineupA), side(m, m.teamBId, m.lineupB)]);
  // Чья победа — своя; обе команды свои или обе чужие (судья) — ничья сторона.
  const ownSide = (m: s.TeamMatch) => { const [a, b] = [own.includes(m.teamAId), own.includes(m.teamBId)]; return a === b ? '' : a ? 'a' : 'b'; };
  const byId = new Map((await people(x, [...new Set(sides.flat(2))])).map((p) => [p.id, p]));
  const who = (list: string[]) => list.flatMap((id) => byId.get(id) ?? []);
  return base.map((m, i) => {
    const c = ctx.get(ms[i].tourId)!;
    return {
      ...m, tour: { id: c.t.id, number: c.t.number, city: c.t.city }, division: { id: c.d.id, name: c.d.name, gender: c.d.gender }, season_name: c.season.name,
      people_a: who(sides[i][0]), people_b: who(sides[i][1]), own_side: ownSide(ms[i]),
    };
  });
}

// ── Правила ──────────────────────────────────────────────────────────

/** GET /api/league/rules/ — открыто всем. */
export const rulesRoute = withUser(async () => json(rulesData(await s.activeRules(db()))));

/** PATCH /api/league/rules/ — председатель ГСК; правила проверяются как `full_clean` и разбор порядка встреч. */
export const rulesPatchRoute = withUser(async (request, _ctx, user) => {
  const x = db();
  if (!(await s.runsTours(x, user))) return denied(user);
  const current = await s.activeRules(x);
  const data = await readData(request);
  const next: s.RulesRow = { ...current };
  try {
    for (const [wire, key] of RULE_FIELDS) {
      if (!(wire in data)) continue;
      if (key === 'order') {
        const v = data[wire];
        if (typeof v !== 'string' || !v.trim() || [...v].length > 80) throw new Error('order');
        next.order = v;
      } else {
        const n = pyInt(data[wire]);
        if (n < 0 || n > 32767) throw new Error(key);
        (next as Record<string, unknown>)[key] = n;
      }
    }
    engine.rubberOrder(next);
  } catch {
    return json({ detail: 'Правила не сходятся: проверьте порядок встреч и числа.' }, { status: 400 });
  }
  const { id, ...values } = next;
  const [saved] = await x.update(rulesTable).set(values).where(eq(rulesTable.id, id)).returning();
  return json(rulesData(saved));
});

// ── Сезоны и лиги ────────────────────────────────────────────────────

const allSeasons = (x: Exec) => x.select().from(seasons).orderBy(desc(seasons.year), desc(seasons.createdAt), desc(seasons.id));

/** GET /api/league/seasons/ */
export const seasonsRoute = withUser(async () => {
  const x = db();
  const out = [];
  for (const season of await allSeasons(x)) out.push(await seasonRow(x, season));
  return json(out);
});

/** POST /api/league/seasons/ */
export const seasonCreateRoute = withLogin(async (request, _ctx, user) => {
  const d = await readData(request);
  return run(async (x) => json(await seasonRow(x, await s.createSeason(x, d.year, d.name ?? '', d.registration_until || null, user)), { status: 201 }));
});

/** GET /api/league/seasons/<id>/ — сезон, лиги с турами и состоянием, команды всех лиг. */
export const seasonRoute = withUser(async (_request, ctx: Ctx, user) => {
  const x = db();
  const season = await s.seasonOf(x, (await ctx.params).pk);
  if (!season) return notFound();
  const ds = await divisionsOf(x, [season.id]);
  const divisionsOut = [];
  for (const d of ds) {
    const tr = await toursOf(x, [d.id]);
    const ms = await matchesOfTours(x, tr.map((t) => t.id));
    divisionsOut.push({
      ...(await divisionRow(x, d, season)),
      tour_list: tr.map((t) => {
        const [state, problem] = s.tourState(t, ms.filter((m) => m.tourId === t.id));
        return { id: t.id, number: t.number, city: t.city, starts_on: t.startsOn, state, problem };
      }),
    });
  }
  const ids = ds.map((d) => d.id);
  const teamRows = ids.length ? await x.select({ t: teams, club: clubsClub.name, d: divisions, by: usersUser.name }).from(teams)
    .leftJoin(clubsClub, eq(clubsClub.id, teams.clubId)).innerJoin(divisions, eq(divisions.id, teams.divisionId))
    .leftJoin(usersUser, eq(usersUser.id, teams.submittedById)).where(inArray(teams.divisionId, ids))
    .orderBy(asc(divisions.gender), asc(divisions.level), asc(teams.name), asc(teams.id)) : [];
  const grants = await grantsFor(x, user);
  const counts = new Map(ids.length ? (await x.select({ team: members.teamId, n: count() }).from(members).innerJoin(teams, eq(teams.id, members.teamId))
    .where(inArray(teams.divisionId, ids)).groupBy(members.teamId)).map((r) => [r.team, r.n]) : []);
  return json({
    ...(await seasonRow(x, season)),
    divisions: divisionsOut,
    // Непринятые заявки — только тем, кто их проверяет, и только своих лиг; черновики — никому, кроме команды ✳ 29.12.2026.
    team_list: teamRows.filter(({ t }) => t.status === s.ACCEPTED || (t.status !== s.DRAFT && allows(grants, 'applications', 'view', t.divisionId))).map(({ t, club, d, by }) => ({
      id: t.id, name: t.name, club_name: club ?? '', division_id: t.divisionId, division_name: d.name, gender: d.gender, members: counts.get(t.id) ?? 0,
      status: t.status, decision_comment: allows(grants, 'applications', 'view', t.divisionId) ? t.decisionComment : '', submitted_by: by ?? '',
    })),
  });
});

/** PATCH /api/league/seasons/<id>/ */
export const seasonPatchRoute = withLogin(async (request, ctx: Ctx, user) => {
  const season = await s.seasonOf(db(), (await ctx.params).pk);
  if (!season) return notFound();
  const d = await readData(request);
  // «Завершён» — тем же путём, что «Закрыть сезон» и «Вернуть сезон»: с итогами (LEAGUE.md «Итоги сезона»).
  const { closed, ...rest } = d;
  return run(async (x) => {
    let current = season;
    if (closed !== undefined && !truthy(closed)) current = await closing.setClosed(x, current, false, user);
    current = await s.updateSeason(x, current, rest, user);
    if (closed !== undefined && truthy(closed)) current = await closing.setClosed(x, current, true, user);
    return json(await seasonRow(x, current));
  });
});

/** GET /api/league/seasons/<id>/results/ — итоги сезона: записанные или предпросмотр. */
export const seasonResultsRoute = withUser(async (_request, ctx: Ctx) => {
  const x = db();
  const season = await s.seasonOf(x, (await ctx.params).pk);
  if (!season) return notFound();
  return json(await closing.resultsView(x, season));
});

const seasonAction = (work: (x: Exec, season: s.Season, user: User) => Promise<unknown>) =>
  withLogin(async (_request, ctx: Ctx, user) => {
    const season = await s.seasonOf(db(), (await ctx.params).pk);
    if (!season) return notFound();
    return run(async (x) => {
      await work(x, season, user);
      return json(await closing.resultsView(x, (await s.seasonOf(x, season.id))!));
    });
  });

/** POST /api/league/seasons/<id>/close/ — закрыть сезон с итогами. */
export const seasonCloseRoute = seasonAction((x, season, user) => closing.closeSeason(x, season, user));

/** POST /api/league/seasons/<id>/reopen/ — вернуть сезон: итоги стираются. */
export const seasonReopenRoute = seasonAction((x, season, user) => closing.reopenSeason(x, season, user));

/** GET /api/league/divisions/?season=<год> */
export const divisionsRoute = withUser(async (request) => {
  const x = db();
  const yearParam = new URL(request.url).searchParams.get('season');
  const rows = await x.select({ d: divisions, season: seasons }).from(divisions).innerJoin(seasons, eq(seasons.id, divisions.seasonId))
    .where(yearParam ? (/^\d+$/.test(yearParam) ? eq(seasons.year, Number(yearParam)) : eq(seasons.year, -1)) : undefined)
    .orderBy(desc(seasons.year), asc(divisions.gender), asc(divisions.level), asc(divisions.id));
  const out = [];
  for (const { d, season } of rows) out.push(await divisionRow(x, d, season));
  return json(out);
});

/** POST /api/league/divisions/ {season_id, gender, name, level} */
export const divisionCreateRoute = withLogin(async (request, _ctx, user) => {
  const data = await readData(request);
  const season = typeof data.season_id === 'string' ? await s.seasonOf(db(), data.season_id) : null;
  if (!season) return notFound();
  return run(async (x) => json(divisionData(await s.createDivision(x, season, data.gender, data.name ?? '', data.level, user), season), { status: 201 }));
});

export async function divisionContext(x: Exec, id: string) {
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return null;
  const [row] = await x.select({ d: divisions, season: seasons }).from(divisions).innerJoin(seasons, eq(seasons.id, divisions.seasonId)).where(eq(divisions.id, id));
  return row ?? null;
}

/** GET /api/league/divisions/<id>/ — лига: команды, туры, таблица. */
export const divisionRoute = withUser(async (_request, ctx: Ctx, user) => {
  const x = db();
  const c = await divisionContext(x, (await ctx.params).pk);
  if (!c) return notFound();
  const teamRows = await x.select({ t: teams, club: clubsClub.name }).from(teams).leftJoin(clubsClub, eq(clubsClub.id, teams.clubId))
    .where(eq(teams.divisionId, c.d.id)).orderBy(asc(teams.createdAt), asc(teams.id));
  const name = new Map(teamRows.map(({ t }) => [t.id, t.name]));
  const tr = await toursOf(x, [c.d.id]);
  const ms = await matchesOfTours(x, tr.map((t) => t.id));
  const teamsOut = [];
  const inside = await allowed(x, user, 'applications', 'view', c.d.id);
  for (const { t, club } of teamRows) {
    if (t.status === s.ACCEPTED || (inside && t.status !== s.DRAFT)) teamsOut.push({ ...(await teamData(x, t, club ?? '')), ...(inside ? {} : { decision_comment: '' }) });
  }
  return json({
    ...divisionData(c.d, c.season),
    teams: teamsOut,
    tours: tr.map((t) => {
      const mine = ms.filter((m) => m.tourId === t.id);
      const [state, problem] = s.tourState(t, mine);
      return { id: t.id, number: t.number, city: t.city, starts_on: t.startsOn, state, problem, matches: mine.length, finished: mine.filter((m) => m.status === 'finished').length };
    }),
    table: (await s.table(x, c.d)).map((r) => ({
      place: r.place, team_id: r.team, team: name.get(r.team), played: r.played, won: r.won, lost: r.lost, no_shows: r.noShows, points: r.points,
      rubbers_for: r.rubbersFor, rubbers_against: r.rubbersAgainst, games_for: r.gamesFor, games_against: r.gamesAgainst,
    })),
  });
});

/** Клуб заявки: `null` — без клуба, `undefined` — такого нет. */
async function clubOf(id: unknown) {
  if (id === undefined || id === null || id === '') return null;
  if (typeof id !== 'string' || !/^[0-9a-f-]{32,36}$/i.test(id)) return undefined;
  return (await db().select().from(clubsClub).where(eq(clubsClub.id, id)))[0];
}

/** GET /api/league/divisions/<id>/candidates/?q=&club_id=&from= — кого взять в новую команду ✳ (29.12.2026): тем, кто может её
 *  заявить. `from` — игроки своей прошлой команды, которых ещё можно взять. */
export const divisionCandidatesRoute = withLogin(async (request, ctx: Ctx, user) => {
  const c = await divisionContext(db(), (await ctx.params).pk);
  if (!c) return notFound();
  const query = new URL(request.url).searchParams;
  const club = await clubOf(query.get('club_id'));
  if (club === undefined) return notFound();
  return run(async (x) => {
    await s.registerCheck(x, c.d, c.season, club, user);
    const at = { season: c.season, division: c.d };
    const from = query.get('from');
    return json(await people(x, from ? await t.earlierRoster(x, at, from, user) : (await s.memberCandidates(x, at, query.get('q') ?? '')).map((u) => u.id)));
  });
});

/** POST /api/league/divisions/<id>/teams/ {club_id?, name, country?, city?, players?, copy_from?} — команда клуба или, без `club_id`, команда
 *  представителя. `players` — id выбранных игроков, `copy_from` — прошлая команда, чьих официальных лиц взять ✳ 29.12.2026. */
export const divisionTeamsRoute = withLogin(async (request, ctx: Ctx, user) => {
  const c = await divisionContext(db(), (await ctx.params).pk);
  if (!c) return notFound();
  const data = await readData(request);
  const club = await clubOf(data.club_id);
  if (club === undefined) return notFound();
  return run(async (x) => {
    const team = await s.registerTeam(x, c.d, c.season, club, data.name ?? '', user, data.city, data.country);
    const created = (await s.teamContext(x, team.id))!;
    if (data.players) await t.addPlayers(x, created, data.players, user);
    if (data.copy_from) await t.copyOfficials(x, created, data.copy_from, user);
    return json(await teamData(x, team, club?.name), { status: 201 });
  });
});

/** POST /api/league/divisions/<id>/tours/ {number, city, starts_on} — тур с встречами по круговой. */
export const divisionToursRoute = withLogin(async (request, ctx: Ctx, user) => {
  const c = await divisionContext(db(), (await ctx.params).pk);
  if (!c) return notFound();
  const data = await readData(request);
  let number: number;
  try { number = pyInt(data.number); } catch { return json({ detail: 'Номер тура — числом.' }, { status: 400 }); }
  return run(async (x) => {
    const tour = await s.createTour(x, c.d, c.season, number, data.city ?? '', data.starts_on || null, user);
    const [{ n }] = await x.select({ n: count() }).from(teamMatches).where(eq(teamMatches.tourId, tour.id));
    return json({ id: tour.id, number: tour.number, matches: n }, { status: 201 });
  });
});

// ── Команды ──────────────────────────────────────────────────────────

const teamAction = (work: (x: Exec, c: s.TeamContext, data: Record<string, unknown>, user: User) => Promise<s.Team>) =>
  withLogin(async (request, ctx: Ctx, user) => {
    const c = await s.teamContext(db(), (await ctx.params).pk);
    if (!c) return notFound();
    const data = await readData(request);
    return run(async (x) => json(await teamData(x, await work(x, c, data, user), c.club?.name)));
  });

/** POST /api/league/teams/<id>/decide/ {decision, comment} */
export const teamDecideRoute = teamAction((x, c, d, user) => t.decideTeam(x, c, d.decision, d.comment ?? '', user));

/** POST /api/league/teams/<id>/members/ {user_id} */
export const teamMembersRoute = withLogin(async (request, ctx: Ctx, user) => {
  const c = await s.teamContext(db(), (await ctx.params).pk);
  if (!c) return notFound();
  const data = await readData(request);
  const [target] = typeof data.user_id === 'string' && /^[0-9a-f-]{32,36}$/i.test(data.user_id) ? await db().select().from(usersUser).where(eq(usersUser.id, data.user_id)) : [];
  if (!target) return notFound();
  return run(async (x) => {
    await s.addMember(x, c, target, user);
    return json((await people(x, [target.id]))[0], { status: 201 });
  });
});

/** DELETE /api/league/teams/<id>/members/<user_id>/ */
export const teamMemberRoute = withLogin(async (_request, ctx: UserCtx, user) => {
  const { pk, userId } = await ctx.params;
  const c = await s.teamContext(db(), pk);
  if (!c) return notFound();
  return run(async (x) => {
    await s.removeMember(x, c, userId, user);
    return noContent();
  });
});

/** GET /api/league/teams/<id>/candidates/?q= */
export const teamCandidatesRoute = withLogin(async (request, ctx: Ctx, user) => {
  const x = db();
  const c = await s.teamContext(x, (await ctx.params).pk);
  if (!c) return notFound();
  const refusal = await s.squadRefusal(x, c, user);
  if (refusal) return json({ detail: refusal }, { status: 403 });
  const found = await s.memberCandidates(x, c, new URL(request.url).searchParams.get('q') ?? '');
  return json(await people(x, found.map((u) => u.id)));
});

/** GET /api/league/my/ — кабинет администратора клуба: клубы, команды, расписание, открытые сезоны. ✳ (30.11.2026)
 *  И руководителя клуба (flows/23 Э23.3): его клубы тоже; состав ему на чтение (`can_edit` — по правилу состава),
 *  «Подать снова» — только администратору. */
export const myRoute = withLogin(async (_request, _ctx, user) => {
  const x = db();
  const headed = await headClubIds(x, user.id);
  const clubs = await x.selectDistinct({ id: clubsClub.id, name: clubsClub.name }).from(clubsClub).leftJoin(clubsClubadmin, and(eq(clubsClubadmin.clubId, clubsClub.id), eq(clubsClubadmin.userId, user.id)))
    .where(headed.length ? or(eq(clubsClubadmin.userId, user.id), inArray(clubsClub.id, headed)) : eq(clubsClubadmin.userId, user.id)).orderBy(asc(clubsClub.name), asc(clubsClub.id));
  const clubIds = [...new Set(clubs.map((c) => c.id))];
  // Команды клубов, свои (представитель) и те, к которым дан доступ тренеру ✳ 29.12.2026.
  const own = await myTeamIds(x, user);
  const mine = or(...(clubIds.length ? [inArray(teams.clubId, clubIds)] : []), ...(own.length ? [inArray(teams.id, own)] : []));
  const teamRows = mine ? await x.select({ team: teams, division: divisions, season: seasons, club: clubsClub }).from(teams)
    .innerJoin(divisions, eq(divisions.id, teams.divisionId)).innerJoin(seasons, eq(seasons.id, divisions.seasonId)).leftJoin(clubsClub, eq(clubsClub.id, teams.clubId))
    .where(mine).orderBy(desc(seasons.year), asc(teams.name), asc(teams.id)) : [];
  const teamsOut = [];
  for (const c of teamRows) {
    const data = await teamData(x, c.team, c.club?.name ?? '');
    const side = await sideOf(x, user, c.team);
    teamsOut.push({
      ...data, members: data.members_count, season_id: c.season.id, season_name: c.season.name, division_id: c.division.id, division_name: c.division.name,
      gender: c.division.gender, registration_active: s.registrationActive(c.season), can_edit: (await s.squadRefusal(x, c, user)) === null,
      can_resubmit: side === 'owner' && c.team.status === s.REJECTED && s.registrationActive(c.season), side, payment_status: c.team.paymentStatus,
    });
  }
  // Команда, в составе которой человек играет: где он заявлен, на какие туры отмечен ✳ 29.12.2026. Черновик игрок не видит.
  const playedRows = await x.select({ team: teams, division: divisions, season: seasons }).from(members).innerJoin(teams, eq(teams.id, members.teamId)).innerJoin(divisions, eq(divisions.id, teams.divisionId))
    .innerJoin(seasons, eq(seasons.id, divisions.seasonId)).where(eq(members.userId, user.id)).orderBy(desc(seasons.year));
  const played = [];
  for (const c of playedRows.filter((p) => p.team.status !== s.DRAFT)) {
    const list = c.team.status === s.ACCEPTED ? await x.select().from(tours).where(eq(tours.divisionId, c.division.id)).orderBy(asc(tours.number)) : [];
    const marks = list.length ? await x.select().from(tourSquads).where(and(eq(tourSquads.teamId, c.team.id), inArray(tourSquads.tourId, list.map((v) => v.id)))) : [];
    played.push({
      id: c.team.id, name: c.team.name, status: c.team.status, division_name: c.division.name, season_name: c.season.name,
      tours: list.map((v) => {
        const of = marks.filter((m) => m.tourId === v.id);
        return { id: v.id, number: v.number, city: v.city, starts_on: v.startsOn, marked: of.length ? of.some((m) => m.userId === user.id) : null };
      }),
    });
  }
  const sched = await schedule.participantMatches(x, user);
  const openSeasons = (await allSeasons(x)).filter((season) => !season.closed && season.registrationOpen && s.registrationActive(season));
  const seasonsOut = [];
  for (const season of openSeasons) {
    seasonsOut.push({
      id: season.id, name: season.name, registration_until: season.registrationUntil,
      divisions: (await divisionsOf(x, [season.id])).map((d) => ({ id: d.id, name: d.name, gender: d.gender, level: d.level, fee: d.fee })),
    });
  }
  const limits = await s.activeRules(x);
  return json({
    squad: { min: limits.squadMin, max: limits.squadMax },
    clubs: clubs.filter((c, i) => clubs.findIndex((o) => o.id === c.id) === i),
    teams: teamsOut,
    played,
    matches: await participantMatch(x, sched.matches, sched.own),
    judging: await participantMatch(x, sched.judging, []),
    chief_tours: await protocol.chiefTours(x, user),
    seasons: seasonsOut,
  });
});

// ── Туры ─────────────────────────────────────────────────────────────

/** GET /api/league/tours/<id>/ — тур, встречи, расписание. */
export const tourRoute = withUser(async (_request, ctx: Ctx, user) => {
  const x = db();
  const found = await schedule.tourContext(x, (await ctx.params).pk);
  if (!found) return notFound();
  const c = await protocol.settleIfDue(found);
  return json({
    id: c.tour.id, number: c.tour.number, city: c.tour.city, starts_on: c.tour.startsOn, division: divisionData(c.division, c.season),
    matches: await matchData(x, await matchesOfTours(x, [c.tour.id])), schedule: await schedule.snapshot(x, c, user),
    protocol: await protocol.view(x, c, user),
  });
});

/** POST /api/league/tours/<id>/chief/ {user_id | null} — главный судья тура (федерация). */
export const tourChiefRoute = withLogin(async (request, ctx: Ctx, user) => {
  const c = await schedule.tourContext(db(), (await ctx.params).pk);
  if (!c) return notFound();
  const data = await readData(request);
  const id = data.user_id;
  const [target] = typeof id === 'string' && /^[0-9a-f-]{32,36}$/i.test(id) ? await db().select().from(usersUser).where(eq(usersUser.id, id)) : [];
  if (id !== null && id !== undefined && id !== '' && !target) return notFound();
  return run(async (x) => {
    await protocol.setChief(x, c, target ?? null, user);
    return json(await protocol.view(x, (await schedule.tourContext(x, c.tour.id))!, user));
  });
});

/** GET /api/league/tours/<id>/chief/candidates/?q= — федерации. */
export const tourChiefCandidatesRoute = withLogin(async (request, ctx: Ctx, user) => {
  const x = db();
  const c = await schedule.tourContext(x, (await ctx.params).pk);
  if (!c) return notFound();
  if (!(await s.runsTours(x, user))) return json({ detail: 'Главного судью тура назначает администратор Лиги или менеджер турниров.' }, { status: 403 });
  return json((await protocol.chiefCandidates(x, c, new URL(request.url).searchParams.get('q') ?? '')).map((u) => ({ id: u.id, name: u.name })));
});

/** POST /api/league/tours/<id>/protocol/close/ — закрыть протокол тура (главный судья тура). */
export const tourProtocolCloseRoute = withLogin(async (_request, ctx: Ctx, user) => {
  const c = await schedule.tourContext(db(), (await ctx.params).pk);
  if (!c) return notFound();
  return run(async (x) => {
    const [locked] = await x.select().from(tours).where(eq(tours.id, c.tour.id)).for('update');
    await protocol.closeProtocol(x, { ...c, tour: locked }, user);
    return json(await protocol.view(x, (await schedule.tourContext(x, c.tour.id))!, user));
  });
});

const tourAction = (work: (x: Exec, c: schedule.TourContext, data: Record<string, unknown>, user: User) => Promise<void>) =>
  withLogin(async (request, ctx: Ctx, user) => {
    const c = await schedule.tourContext(db(), (await ctx.params).pk);
    if (!c) return notFound();
    const data = await readData(request);
    return run(async (x) => {
      await work(x, c, data, user);
      return json(await schedule.snapshot(x, (await schedule.tourContext(x, c.tour.id))!, user));
    });
  });

/** POST /api/league/tours/<id>/schedule/build/ {tables, match_minutes, days, no_table_referees?} */
export const tourBuildRoute = tourAction((x, c, d, user) => schedule.build(x, c, { tables: d.tables, matchMinutes: d.match_minutes, days: d.days, noTableReferees: d.no_table_referees }, user));

/** POST /api/league/tours/<id>/schedule/settings/ {no_table_referees} */
export const tourSettingsRoute = tourAction((x, c, d, user) => schedule.setNoTableReferees(x, c, d.no_table_referees, user));

/** POST /api/league/tours/<id>/schedule/finalize/ */
export const tourFinalizeRoute = tourAction((x, c, _d, user) => schedule.finalize(x, c, user));

/** GET /api/league/tours/<id>/referees/ */
export const tourRefereesRoute = withLogin(async (_request, ctx: Ctx) => {
  const x = db();
  const c = await schedule.tourContext(x, (await ctx.params).pk);
  if (!c) return notFound();
  return json((await schedule.tourRefereeUsers(x, c.tour.id)).map((u) => ({ id: u.id, name: u.name })));
});

/** POST /api/league/tours/<id>/referees/ {user_id} */
export const tourRefereeAddRoute = withLogin(async (request, ctx: Ctx, user) => {
  const c = await schedule.tourContext(db(), (await ctx.params).pk);
  if (!c) return notFound();
  const data = await readData(request);
  const [target] = typeof data.user_id === 'string' && /^[0-9a-f-]{32,36}$/i.test(data.user_id) ? await db().select().from(usersUser).where(eq(usersUser.id, data.user_id)) : [];
  if (!target) return notFound();
  return run(async (x) => {
    await schedule.addReferee(x, c, target, user);
    return json({ id: target.id, name: target.name }, { status: 201 });
  });
});

/** DELETE /api/league/tours/<id>/referees/<user_id>/ */
export const tourRefereeRemoveRoute = withLogin(async (_request, ctx: UserCtx, user) => {
  const { pk, userId } = await ctx.params;
  const c = await schedule.tourContext(db(), pk);
  if (!c) return notFound();
  return run(async (x) => {
    await schedule.removeReferee(x, c, userId, user);
    return noContent();
  });
});

/** GET /api/league/tours/<id>/referees/candidates/?q= — федерации. */
export const tourRefereeCandidatesRoute = withLogin(async (request, ctx: Ctx, user) => {
  const x = db();
  const c = await schedule.tourContext(x, (await ctx.params).pk);
  if (!c) return notFound();
  if (!(await s.runsTours(x, user))) return json({ detail: 'Судей тура назначает федерация.' }, { status: 403 });
  return json((await schedule.refereeCandidates(x, c, new URL(request.url).searchParams.get('q') ?? '')).map((u) => ({ id: u.id, name: u.name })));
});

// ── Командные встречи ────────────────────────────────────────────────

/** PATCH /api/league/team-matches/<id>/schedule/ {table, scheduled_at, referee_id} */
export const matchScheduleRoute = withLogin(async (request, ctx: Ctx, user) => {
  const m = await s.matchContext(db(), (await ctx.params).pk);
  if (!m) return notFound();
  const d = await readData(request);
  return run(async (x) => {
    const c = { tour: m.tour, division: m.division, season: m.season };
    const saved = await schedule.editMatch(x, c, m.match, { table: d.table, scheduledAt: d.scheduled_at, refereeId: d.referee_id }, user);
    return json((await matchData(x, [saved]))[0]);
  });
});

/** GET /api/league/team-matches/<id>/ — встреча, составы, порядок встреч и правила. */
async function matchDetail(x: Exec, m: s.MatchContext, user: User | null) {
  // Выбирать — из отмеченных на тур; кто уже стоит в расстановке, остаётся виден.
  const squad = async (teamId: string, lineup: unknown) => {
    const all = (await x.select({ u: members.userId }).from(members).where(eq(members.teamId, teamId)).orderBy(asc(members.id))).map((r) => r.u);
    const marked = await scoring.markedFor(x, m.tour.id, teamId);
    return people(x, [...new Set([...(marked.length ? all.filter((u) => marked.includes(u)) : all), ...(lineup as string[])])]);
  };
  const rules = await s.activeRules(x);
  return {
    ...(await matchData(x, [m.match]))[0], squad_a: await squad(m.match.teamAId, m.match.lineupA), squad_b: await squad(m.match.teamBId, m.match.lineupB),
    order: engine.rubberOrder(rules), rules: rulesData(rules), can_live: (await scoring.liveRefusal(x, m, user)) === null,
    tour: { id: m.tour.id, number: m.tour.number, city: m.tour.city }, division_name: m.division.name,
  };
}

export const matchRoute = withUser(async (_request, ctx: Ctx, user) => {
  const x = db();
  const m = await s.matchContext(x, (await ctx.params).pk);
  return m ? json(await matchDetail(x, m, user)) : notFound();
});

/** POST /api/league/team-matches/<id>/live/ {action: start | game | submit, …} — счёт со стола ✳ 30.12.2026. */
export const matchLiveRoute = withLogin(async (request, ctx: Ctx, user) => {
  const m = await s.matchContext(db(), (await ctx.params).pk);
  if (!m) return notFound();
  const d = await readData(request);
  return run(async (x) => json(await matchDetail(x, { ...m, match: await scoring.act(x, m, user, d) }, user)));
});

/** POST /api/league/team-matches/<id>/result/ {lineup_a, lineup_b, rubbers} */
export const matchResultRoute = withLogin(async (request, ctx: Ctx, user) => {
  const m = await s.matchContext(db(), (await ctx.params).pk);
  if (!m) return notFound();
  const d = await readData(request);
  return run(async (x) => json((await matchData(x, [await s.recordResult(x, m, d.lineup_a, d.lineup_b, d.rubbers, user)]))[0]));
});

/** POST /api/league/team-matches/<id>/no-show/ {absent} */
export const matchNoShowRoute = withLogin(async (request, ctx: Ctx, user) => {
  const m = await s.matchContext(db(), (await ctx.params).pk);
  if (!m) return notFound();
  const d = await readData(request);
  return run(async (x) => json((await matchData(x, [await s.recordNoShow(x, m, d.absent ?? '', user)]))[0]));
});

