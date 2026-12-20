import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, count, eq, ilike, inArray, isNull, ne, notInArray, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  clubsClub, clubsClubadmin, leagueLeaguedivision as divisions, leagueLeaguerules as rulesTable, leagueLeagueseason as seasons,
  leagueLeaguetour as tours, leagueTeam as teams, leagueTeammatch as teamMatches, leagueTeammember as members, ratingRatingprofile as profiles, usersUser,
} from '../db/schema';
import { isGskChairman, type User } from '../auth/session';
import { localToday, nowMicro } from '../http/drf';
import { pyInt, pyStr, truthy } from '../http/py';
import { isClubHead } from '../organization/scope';
import { isUnconfirmed } from '../registration/service';
import * as engine from './engine';

/* Правила Евразийской лиги над базой ✳ (перенос back/league/services.py — 29.11.2026; LEAGUE.md). Ручки
   (`routes.ts`) только переводят их в HTTP; арифметика — `engine.ts`. */

export type Season = typeof seasons.$inferSelect;
export type Division = typeof divisions.$inferSelect;
export type Team = typeof teams.$inferSelect;
export type Tour = typeof tours.$inferSelect;
export type TeamMatch = typeof teamMatches.$inferSelect;
export type RulesRow = typeof rulesTable.$inferSelect;

export const ACCEPTED = 'accepted';
export const SUBMITTED = 'submitted';
export const REJECTED = 'rejected';

export class LeagueError extends Error {
  constructor(public detail: string, public status = 400) { super(detail); }
}

/** Ведёт лигу: председатель ГСК или администратор федерации (наше допущение, LEAGUE.md). */
export const isLeagueStaff = (user: User | null) => isGskChairman(user);

export const isClubAdmin = async (x: Exec, user: User | null, clubId: string) =>
  !!user && (await x.select({ id: clubsClubadmin.id }).from(clubsClubadmin).where(and(eq(clubsClubadmin.clubId, clubId), eq(clubsClubadmin.userId, user.id))).limit(1)).length > 0;

/** Заявить команду клуба: федерация, администратор клуба и ✳ (30.11.2026, flows/23 Э23.3) руководитель клуба —
 *  «та же заявка, что у администратора клуба». Состав и повторную подачу руководитель не трогает. */
const canManageClub = async (x: Exec, user: User, clubId: string) =>
  (await isLeagueStaff(user)) || (await isClubAdmin(x, user, clubId)) || (await isClubHead(x, user, clubId));

// ── Правила ──────────────────────────────────────────────────────────

const RULE_DEFAULTS = {
  order: 'A-X,B-Y,C-Z,A-Y,B-X', players: 3, winsNeeded: 3, gamesToWin: 3, pointsWin: 2, pointsLoss: 1, pointsNoShow: 0, promote: 2, relegate: 2, squadMax: 8,
};

/** Правила — одна строка (pk 1); нет — заводится со значениями по умолчанию. */
export async function activeRules(x: Exec): Promise<RulesRow> {
  const [row] = await x.select().from(rulesTable).where(eq(rulesTable.id, 1));
  if (row) return row;
  await x.insert(rulesTable).values({ id: 1, ...RULE_DEFAULTS }).onConflictDoNothing();
  return (await x.select().from(rulesTable).where(eq(rulesTable.id, 1)))[0];
}

export const toRules = (r: RulesRow): engine.Rules => ({
  order: r.order, players: r.players, winsNeeded: r.winsNeeded, gamesToWin: r.gamesToWin, pointsWin: r.pointsWin, pointsLoss: r.pointsLoss,
  pointsNoShow: r.pointsNoShow, promote: r.promote, relegate: r.relegate, squadMax: r.squadMax,
});

// ── Сезон ────────────────────────────────────────────────────────────

/** Границы года сезона — наши, от опечатки. */
const YEARS = [2020, 2100];

/** Регистрация идёт: окно открыто, сезон не завершён, срок не прошёл. */
export const registrationActive = (s: Season, today = localToday()) =>
  !s.closed && s.registrationOpen && (s.registrationUntil === null || today <= s.registrationUntil);

/** Завершённый сезон закрыт для любых изменений. */
function open(s: Season) {
  if (s.closed) throw new LeagueError('Сезон завершён — изменения закрыты.');
}

function year(value: unknown) {
  let y: number;
  try { y = pyInt(value); } catch { throw new LeagueError('Год сезона — числом.'); }
  if (y < YEARS[0] || y > YEARS[1]) throw new LeagueError(`Год сезона — от ${YEARS[0]} до ${YEARS[1]}.`);
  return y;
}

/** День ГГГГ-ММ-ДД или пусто. */
function day(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(value));
  const d = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
  if (!m || !d || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) throw new LeagueError('Срок регистрации — дата ГГГГ-ММ-ДД.');
  return d.toISOString().slice(0, 10);
}

const clip = (s: string, n: number) => [...s].slice(0, n).join('');

export async function seasonOf(x: Exec, id: string) {
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return null;
  return (await x.select().from(seasons).where(eq(seasons.id, id)))[0] ?? null;
}

/** Сезон заводится с закрытой регистрацией, пока не указан срок; указан — окно открыто до него. */
export async function createSeason(x: Exec, yearIn: unknown, nameIn: unknown, untilIn: unknown, by: User) {
  if (!(await isLeagueStaff(by))) throw new LeagueError('Сезон заводит администратор федерации или председатель ГСК.', 403);
  const y = year(yearIn);
  const until = day(untilIn);
  const name = String(nameIn ?? '').trim() || `Сезон ${y}`;
  const [s] = await x.insert(seasons).values({ id: randomUUID(), year: y, name: clip(name, 80), registrationOpen: !!until, registrationUntil: until, closed: false, createdAt: nowMicro() }).returning();
  return s;
}

/** Название, окно регистрации, «завершён». */
export async function updateSeason(x: Exec, s: Season, data: Record<string, unknown>, by: User) {
  if (!(await isLeagueStaff(by))) throw new LeagueError('Сезон ведёт администратор федерации или председатель ГСК.', 403);
  const set: Partial<Season> = {};
  if ('name' in data) {
    const name = String(data.name ?? '').trim();
    if (!name) throw new LeagueError('У сезона должно быть название.');
    set.name = clip(name, 80);
  }
  if ('registration_open' in data) set.registrationOpen = truthy(data.registration_open);
  if ('registration_until' in data) set.registrationUntil = day(data.registration_until);
  if ('closed' in data) set.closed = truthy(data.closed);
  if (!Object.keys(set).length) return s;
  return (await x.update(seasons).set(set).where(eq(seasons.id, s.id)).returning())[0];
}

export async function createDivision(x: Exec, s: Season, gender: unknown, nameIn: unknown, levelIn: unknown, by: User) {
  if (!(await isLeagueStaff(by))) throw new LeagueError('Лигу сезона заводит администратор федерации или председатель ГСК.', 403);
  open(s);
  if (gender !== 'm' && gender !== 'f') throw new LeagueError('Розыгрыш — мужчины или женщины.');
  let level: number;
  try { level = pyInt(levelIn); } catch { throw new LeagueError('Уровень лиги — числом (1 — Суперлига).'); }
  const name = String(nameIn ?? '').trim();
  if (!name || level < 1) throw new LeagueError('У лиги должны быть название и уровень от 1.');
  if ((await x.select({ id: divisions.id }).from(divisions).where(and(eq(divisions.seasonId, s.id), eq(divisions.gender, gender), eq(divisions.level, level))).limit(1)).length) {
    throw new LeagueError('Лига этого розыгрыша и уровня в сезоне уже есть.');
  }
  return (await x.insert(divisions).values({ id: randomUUID(), seasonId: s.id, gender, name, level }).returning())[0];
}

// ── Команды и составы ────────────────────────────────────────────────

export async function registerTeam(x: Exec, d: Division, s: Season, club: typeof clubsClub.$inferSelect, nameIn: unknown, by: User) {
  if (!(await canManageClub(x, by, club.id))) throw new LeagueError('Заявить команду может администратор этого клуба.', 403);
  open(s);
  const staff = await isLeagueStaff(by);
  if (!staff && !registrationActive(s)) throw new LeagueError('Регистрация команд сезона закрыта.');
  const name = String(nameIn ?? '').trim() || club.name;
  if ((await x.select({ id: teams.id }).from(teams).where(and(eq(teams.divisionId, d.id), eq(teams.name, name))).limit(1)).length) {
    throw new LeagueError(`Команда «${name}» в этом дивизионе уже есть.`);
  }
  return (await x.insert(teams).values({
    id: randomUUID(), divisionId: d.id, clubId: club.id, name, submittedById: by.id, status: staff ? ACCEPTED : SUBMITTED,
    decisionComment: '', decidedById: null, decidedAt: null, createdAt: nowMicro(),
  }).returning())[0];
}

/** Команда с её лигой и сезоном. */
export async function teamContext(x: Exec, teamId: string) {
  if (!/^[0-9a-f-]{32,36}$/i.test(teamId)) return null;
  const [row] = await x.select({ team: teams, division: divisions, season: seasons, club: clubsClub }).from(teams)
    .innerJoin(divisions, eq(divisions.id, teams.divisionId)).innerJoin(seasons, eq(seasons.id, divisions.seasonId)).innerJoin(clubsClub, eq(clubsClub.id, teams.clubId))
    .where(eq(teams.id, teamId));
  return row ?? null;
}
export type TeamContext = NonNullable<Awaited<ReturnType<typeof teamContext>>>;

/** Почему человек не может менять состав команды; null — может. */
export async function squadRefusal(x: Exec, c: TeamContext, user: User | null): Promise<string | null> {
  if (c.season.closed) return 'Сезон завершён — изменения закрыты.';
  if (await isLeagueStaff(user)) return null;
  if (!(await isClubAdmin(x, user, c.club.id))) return 'Менять состав может администратор клуба команды.';
  if (!registrationActive(c.season)) return 'Регистрация команд сезона закрыта — состав меняет федерация.';
  if (c.team.status === ACCEPTED) return 'Заявка принята — состав меняет федерация.';
  return null;
}

async function squadCheck(x: Exec, c: TeamContext, by: User) {
  const reason = await squadRefusal(x, c, by);
  if (reason) throw new LeagueError(reason, (await isLeagueStaff(by)) || (await isClubAdmin(x, by, c.club.id)) ? 400 : 403);
}

/** Решение федерации по заявке клуба: принять или отклонить (с комментарием). */
export async function decideTeam(x: Exec, c: TeamContext, decision: unknown, commentIn: unknown, by: User) {
  if (!(await isLeagueStaff(by))) throw new LeagueError('Решение по заявке принимает администратор федерации или председатель ГСК.', 403);
  open(c.season);
  const comment = String(commentIn ?? '').trim();
  let status: string;
  if (decision === 'accept') status = ACCEPTED;
  else if (decision === 'reject') {
    if (!comment) throw new LeagueError('Отклонить можно только с комментарием — клуб должен понять, что исправить.');
    status = REJECTED;
  } else throw new LeagueError('Решение — accept или reject.');
  return (await x.update(teams).set({ status, decisionComment: comment, decidedById: by.id, decidedAt: nowMicro() }).where(eq(teams.id, c.team.id)).returning())[0];
}

/** Клуб подаёт отклонённую заявку снова — пока идёт регистрация. */
export async function resubmitTeam(x: Exec, c: TeamContext, by: User) {
  if (!(await isClubAdmin(x, by, c.club.id))) throw new LeagueError('Подать заявку снова может администратор клуба команды.', 403);
  open(c.season);
  if (c.team.status !== REJECTED) throw new LeagueError('Подать снова можно только отклонённую заявку.');
  if (!registrationActive(c.season)) throw new LeagueError('Регистрация команд сезона закрыта.');
  return (await x.update(teams).set({ status: SUBMITTED }).where(eq(teams.id, c.team.id)).returning())[0];
}

/** Игроки составов команд сезона (кроме отклонённых заявок). */
export async function seasonPlayers(x: Exec, seasonId: string) {
  return (await x.select({ u: members.userId, team: teams.name }).from(members).innerJoin(teams, eq(teams.id, members.teamId))
    .innerJoin(divisions, eq(divisions.id, teams.divisionId)).where(and(eq(divisions.seasonId, seasonId), ne(teams.status, REJECTED))).orderBy(asc(members.id)));
}

export async function addMember(x: Exec, c: TeamContext, user: typeof usersUser.$inferSelect, by: User) {
  await squadCheck(x, c, by);
  const rules = await activeRules(x);
  const [{ n }] = await x.select({ n: count() }).from(members).where(eq(members.teamId, c.team.id));
  if (n >= rules.squadMax) throw new LeagueError(`В составе на сезон — не больше ${rules.squadMax} игроков.`);
  const other = (await seasonPlayers(x, c.season.id)).find((p) => p.u === user.id);
  if (other) throw new LeagueError(`${user.name} уже в составе команды «${other.team}» этого сезона.`);
  if (await isUnconfirmed(x, user.id)) throw new LeagueError(`${user.name}: профиль не подтверждён.`);
  await x.insert(members).values({ teamId: c.team.id, userId: user.id, createdAt: nowMicro() });
}

export async function removeMember(x: Exec, c: TeamContext, userId: string, by: User) {
  await squadCheck(x, c, by);
  const gone = /^[0-9a-f-]{32,36}$/i.test(userId)
    ? await x.delete(members).where(and(eq(members.teamId, c.team.id), eq(members.userId, userId))).returning({ id: members.id }) : [];
  if (!gone.length) throw new LeagueError('Этого игрока нет в составе.');
}

/** Спортсмены, которых можно добавить: с рейтинговой карточкой (не удалённой), ещё ни в одной команде
    сезона; пол — как у розыгрыша дивизиона. */
export async function memberCandidates(x: Exec, c: TeamContext, q = '', limit = 30) {
  const taken = [...new Set((await seasonPlayers(x, c.season.id)).map((p) => p.u))];
  const where = [isNull(profiles.removedAt)];
  if (taken.length) where.push(notInArray(profiles.userId, taken));
  if (c.division.gender) where.push(eq(profiles.sex, c.division.gender));
  if (q.trim()) where.push(ilike(usersUser.name, `%${q.trim().replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`));
  return (await x.select({ u: usersUser }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId)).where(and(...where))
    .orderBy(asc(usersUser.name), asc(usersUser.id)).limit(limit)).map((r) => r.u);
}

// ── Туры и встречи ───────────────────────────────────────────────────

/** Тур и его встречи: каждая принятая команда дивизиона с каждой (круговая, ТЗ §4.10). */
export async function createTour(x: Exec, d: Division, s: Season, number: number, city: unknown, startsOn: unknown, by: User) {
  if (!(await isLeagueStaff(by))) throw new LeagueError('Туры заводит председатель ГСК.', 403);
  open(s);
  if ((await x.select({ id: tours.id }).from(tours).where(and(eq(tours.divisionId, d.id), eq(tours.number, number))).limit(1)).length) {
    throw new LeagueError(`Тур ${number} в этом дивизионе уже есть.`);
  }
  const accepted = await x.select().from(teams).where(and(eq(teams.divisionId, d.id), eq(teams.status, ACCEPTED))).orderBy(asc(teams.createdAt), asc(teams.id));
  if (accepted.length < 2) throw new LeagueError('В лиге меньше двух принятых команд — встреч не составить.');
  let date: string | null = null;
  if (startsOn !== null && startsOn !== undefined && startsOn !== '') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(startsOn));
    const dt = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
    if (!m || !dt || dt.getUTCDate() !== Number(m[3])) throw new LeagueError('Дата тура — ГГГГ-ММ-ДД.');
    date = String(startsOn);
  }
  const [tour] = await x.insert(tours).values({
    id: randomUUID(), divisionId: d.id, number, city: String(city ?? ''), startsOn: date, scheduleStatus: 'none', scheduleTables: 2, scheduleMatchMinutes: 120, scheduleDays: [],
  }).returning();
  const pairs: [Team, Team][] = [];
  for (let i = 0; i < accepted.length; i++) for (let j = i + 1; j < accepted.length; j++) pairs.push([accepted[i], accepted[j]]);
  await x.insert(teamMatches).values(pairs.map(([a, b]) => blankMatch(tour.id, a.id, b.id)));
  return tour;
}

const blankMatch = (tourId: string, a: string, b: string) => ({
  tourId, teamAId: a, teamBId: b, status: 'pending', lineupA: [], lineupB: [], rubbers: [], noShow: '', rubbersA: 0, rubbersB: 0, winner: '',
  enteredById: null, enteredAt: null, roundNumber: null, scheduledAt: null, table: null, refereeId: null,
});

async function checkLineup(x: Exec, team: Team, lineup: unknown, rules: engine.Rules): Promise<string[]> {
  const ids = (Array.isArray(lineup) ? lineup : lineup ? [...String(lineup)] : []).map((v) => pyStr(v));
  if (ids.length !== rules.players || new Set(ids).size !== ids.length) throw new LeagueError(`Расстановка «${team.name}» — ровно ${rules.players} разных игрока.`);
  const squad = new Set((await x.select({ u: members.userId }).from(members).where(eq(members.teamId, team.id))).map((r) => r.u));
  if (!ids.every((id) => squad.has(id))) throw new LeagueError(`В расстановке «${team.name}» игрок не из состава команды.`);
  return ids;
}

/** Встреча с её туром, лигой и сезоном. */
export async function matchContext(x: Exec, matchId: string) {
  if (!/^\d+$/.test(matchId)) return null;
  const [row] = await x.select({ match: teamMatches, tour: tours, division: divisions, season: seasons }).from(teamMatches)
    .innerJoin(tours, eq(tours.id, teamMatches.tourId)).innerJoin(divisions, eq(divisions.id, tours.divisionId)).innerJoin(seasons, eq(seasons.id, divisions.seasonId))
    .where(eq(teamMatches.id, Number(matchId)));
  return row ?? null;
}
export type MatchContext = NonNullable<Awaited<ReturnType<typeof matchContext>>>;

const teamById = async (x: Exec, id: string) => (await x.select().from(teams).where(eq(teams.id, id)))[0];

/** Кто вносит счёт встречи тура ✳ (30.11.2026, LEAGUE.md «Протокол тура»; как у турнира — TZ §4.8): до
    закрытия протокола — федерация (председатель ГСК, администратор) и главный судья тура; сутки после
    закрытия — только главный судья; тур завершён — никто. `null` — может; иначе `[причина, статус]`. */
export async function scoreRefusal(c: { tour: Tour; season: Season }, user: User | null): Promise<[string, number] | null> {
  if (c.season.closed) return ['Сезон завершён — изменения закрыты.', 400];
  if (c.tour.finalizedAt) return ['Тур завершён — счёт не меняется.', 400];
  const chief = !!user && c.tour.chiefRefereeId === user.id;
  if (c.tour.protocolClosedAt) return chief ? null : ['Протокол тура закрыт — счёт правит главный судья тура.', 403];
  if (chief || (await isLeagueStaff(user))) return null;
  return ['Счёт встречи вносит председатель ГСК или главный судья тура.', 403];
}

async function scoreCheck(c: MatchContext, by: User) {
  const refusal = await scoreRefusal(c, by);
  if (refusal) throw new LeagueError(...refusal);
}

export async function recordResult(x: Exec, c: MatchContext, lineupA: unknown, lineupB: unknown, rubbers: unknown, by: User) {
  await scoreCheck(c, by);
  const rules = toRules(await activeRules(x));
  const a = await checkLineup(x, await teamById(x, c.match.teamAId), lineupA, rules);
  const b = await checkLineup(x, await teamById(x, c.match.teamBId), lineupB, rules);
  let scores: [number, number][];
  let res: engine.MatchResult;
  try {
    scores = (Array.isArray(rubbers) ? rubbers : rubbers ? [rubbers] : []).map((r) => {
      if (!Array.isArray(r) || r.length < 2) throw new TypeError();
      return [pyInt(r[0]), pyInt(r[1])] as [number, number];
    });
    res = engine.teamMatchResult(scores, rules);
  } catch (e) {
    if (e instanceof engine.RubberError) throw new LeagueError(e.message);
    throw new LeagueError('Счёт личных встреч — списком пар чисел.');
  }
  return apply(x, c.match, { lineupA: a, lineupB: b, rubbers: scores, noShow: '' }, res, by);
}

export async function recordNoShow(x: Exec, c: MatchContext, absent: unknown, by: User) {
  await scoreCheck(c, by);
  if (absent !== 'a' && absent !== 'b') throw new LeagueError('Не явилась команда «a» или «b».');
  const res = engine.noShowResult(absent, toRules(await activeRules(x)));
  return apply(x, c.match, { lineupA: [], lineupB: [], rubbers: [], noShow: absent }, res, by);
}

async function apply(x: Exec, m: TeamMatch, fields: Partial<TeamMatch>, res: engine.MatchResult, by: User) {
  return (await x.update(teamMatches).set({
    ...fields, rubbersA: res.rubbersA, rubbersB: res.rubbersB, winner: res.winner ?? '', status: res.finished ? 'finished' : 'pending', enteredById: by.id, enteredAt: nowMicro(),
  }).where(eq(teamMatches.id, m.id)).returning())[0];
}

// ── Обзор сезона и таблица ───────────────────────────────────────────

/** За сколько дней до тура отсутствие расписания — проблема; число наше. */
export const SOON_DAYS = 14;

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);

/** Что показать в полоске туров лиги: `[состояние, проблема]` (LEAGUE.md «Обзор сезона»). */
export function tourState(tour: Tour, ms: TeamMatch[], today = localToday()): [string, string] {
  const total = ms.length;
  const finished = ms.filter((m) => m.status === 'finished').length;
  if (total && finished === total) return ['done', ''];
  if (tour.startsOn && tour.startsOn < today) return ['issue', 'Не внесён счёт'];
  if (finished) return ['live', ''];
  if (tour.scheduleStatus === 'final') return ['ready', ''];
  if (tour.scheduleStatus === 'draft') return ms.some((m) => m.refereeId === null) ? ['issue', 'Нет судей стола'] : ['draft', ''];
  if (tour.startsOn && daysBetween(tour.startsOn, today) <= SOON_DAYS) return ['issue', 'Нет расписания'];
  return ['planned', ''];
}

/** Таблица дивизиона по принятым командам и сыгранным встречам. */
export async function table(x: Exec, d: Division) {
  const rules = toRules(await activeRules(x));
  const accepted = await x.select().from(teams).where(and(eq(teams.divisionId, d.id), eq(teams.status, ACCEPTED))).orderBy(asc(teams.createdAt), asc(teams.id));
  const played = await x.select({ m: teamMatches }).from(teamMatches).innerJoin(tours, eq(tours.id, teamMatches.tourId))
    .where(and(eq(tours.divisionId, d.id), eq(teamMatches.status, 'finished'))).orderBy(asc(teamMatches.id));
  return engine.standings(accepted.map((t) => t.id), played.map(({ m }) => ({
    teamA: m.teamAId, teamB: m.teamBId, rubbers: (m.rubbers as [number, number][]) ?? [], noShow: (m.noShow || null) as 'a' | 'b' | null,
  })), rules);
}

