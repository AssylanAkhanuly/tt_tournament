import 'server-only';

import { and, asc, eq, ilike, inArray, isNotNull, isNull, lte, notInArray } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import {
  leagueLeaguedivision as divisions, leagueLeagueseason as seasons, leagueLeaguetour as tours, leagueTeammatch as teamMatches, usersRole, usersUser,
} from '../db/schema';
import { actingRole, audit } from '../audit/log';
import type { User } from '../auth/session';
import { isoPy, localDateOf, nowMicro } from '../http/drf';
import { LEVEL_REPUBLIC } from '../rating/engine';
import { applySeries } from '../rating/services';
import { WINDOW_MS } from '../tournaments/protocol';
import { STAFF_KINDS } from './access';
import * as engine from './engine';
import { tourContext, type TourContext } from './schedule';
import { activeRules, LeagueError, runsTours, scoreRefusal, seasonPlayers, toRules, type TeamMatch, type Tour } from './services';

/* Судейский контур тура Лиги ✳ (30.11.2026, LEAGUE.md «Протокол тура»; TZ §4.10 «Судейство и протокол» —
   «тот же контур, что на других официальных стартах»; QUESTIONS 11.8). Ход — как у итогового протокола
   турнира (`tournaments/protocol.ts`), но на своих строках тура:

   главного судью тура назначает федерация (роль «судья», не игрок составов сезона) → счёт вносят федерация
   и главный судья → все встречи сыграны — главный судья закрывает протокол, сам → сутки после закрытия счёт
   правит только он → сутки прошли: тур завершён, личные встречи идут в личный рейтинг (Положение п. 13:
   ЕЛНТ — уровень «республиканские», C = 1,00; места нет, P = 1,00; TZ §4.10 ✳, QUESTIONS 11.5).

   Окно — те же сутки, что у турнира (решение совещания 04.11.2026). Планировщика нет: «сутки прошли»
   проверяется при чтении тура и командой `npm run manage -- settle_protocols`. */

export type TourProtocolState = 'playing' | 'played' | 'closed' | 'final';

const STAFF = STAFF_KINDS;

const msOf = (value: string) => Date.parse(isoPy(value)!);
export const editableUntil = (t: Tour) => (t.protocolClosedAt ? new Date(msOf(t.protocolClosedAt) + WINDOW_MS) : null);

const tourMatches = (x: Exec, tourId: string) => x.select().from(teamMatches).where(eq(teamMatches.tourId, tourId)).orderBy(asc(teamMatches.id));

/** Тур сыгран: встречи есть, и все завершены (счётом или неявкой). */
export const isPlayed = (ms: TeamMatch[]) => ms.length > 0 && ms.every((m) => m.status === 'finished');

export function stateOf(t: Tour, ms: TeamMatch[]): TourProtocolState {
  if (t.finalizedAt) return 'final';
  if (t.protocolClosedAt) return 'closed';
  return isPlayed(ms) ? 'played' : 'playing';
}

const isReferee = async (x: Exec, userId: string) =>
  (await x.select({ id: usersRole.id }).from(usersRole).where(and(eq(usersRole.userId, userId), eq(usersRole.kind, 'referee'))).limit(1)).length > 0;

/** Назначить главного судью тура или снять (`null`). Федерация; пока протокол не закрыт. */
export async function setChief(x: Exec, c: TourContext, target: typeof usersUser.$inferSelect | null, by: User) {
  if (!(await runsTours(x, by))) throw new LeagueError('Главного судью тура назначает администратор Лиги или менеджер турниров.', 403);
  if (c.season.closed) throw new LeagueError('Сезон завершён — изменения закрыты.');
  if (c.tour.protocolClosedAt) throw new LeagueError('Протокол тура закрыт — главного судью не меняют.');
  if (target) {
    if (!(await isReferee(x, target.id))) throw new LeagueError('Главным судьёй тура может быть только человек с ролью «судья».');
    if ((await seasonPlayers(x, c.season.id)).some((p) => p.u === target.id)) throw new LeagueError(`${target.name} в составе команды этого сезона — судить тур не может.`);
  }
  await x.update(tours).set({ chiefRefereeId: target?.id ?? null }).where(eq(tours.id, c.tour.id));
  await audit(x, {
    actor: by, role: await actingRole(x, by, STAFF), action: 'league_tour_chief_set', object: { type: 'league_tour', id: c.tour.id, label: tourLabel(c) },
    subjectId: target?.id ?? c.tour.chiefRefereeId, details: [{ label: 'Главный судья', before: await nameOf(x, c.tour.chiefRefereeId), after: target?.name ?? null }],
  });
}

const nameOf = async (x: Exec, id: string | null) => (id ? (await x.select({ name: usersUser.name }).from(usersUser).where(eq(usersUser.id, id)))[0]?.name ?? null : null);

/** Кого можно назначить главным судьёй: роль «судья», не игрок сезона. */
export async function chiefCandidates(x: Exec, c: TourContext, q = '', limit = 30) {
  const players = (await seasonPlayers(x, c.season.id)).map((p) => p.u);
  const where = [inArray(usersUser.id, x.select({ id: usersRole.userId }).from(usersRole).where(eq(usersRole.kind, 'referee')))];
  if (players.length) where.push(notInArray(usersUser.id, players));
  if (q.trim()) where.push(ilike(usersUser.name, `%${q.trim().replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`));
  return x.select().from(usersUser).where(and(...where)).orderBy(asc(usersUser.name), asc(usersUser.id)).limit(limit);
}

export const tourLabel = (c: Pick<TourContext, 'tour' | 'division'>) => `Евразийская лига · ${c.division.name} · Тур ${c.tour.number}`;

/** Закрыть протокол тура — главный судья, когда сыграны все встречи. */
export async function closeProtocol(x: Exec, c: TourContext, by: User) {
  if (c.tour.chiefRefereeId !== by.id) throw new LeagueError('Протокол тура закрывает главный судья тура.', 403);
  if (c.season.closed) throw new LeagueError('Сезон завершён — изменения закрыты.');
  if (c.tour.finalizedAt) throw new LeagueError('Тур завершён.');
  if (c.tour.protocolClosedAt) throw new LeagueError('Протокол уже закрыт.');
  if (!isPlayed(await tourMatches(x, c.tour.id))) throw new LeagueError('Не все встречи тура сыграны.');
  await x.update(tours).set({ protocolClosedAt: nowMicro(), protocolClosedById: by.id }).where(eq(tours.id, c.tour.id));
  await audit(x, { actor: by, role: await actingRole(x, by, ['referee']), action: 'league_tour_protocol_closed', object: { type: 'league_tour', id: c.tour.id, label: tourLabel(c) } });
}

/** Сутки после закрытия прошли — тур завершён, личные встречи записаны в рейтинг. Идемпотентно: строка тура
    блокируется, `finalized_at` и строки журнала рейтинга пишутся в одной транзакции. */
export async function settle(x: Exec, tourId: string, now = new Date()): Promise<boolean> {
  const [t] = await x.select().from(tours).where(eq(tours.id, tourId)).for('update');
  if (!t || !t.protocolClosedAt || t.finalizedAt) return false;
  const until = editableUntil(t)!;
  if (now.getTime() < until.getTime()) return false;
  await x.update(tours).set({ finalizedAt: until.toISOString() }).where(eq(tours.id, t.id));
  const c = (await tourContext(x, t.id))!;
  const rules = toRules(await activeRules(x));
  const plays = (await tourMatches(x, t.id)).filter((m) => m.status === 'finished').flatMap((m) =>
    engine.rubberPlays({ lineupA: m.lineupA as string[], lineupB: m.lineupB as string[], rubbers: m.rubbers as [number, number][], noShow: (m.noShow || null) as 'a' | 'b' | null }, rules)
      .map((p, i) => ({ id: `l${m.id}-${i + 1}`, ...p })));
  const label = tourLabel(c);
  await applySeries(x, {
    key: t.id, name: label, level: LEVEL_REPUBLIC, date: t.startsOn ?? localDateOf(until.toISOString())!, reason: label, actorId: t.protocolClosedById, plays,
  });
  return true;
}

/** Все туры, у которых сутки прошли (команда `settle_protocols`). */
export async function settleDue(x: Exec, now = new Date()): Promise<number> {
  const due = await x.select({ id: tours.id }).from(tours).where(and(
    isNotNull(tours.protocolClosedAt), isNull(tours.finalizedAt), lte(tours.protocolClosedAt, new Date(now.getTime() - WINDOW_MS).toISOString()),
  ));
  let n = 0;
  for (const t of due) if (await settle(x, t.id, now)) n += 1;
  return n;
}

/** Ленивая проверка при чтении тура: окно прошло — завершить. Возвращает свежий контекст. */
export async function settleIfDue(c: TourContext): Promise<TourContext> {
  const until = editableUntil(c.tour);
  if (!until || c.tour.finalizedAt || Date.now() < until.getTime()) return c;
  await db().transaction((tx) => settle(tx, c.tour.id));
  return (await tourContext(db(), c.tour.id))!;
}

/** Протокол тура для экрана: состояние, главный судья, окно правки и что можно смотрящему. */
export async function view(x: Exec, c: TourContext, user: User | null) {
  const ms = await tourMatches(x, c.tour.id);
  const state = stateOf(c.tour, ms);
  const chief = c.tour.chiefRefereeId ? { id: c.tour.chiefRefereeId, name: await nameOf(x, c.tour.chiefRefereeId) } : null;
  const staff = await runsTours(x, user);
  return {
    state,
    chief,
    closed_at: isoPy(c.tour.protocolClosedAt),
    closed_by: await nameOf(x, c.tour.protocolClosedById),
    editable_until: editableUntil(c.tour)?.toISOString() ?? null,
    finalized_at: isoPy(c.tour.finalizedAt),
    can_close: state === 'played' && !!user && c.tour.chiefRefereeId === user.id && !c.season.closed,
    can_score: (await scoreRefusal(x, c, user)) === null,
    can_assign: staff && !c.season.closed && !c.tour.protocolClosedAt,
  };
}

/** Туры, где человек — главный судья: для кабинета судьи. */
export async function chiefTours(x: Exec, user: User) {
  const rows = await x.select({ t: tours, d: divisions, s: seasons }).from(tours).innerJoin(divisions, eq(divisions.id, tours.divisionId))
    .innerJoin(seasons, eq(seasons.id, divisions.seasonId)).where(eq(tours.chiefRefereeId, user.id)).orderBy(asc(tours.startsOn), asc(tours.number));
  const out = [];
  for (const { t, d, s } of rows) {
    out.push({
      id: t.id, number: t.number, city: t.city, starts_on: t.startsOn, division: { id: d.id, name: d.name }, season_name: s.name,
      state: stateOf(t, await tourMatches(x, t.id)),
    });
  }
  return out;
}
