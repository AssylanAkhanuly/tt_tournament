import 'server-only';

import { and, asc, eq, inArray, ne, notInArray, ilike, or } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  leagueLeaguedivision as divisions, leagueLeagueseason as seasons, leagueLeaguetour as tours, leagueLeaguetourReferees as tourReferees,
  leagueTeammatch as teamMatches, leagueTeammember as members, usersRole, usersUser,
} from '../db/schema';
import type { User } from '../auth/session';
import { pyInt } from '../http/py';
import * as ts from '../tournaments/schedule';
import { myTeamIds } from './access';
import { LeagueError, runsTours, seasonPlayers, type Season, type TeamMatch, type Tour } from './services';

/* Расписание тура Лиги ✳ (перенос back/league/schedule.py — 29.11.2026; LEAGUE.md «Расписание тура»). Ход
   тот же, что у турнира: параметры → черновик (встречи по кругам, время, стол, судья) → правка → «Отправить».
   Встреча занимает один стол и одного судью; длительность по умолчанию — 120 минут (наши, подлежат
   утверждению). Чистая часть общая с турниром: `roundRobinRounds`, `assignSlots`, `playSlots`. */

export const NONE = 'none';
export const DRAFT = 'draft';
export const FINAL = 'final';

async function staff(x: Exec, by: User) {
  if (!(await runsTours(x, by))) throw new LeagueError('Расписание тура ведёт администратор Лиги или менеджер турниров.', 403);
}

function openSeason(s: Season) {
  if (s.closed) throw new LeagueError('Сезон завершён — изменения закрыты.');
}

function draftOnly(tour: Tour) {
  if (tour.scheduleStatus === FINAL) throw new LeagueError('Расписание отправлено — его уже не изменить.');
  if (tour.scheduleStatus !== DRAFT) throw new LeagueError('Сначала сформируйте расписание.');
}

/** Игровые дни по умолчанию — день тура с часами по умолчанию турнира. */
export function tourDays(tour: Tour): ts.PlayDay[] {
  if (!tour.startsOn) throw new LeagueError('У тура нет даты — задайте игровые дни.');
  return [{ date: tour.startsOn, start: ts.DEFAULT_DAY[0], end: ts.DEFAULT_DAY[1] }];
}

const asLeague = <T>(work: () => T): T => {
  try {
    return work();
  } catch (e) {
    if (e instanceof ts.ScheduleError) throw new LeagueError(e.message);
    throw e;
  }
};

/** Тур с лигой и сезоном. */
export async function tourContext(x: Exec, id: string) {
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return null;
  const [row] = await x.select({ tour: tours, division: divisions, season: seasons }).from(tours)
    .innerJoin(divisions, eq(divisions.id, tours.divisionId)).innerJoin(seasons, eq(seasons.id, divisions.seasonId)).where(eq(tours.id, id));
  return row ?? null;
}
export type TourContext = NonNullable<Awaited<ReturnType<typeof tourContext>>>;

/** Судьи стола тура по имени. */
export const tourRefereeUsers = async (x: Exec, tourId: string) =>
  (await x.select({ u: usersUser }).from(tourReferees).innerJoin(usersUser, eq(usersUser.id, tourReferees.userId))
    .where(eq(tourReferees.leaguetourId, tourId)).orderBy(asc(usersUser.name), asc(usersUser.id))).map((r) => r.u);

/** Кого можно назначить судьёй тура: роль «судья», ещё не в туре, не игрок сезона. */
export async function refereeCandidates(x: Exec, c: TourContext, q = '', limit = 30) {
  const exclude = [...(await tourRefereeUsers(x, c.tour.id)).map((u) => u.id), ...(await seasonPlayers(x, c.season.id)).map((p) => p.u)];
  const where = [inArray(usersUser.id, x.select({ id: usersRole.userId }).from(usersRole).where(eq(usersRole.kind, 'referee')))];
  if (exclude.length) where.push(notInArray(usersUser.id, exclude));
  if (q.trim()) where.push(ilike(usersUser.name, `%${q.trim().replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`));
  return x.select().from(usersUser).where(and(...where)).orderBy(asc(usersUser.name), asc(usersUser.id)).limit(limit);
}

export async function addReferee(x: Exec, c: TourContext, user: typeof usersUser.$inferSelect, by: User) {
  await staff(x, by);
  openSeason(c.season);
  if (c.tour.scheduleStatus === FINAL) throw new LeagueError('Расписание отправлено — судей не меняют.');
  if (!(await x.select({ id: usersRole.id }).from(usersRole).where(and(eq(usersRole.userId, user.id), eq(usersRole.kind, 'referee'))).limit(1)).length) {
    throw new LeagueError('Судьёй тура может быть только человек с ролью «судья».');
  }
  if ((await seasonPlayers(x, c.season.id)).some((p) => p.u === user.id)) throw new LeagueError(`${user.name} в составе команды этого сезона — судить тур не может.`);
  const exists = await x.select({ id: tourReferees.id }).from(tourReferees).where(and(eq(tourReferees.leaguetourId, c.tour.id), eq(tourReferees.userId, user.id))).limit(1);
  if (!exists.length) await x.insert(tourReferees).values({ leaguetourId: c.tour.id, userId: user.id });
}

/** Убрать судью; его встречи в черновике остаются без судьи. */
export async function removeReferee(x: Exec, c: TourContext, userId: string, by: User) {
  await staff(x, by);
  openSeason(c.season);
  if (c.tour.scheduleStatus === FINAL) throw new LeagueError('Расписание отправлено — судей не меняют.');
  if (!/^[0-9a-f-]{32,36}$/i.test(userId)) return;
  await x.delete(tourReferees).where(and(eq(tourReferees.leaguetourId, c.tour.id), eq(tourReferees.userId, userId)));
  await x.update(teamMatches).set({ refereeId: null }).where(and(eq(teamMatches.tourId, c.tour.id), eq(teamMatches.refereeId, userId)));
}

/** Встречи тура по кругам («многоугольник» по командам тура); вне круговой — в конец по id. */
function ordered(ms: TeamMatch[]) {
  const teamOrder: string[] = [];
  for (const m of [...ms].sort((a, b) => a.id - b.id)) for (const t of [m.teamAId, m.teamBId]) if (!teamOrder.includes(t)) teamOrder.push(t);
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const byPair = new Map(ms.map((m) => [key(m.teamAId, m.teamBId), m]));
  const out: { m: TeamMatch; round: number | null }[] = [];
  ts.roundRobinRounds(teamOrder).forEach((pairs, i) => {
    for (const [a, b] of pairs) {
      const m = byPair.get(key(a, b));
      if (m) { byPair.delete(key(a, b)); out.push({ m, round: i + 1 }); }
    }
  });
  for (const m of [...byPair.values()].sort((a, b) => a.id - b.id)) out.push({ m, round: m.roundNumber });
  return out;
}

const tourMatches = (x: Exec, tourId: string) => x.select().from(teamMatches).where(eq(teamMatches.tourId, tourId)).orderBy(asc(teamMatches.id));

/** Черновик заново: время, стол и судья каждой встрече. */
export async function build(x: Exec, c: TourContext, o: { tables: unknown; matchMinutes: unknown; days: unknown; noTableReferees?: unknown }, by: User) {
  await staff(x, by);
  openSeason(c.season);
  if (c.tour.scheduleStatus === FINAL) throw new LeagueError('Расписание отправлено — его уже не изменить.');
  let tables: number, minutes: number;
  try { [tables, minutes] = [pyInt(o.tables), pyInt(o.matchMinutes)]; } catch { throw new LeagueError('Столов и длительность встречи — числами.'); }
  if (tables < 1) throw new LeagueError('Нужен хотя бы один стол.');
  if (minutes < 1) throw new LeagueError('Длительность встречи — хотя бы минута.');
  const days = o.days !== null && o.days !== undefined ? asLeague(() => ts.cleanDays(o.days)) : tourDays(c.tour);
  const list = ordered(await tourMatches(x, c.tour.id));
  if (!list.length) throw new LeagueError('У тура нет встреч — расписывать нечего.');
  const noTableReferees = typeof o.noTableReferees === 'boolean' ? o.noTableReferees : c.tour.noTableReferees;
  const refs = (await tourRefereeUsers(x, c.tour.id)).map((u) => u.id);
  if (!noTableReferees && !refs.length) throw new LeagueError('Назначьте судей стола тура — встречи некому судить.');
  const pairs = list.map(({ m }) => [m.id, m.teamAId, m.teamBId] as [number, string, string]);
  const placed: [number, number, number, string | null][] = asLeague(() => (noTableReferees ? ts.assignSlots(pairs, tables, [] as string[], { noReferees: true }) : ts.assignSlots(pairs, tables, refs)));
  const starts = asLeague(() => ts.playSlots(days, minutes, Math.max(...placed.map((p) => p[1])) + 1));
  const round = new Map(list.map(({ m, round: r }) => [m.id, r]));
  for (const [id, slot, table, ref] of placed) {
    await x.update(teamMatches).set({ roundNumber: round.get(id) ?? null, table, scheduledAt: `${starts[slot]}+05:00`, refereeId: ref }).where(eq(teamMatches.id, id));
  }
  await x.update(tours).set({ scheduleTables: tables, scheduleMatchMinutes: minutes, scheduleDays: days, scheduleStatus: DRAFT, noTableReferees }).where(eq(tours.id, c.tour.id));
}

/** «Без судей стола» ✳ 30.12.2026, как у турнира: у встреч черновика судьи снимаются; выключили — черновик ждёт судей. */
export async function setNoTableReferees(x: Exec, c: TourContext, value: unknown, by: User) {
  await staff(x, by);
  openSeason(c.season);
  if (c.tour.scheduleStatus === FINAL) throw new LeagueError('Расписание отправлено — его уже не изменить.');
  if (typeof value !== 'boolean') throw new LeagueError('«Без судей стола» — да или нет.');
  await x.update(tours).set({ noTableReferees: value }).where(eq(tours.id, c.tour.id));
  if (value) await x.update(teamMatches).set({ refereeId: null }).where(eq(teamMatches.tourId, c.tour.id));
}

/** Стол, время и судья встречи вручную; на отрезке встречи — ни занятого стола, ни команды с другой
    встречей, ни судьи, который судит другую. */
export async function editMatch(x: Exec, c: TourContext, m: TeamMatch, o: { table?: unknown; scheduledAt?: unknown; refereeId?: unknown }, by: User) {
  await staff(x, by);
  openSeason(c.season);
  draftOnly(c.tour);
  const next = { ...m };
  if (o.table !== null && o.table !== undefined) {
    let table: number;
    try { table = pyInt(o.table); } catch { throw new LeagueError('Стол — числом.'); }
    if (table < 1 || table > c.tour.scheduleTables) throw new LeagueError(`Стол — от 1 до ${c.tour.scheduleTables}.`);
    next.table = table;
  }
  if (o.refereeId !== null && o.refereeId !== undefined) {
    if (c.tour.noTableReferees) throw new LeagueError('Тур идёт без судей стола.');
    const ref = (await tourRefereeUsers(x, c.tour.id)).find((u) => u.id === String(o.refereeId));
    if (!ref) throw new LeagueError('Встречу судит только судья стола этого тура.');
    next.refereeId = ref.id;
  }
  if (o.scheduledAt !== null && o.scheduledAt !== undefined) next.scheduledAt = asLeague(() => ts.parseWhen(o.scheduledAt));
  const span = c.tour.scheduleMatchMinutes * 60000;
  const start = Date.parse(next.scheduledAt!);
  const end = start + span;
  const overlapping = (await x.select().from(teamMatches).where(and(eq(teamMatches.tourId, c.tour.id), ne(teamMatches.id, m.id))))
    .filter((other) => other.scheduledAt !== null && Date.parse(other.scheduledAt) < end && start < Date.parse(other.scheduledAt) + span);
  if (overlapping.some((other) => other.table === next.table)) throw new LeagueError('Этот стол в это время занят.');
  const sides = new Set([next.teamAId, next.teamBId]);
  if (overlapping.some((other) => sides.has(other.teamAId) || sides.has(other.teamBId))) throw new LeagueError('У команды в это время другая встреча.');
  if (next.refereeId && overlapping.some((other) => other.refereeId === next.refereeId)) throw new LeagueError('Этот судья в это время судит другую встречу.');
  return (await x.update(teamMatches).set({ table: next.table, scheduledAt: next.scheduledAt, refereeId: next.refereeId }).where(eq(teamMatches.id, m.id)).returning())[0];
}

/** Отправить: расписание запирается. */
export async function finalize(x: Exec, c: TourContext, by: User) {
  await staff(x, by);
  openSeason(c.season);
  draftOnly(c.tour);
  const ms = await tourMatches(x, c.tour.id);
  if (ms.some((m) => m.scheduledAt === null || (m.refereeId === null && !c.tour.noTableReferees))) {
    throw new LeagueError(c.tour.noTableReferees ? 'Не у всех встреч есть время и стол.' : 'Не у всех встреч есть время, стол и судья.');
  }
  await x.update(tours).set({ scheduleStatus: FINAL }).where(eq(tours.id, c.tour.id));
}

/** Расписание в ответе тура: состояние, параметры, дни (по умолчанию — день тура), может ли смотрящий вести. */
export async function snapshot(x: Exec, c: TourContext, user: User | null) {
  const stored = Array.isArray(c.tour.scheduleDays) ? (c.tour.scheduleDays as ts.PlayDay[]) : [];
  return {
    status: c.tour.scheduleStatus,
    tables: c.tour.scheduleTables,
    match_minutes: c.tour.scheduleMatchMinutes,
    no_table_referees: c.tour.noTableReferees,
    days: stored.length ? stored : c.tour.startsOn ? tourDays(c.tour) : [],
    referees: (await tourRefereeUsers(x, c.tour.id)).map((u) => ({ id: u.id, name: u.name })),
    can_edit: !!user && (await runsTours(x, user)) && !c.season.closed && c.tour.scheduleStatus !== FINAL,
  };
}

/** Расписание участникам — только отправленное: встречи команд клубов человека и встречи, которые он судит. */
export async function participantMatches(x: Exec, user: User) {
  const sent = (where: ReturnType<typeof and>) =>
    x.select({ m: teamMatches }).from(teamMatches).innerJoin(tours, eq(tours.id, teamMatches.tourId))
      .where(and(eq(tours.scheduleStatus, FINAL), where)).orderBy(asc(teamMatches.scheduledAt), asc(teamMatches.table), asc(teamMatches.id));
  // Свои команды: владельца, клуба, тренера — и та, в составе которой человек играет ✳ 29.12.2026.
  const played = (await x.select({ id: members.teamId }).from(members).where(eq(members.userId, user.id))).map((r) => r.id);
  const clubTeams = [...new Set([...(await myTeamIds(x, user)), ...played])];
  return {
    own: clubTeams,
    matches: clubTeams.length ? (await sent(or(inArray(teamMatches.teamAId, clubTeams), inArray(teamMatches.teamBId, clubTeams)))).map((r) => r.m) : [],
    judging: (await sent(eq(teamMatches.refereeId, user.id))).map((r) => r.m),
  };
}
