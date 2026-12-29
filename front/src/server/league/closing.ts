import 'server-only';

import { and, asc, count, eq, inArray, ne } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  clubsClub, leagueLeaguedivision as divisions, leagueLeagueseason as seasons, leagueLeaguetour as tours, leagueSeasonresult as results, leagueTeam as teams,
  leagueTeammatch as teamMatches, usersUser,
} from '../db/schema';
import { actingRole, audit } from '../audit/log';
import type { User } from '../auth/session';
import { isoPy, nowMicro } from '../http/drf';
import { STAFF_KINDS } from './access';
import * as engine from './engine';
import { activeRules, LeagueError, runsTours, table, toRules, type Division, type Season } from './services';

/* Итоги сезона Лиги ✳ (30.11.2026, LEAGUE.md «Итоги сезона»; TZ §4.10 «Переходы между лигами»). «Закрыть
   сезон» — когда сыграны все встречи всех туров: таблица каждой лиги (`standings`) → переходы
   (`engine.seasonOutcome`) → строка на команду в `league_seasonresult` (место, очки, переход и уровень лиги
   на следующий сезон), сезон завершён. «Вернуть сезон» стирает итоги — следующее закрытие считает их
   заново. До закрытия тот же расчёт показывается предпросмотром: экран правил не повторяет. */

const STAFF = STAFF_KINDS;

async function staff(x: Exec, by: User) {
  if (!(await runsTours(x, by))) throw new LeagueError('Сезон закрывает администратор Лиги или менеджер турниров.', 403);
}

/** Несыгранные встречи туров сезона. */
export async function pendingMatches(x: Exec, s: Season): Promise<number> {
  const [{ n }] = await x.select({ n: count() }).from(teamMatches).innerJoin(tours, eq(tours.id, teamMatches.tourId))
    .innerJoin(divisions, eq(divisions.id, tours.divisionId)).where(and(eq(divisions.seasonId, s.id), ne(teamMatches.status, 'finished')));
  return n;
}

const seasonDivisions = (x: Exec, s: Season) =>
  x.select().from(divisions).where(eq(divisions.seasonId, s.id)).orderBy(asc(divisions.gender), asc(divisions.level), asc(divisions.id));

/** Итог по живым таблицам. Лига без туров в итоги не идёт (сезон в ней не игрался), но её уровень
    остаётся ступенью: вниз из лиги выше попадают в неё. */
async function computeOutcome(x: Exec, s: Season) {
  const ds = await seasonDivisions(x, s);
  const played = new Set(ds.length ? (await x.select({ d: tours.divisionId }).from(tours).where(inArray(tours.divisionId, ds.map((d) => d.id)))).map((r) => r.d) : []);
  const rows = new Map<string, Awaited<ReturnType<typeof table>>[number]>();
  const tables: engine.DivisionTable<string>[] = [];
  for (const d of ds) {
    const t = played.has(d.id) ? await table(x, d) : [];
    for (const r of t) rows.set(r.team, r);
    tables.push({ id: d.id, gender: d.gender, level: d.level, table: t.map((r) => r.team) });
  }
  const outcome = engine.seasonOutcome(tables, toRules(await activeRules(x))).filter((o) => played.has(o.division));
  return { ds, outcome: outcome.map((o) => ({ ...o, points: rows.get(o.team)!.points, played: rows.get(o.team)!.played })) };
}

type OutcomeRow = { division: string; team: string; place: number; points: number; played: number; movement: string; nextLevel: number };

/** Ответ экрана «Итоги»: лиги с местами и переходами — записанные (сезон закрыт) или предпросмотр. */
export async function resultsView(x: Exec, s: Season) {
  const recorded = s.closed ? await x.select().from(results).where(eq(results.seasonId, s.id)).orderBy(asc(results.place), asc(results.id)) : [];
  const { ds, outcome } = recorded.length
    ? { ds: await seasonDivisions(x, s), outcome: recorded.map((r): OutcomeRow => ({ ...r, division: r.divisionId, team: r.teamId })) }
    : s.closed ? { ds: await seasonDivisions(x, s), outcome: [] as OutcomeRow[] } : await computeOutcome(x, s);
  const teamIds = outcome.map((o) => o.team);
  const names = new Map(teamIds.length ? (await x.select({ id: teams.id, name: teams.name, club: clubsClub.name }).from(teams)
    .leftJoin(clubsClub, eq(clubsClub.id, teams.clubId)).where(inArray(teams.id, teamIds))).map((t) => [t.id, t]) : []);
  const nameAt = (gender: string, level: number) => ds.find((d) => d.gender === gender && d.level === level)?.name ?? '';
  const [by] = s.closedById ? await x.select({ name: usersUser.name }).from(usersUser).where(eq(usersUser.id, s.closedById)) : [];
  return {
    closed: s.closed,
    recorded: recorded.length > 0,
    closed_at: isoPy(s.closedAt),
    closed_by: by?.name ?? null,
    pending: s.closed ? 0 : await pendingMatches(x, s),
    divisions: ds.filter((d) => outcome.some((o) => o.division === d.id)).map((d: Division) => ({
      id: d.id, name: d.name, gender: d.gender, level: d.level,
      rows: outcome.filter((o) => o.division === d.id).sort((a, b) => a.place - b.place).map((o) => ({
        team_id: o.team, team: names.get(o.team)?.name ?? '', club: names.get(o.team)?.club ?? '', place: o.place, points: o.points, played: o.played,
        movement: o.movement, next_level: o.nextLevel, next_name: nameAt(d.gender, o.nextLevel),
      })),
    })),
  };
}

/** Закрыть сезон с итогами: все встречи сыграны (или неявка), итоги записаны, сезон завершён. */
export async function closeSeason(x: Exec, s: Season, by: User) {
  await staff(x, by);
  if (s.closed) throw new LeagueError('Сезон уже завершён.');
  const pending = await pendingMatches(x, s);
  if (pending) throw new LeagueError(`Не сыграно встреч: ${pending} — внесите счёт или неявку.`);
  const { outcome } = await computeOutcome(x, s);
  await x.delete(results).where(eq(results.seasonId, s.id));
  if (outcome.length) {
    await x.insert(results).values(outcome.map((o) => ({
      seasonId: s.id, divisionId: o.division, teamId: o.team, place: o.place, points: o.points, played: o.played, movement: o.movement, nextLevel: o.nextLevel,
    })));
  }
  const [saved] = await x.update(seasons).set({ closed: true, closedAt: nowMicro(), closedById: by.id }).where(eq(seasons.id, s.id)).returning();
  await audit(x, {
    actor: by, role: await actingRole(x, by, STAFF), action: 'league_season_closed', object: { type: 'league_season', id: s.id, label: s.name },
    details: [
      { label: 'Вверх', before: null, after: String(outcome.filter((o) => o.movement === 'up').length) },
      { label: 'Вниз', before: null, after: String(outcome.filter((o) => o.movement === 'down').length) },
    ],
  });
  return saved;
}

/** Вернуть сезон: итоги стираются, сезон снова открыт для правки (ошибку закрытия исправляет федерация). */
export async function reopenSeason(x: Exec, s: Season, by: User) {
  await staff(x, by);
  if (!s.closed) throw new LeagueError('Сезон не завершён.');
  await x.delete(results).where(eq(results.seasonId, s.id));
  const [saved] = await x.update(seasons).set({ closed: false, closedAt: null, closedById: null }).where(eq(seasons.id, s.id)).returning();
  await audit(x, { actor: by, role: await actingRole(x, by, STAFF), action: 'league_season_reopened', object: { type: 'league_season', id: s.id, label: s.name } });
  return saved;
}

/** Переключатель «завершён» (`PATCH seasons/<id>/ {closed}`) — тем же путём, что и кнопки. */
export async function setClosed(x: Exec, s: Season, closed: boolean, by: User) {
  if (closed === s.closed) return s;
  return closed ? closeSeason(x, s, by) : reopenSeason(x, s, by);
}
