import 'server-only';

import { and, asc, eq, inArray, isNotNull, ne } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import {
  nationalNationalteammember as nationalMembers, ratingRatingprofile as profiles, tournamentsGroupmatch as groupMatches, tournamentsMatch as matches,
  tournamentsScorelog as scoreLog, tournamentsTournament as tournaments, tournamentsTournamentgroup as groups, usersUser,
} from '../db/schema';
import { denied, withLogin, type User } from '../auth/session';
import { fileUrl } from '../files/storage';
import { isoPy, isUuid, json, notFound, nowMicro, readData } from '../http/drf';
import { pyInt, pyStr } from '../http/py';
import type { Tournament } from './admission';
import { calledElsewhere } from './eventSchedule';
import { advanceWinnerAndLoser, fetchMatch, heldForDraw, FINISHED, IN_PROGRESS, lockTournament, PENDING, saveMatch, type MatchRow } from './bracket';
import { afterGroupResult, hasPlayoff, labelOf, playoffStatus, refereePlayoffWhere, seededPositions, wireId } from './playoff';
import { canCorrect, settleIfDue } from './protocol';
import { forfeitReadyBracketMatches, recomputeGroupStandings } from './standings';
import { isSheetFormat } from './doubleElimPlan';
import { canCall, canEnterScores, canRun } from './authority';
import { notifyMatchCalled } from './notify';
import { sideNames, sideUsers, usersOf, type SideUser } from './sides';

/* Счёт матча судьёй стола ✳ (перенос back/tournaments/scoring.py — 29.11.2026; flows/09 Э9.2–Э9.5). Судья,
   которого расписание посадило на матч, ведёт его по партиям: партия сразу видна, по набранным партиям —
   «Подтвердить результат», дальше правит только держатель полномочий главного судьи, а после закрытия
   протокола — сам главный судья; правка — всегда с основанием (журнал счёта). Партия — до 11, при 10 : 10 — до
   разрыва в два (TZ.md §6.1). Очки идущей партии живут на телефоне судьи.

   ✳ (30.11.2026) Тем же путём идёт матч плей-офф по итогам групп (`playoff.ts`): номер у него отрицательный,
   результат продвигает победителя по сетке, правка победителя меняет его и в следующем матче — пока тот не
   начат. Последний результат групп заводит плей-офф. */

export class ScoringError extends Error {}
export class ScoringDenied extends ScoringError {}

type GroupMatch = typeof groupMatches.$inferSelect;
type Game = [number, number];
/** Матч группы или плей-офф — у обоих судья, партии, счёт и победитель. */
export type Loaded =
  | { kind: 'group'; m: GroupMatch; g: typeof groups.$inferSelect; t: Tournament }
  | { kind: 'playoff'; m: MatchRow; t: Tournament };
type Row = GroupMatch | MatchRow;

/** Счёт одной партии по правилам. */
export function validGame(a: number, b: number) {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false;
  const [hi, lo] = [Math.max(a, b), Math.min(a, b)];
  if (hi === 11) return lo <= 9;
  return hi > 11 && hi - lo === 2;
}

/** Сколько партий взял каждый. */
export function tally(games: Game[]): [number, number] {
  const s1 = games.filter(([a, b]) => a > b).length;
  return [s1, games.length - s1];
}

const decided = (s1: number, s2: number, n: number) => s1 === n || s2 === n;

function cleanTotal(score1: unknown, score2: unknown, n: number): [number, number] {
  let s1: number, s2: number;
  try { [s1, s2] = [pyInt(score1), pyInt(score2)]; } catch { throw new ScoringError('Счёт — целые числа.'); }
  if (s1 < 0 || s2 < 0 || Math.max(s1, s2) !== n || Math.min(s1, s2) >= n) throw new ScoringError(`Матч до ${n} побед: у победителя ${n}, у проигравшего меньше.`);
  return [s1, s2];
}

/** Партии целиком: каждая по правилам, лишних после решённого матча нет; `finished` — матч обязан быть решён. */
export function cleanGames(games: unknown, n: number, finished = true): Game[] {
  const out: Game[] = [];
  let [s1, s2] = [0, 0];
  for (const g of Array.isArray(games) ? games : []) {
    let a: number, b: number;
    try {
      if (!Array.isArray(g) || g.length < 2) throw new Error();
      [a, b] = [pyInt(g[0]), pyInt(g[1])];
    } catch {
      throw new ScoringError('Партия — два числа.');
    }
    if (decided(s1, s2, n)) throw new ScoringError('Матч уже решён — лишняя партия.');
    if (!validGame(a, b)) throw new ScoringError(`Партия ${a} : ${b} не по правилам: до 11, при 10 : 10 — до разрыва в два.`);
    out.push([a, b]);
    [s1, s2] = tally(out);
  }
  if (finished && out.length && !decided(s1, s2, n)) throw new ScoringError(`Матч до ${n} побед — не доигран.`);
  return out;
}

const gamesOf = (m: Row): Game[] => (Array.isArray(m.games) ? (m.games as Game[]) : []);
const isTableReferee = (m: Row, user: User | null) => !!user && m.refereeId === user.id;

function checkLive(t: Tournament) {
  if (t.scheduleStatus !== 'final') throw new ScoringError('Расписание ещё не отправлено.');
  if (t.status === 'finished') throw new ScoringError('Турнир завершён — счёт не меняется.');
}

/** Счёт по партиям ведёт судья стола, а без судей стола — те, кто вносит итог (`canEnterScores`). Пара вызвана «без судьи» ✳ (09.12.2026,
 *  flows/06 Э6.5) — её счёт вносит главный судья (или тот, у кого полномочия); игроки счёт не вносят (решение владельца
 *  продукта 09.12.2026: «игроки не вносят, только главный судья»). */
export async function mayScore(x: Exec, { m, t }: Loaded, user: User) {
  if (isTableReferee(m, user) || (t.noTableReferees && (await canEnterScores(x, t, user)))) return true;
  return m.noReferee && !!m.calledAt && (await canRun(x, t, user));
}

export async function checkReferee(x: Exec, l: Loaded, user: User, official = false) {
  const { m, t } = l;
  if (!official && !(await mayScore(x, l, user))) throw new ScoringDenied('Счёт вносит судья, назначенный на этот матч.');
  checkLive(t);
  if (m.status === FINISHED) throw new ScoringError('Результат подтверждён — правит только главный судья.');
  if (!m.player1Id || !m.player2Id) throw new ScoringError('Пара этого матча ещё не определена.');
}

export const save = async (x: Exec, l: Loaded, values: Partial<GroupMatch> & Partial<MatchRow>) => {
  if (l.kind === 'group') await x.update(groupMatches).set(values).where(eq(groupMatches.id, l.m.id));
  else await x.update(matches).set(values).where(eq(matches.id, l.m.id));
};

const reread = async (x: Exec, l: Loaded): Promise<Row> =>
  l.kind === 'group' ? (await x.select().from(groupMatches).where(eq(groupMatches.id, l.m.id)))[0] : (await fetchMatch(x, l.m.id))!;

/** Подпись матча в журнале: «A · М3», «1/2 финала · М1». */
const labelFor = async (x: Exec, l: Loaded, m: Row) =>
  l.kind === 'group' ? `${l.g.name} · М${m.matchNumber}` : `${await labelOf(x, l.m, l.t)} · М${m.matchNumber}`;

export async function log(x: Exec, l: Loaded, user: User, action = 'score', reason = '') {
  const fresh = await reread(x, l);
  const ids = [fresh.player1Id, fresh.player2Id, fresh.winnerId].filter((v): v is string => !!v);
  const names = await sideNames(x, l.t.id, ids);
  await x.insert(scoreLog).values({
    tournamentId: l.t.id, enteredById: user.id, enteredByName: user.name || '', kind: l.kind === 'group' ? 'group' : 'bracket',
    matchLabel: await labelFor(x, l, fresh), player1Name: fresh.player1Id ? names.get(fresh.player1Id) ?? '' : '',
    player2Name: fresh.player2Id ? names.get(fresh.player2Id) ?? '' : '', score1: fresh.score1, score2: fresh.score2,
    winnerName: fresh.winnerId ? names.get(fresh.winnerId) ?? '' : '', action, reason, createdAt: nowMicro(),
  });
}

/** «Старт матча»: матч идёт. У матча плей-офф пара готова заранее — старт ставит счёт 0 : 0. */
async function start(x: Exec, l: Loaded, user: User) {
  await checkReferee(x, l, user);
  if (l.kind === 'group' && l.m.status === PENDING) await save(x, l, { status: IN_PROGRESS, score1: 0, score2: 0 });
  if (l.kind === 'playoff' && l.m.score1 === null) await save(x, l, { score1: 0, score2: 0 });
}

/** У командной встречи партии — у личных встреч (`teamScoring.ts`), своих нет ✳ (30.12.2026). */
function byRubbers(l: Loaded) {
  if (l.t.discipline === 'team') throw new ScoringError('Командную встречу ведут по личным встречам.');
}

/** Ход командной встречи, если он сходится с итогом; главный судья внёс другой итог — ход снимается, как партии. */
const teamKept = (l: Loaded, s1: number, s2: number) => {
  const team = l.m.team as { rubbers?: Game[] } | null;
  const [a, b] = tally(team?.rubbers ?? []);
  return a === s1 && b === s2 ? team : null;
};

/** «Записать партию»: счёт партии сразу виден, счёт матча — из партий. */
async function recordGame(x: Exec, l: Loaded, user: User, aIn: unknown, bIn: unknown) {
  await checkReferee(x, l, user);
  byRubbers(l);
  let a: number, b: number;
  try { [a, b] = [pyInt(aIn), pyInt(bIn)]; } catch { throw new ScoringError('Счёт партии — два числа.'); }
  const games = [...gamesOf(l.m)];
  if (decided(...tally(games), l.t.gamesToWin)) throw new ScoringError('Матч уже решён — подтвердите результат.');
  if (!validGame(a, b)) throw new ScoringError(`Партия ${a} : ${b} не по правилам: до 11, при 10 : 10 — до разрыва в два.`);
  games.push([a, b]);
  const [s1, s2] = tally(games);
  await save(x, l, { games, score1: s1, score2: s2, status: IN_PROGRESS });
}

/** Счёт партии по номеру (переключиться на сыгранную и поправить); вся цепочка — снова по правилам. */
async function setGame(x: Exec, l: Loaded, user: User, index: unknown, a: unknown, b: unknown) {
  await checkReferee(x, l, user);
  byRubbers(l);
  const raw: unknown[] = [...gamesOf(l.m)];
  let i: number;
  try { i = pyInt(index); } catch { throw new ScoringError('Номер партии — число.'); }
  if (i < 0 || i > raw.length) throw new ScoringError('Такой партии нет.');
  if (i === raw.length) raw.push([a, b]); else raw[i] = [a, b];
  const games = cleanGames(raw, l.t.gamesToWin, false);
  const [s1, s2] = tally(games);
  await save(x, l, { games, score1: s1, score2: s2, status: IN_PROGRESS });
}

/** Снять последнюю записанную партию — пока результат не подтверждён. */
async function undoGame(x: Exec, l: Loaded, user: User) {
  await checkReferee(x, l, user);
  const games = [...gamesOf(l.m)];
  if (!games.length) throw new ScoringError('Партий нет.');
  games.pop();
  const [s1, s2] = tally(games);
  await save(x, l, { games, score1: s1, score2: s2 });
}

/** Результат матча: счёт, победитель, кто и когда. Группа — таблица заново (и, если группы сыграны, —
    плей-офф); плей-офф — победитель дальше по сетке. */
export async function finishMatch(x: Exec, l: Loaded, user: User, s1: number, s2: number, games: Game[]) {
  const winner = s1 > s2 ? l.m.player1Id! : l.m.player2Id!;
  await save(x, l, { games, team: teamKept(l, s1, s2), score1: s1, score2: s2, winnerId: winner, status: FINISHED, resultById: user.id, resultAt: nowMicro() });
  if (l.kind === 'group') {
    await recomputeGroupStandings(x, l.m.groupId);
    await afterGroupResult(x, l.t);
    return;
  }
  const saved = (await fetchMatch(x, l.m.id))!;
  await advanceWinnerAndLoser(x, saved, winner, winner === saved.player1Id ? saved.player2Id : saved.player1Id);
  // Сетка «до двух поражений» ✳ (04.12.2026): неявившийся проигрывает и следующую встречу (в нижней сетке, за
  // места), как только она собралась.
  if (isSheetFormat(l.t.format)) await forfeitReadyBracketMatches(x, l.t);
}

/** «Подтвердить результат»: из записанных партий (матч решён) или итогом без партий. Итог от главного судьи, секретаря
    или администратора ✳ (27.12.2026) главнее партий судьи стола: не сходятся — партии снимаются, остаётся итог. */
async function submitResult(x: Exec, l: Loaded, user: User, score1: unknown, score2: unknown) {
  const official = await canEnterScores(x, l.t, user);
  await checkReferee(x, l, user, official);
  const n = l.t.gamesToWin;
  let games = [...gamesOf(l.m)];
  let s1: number, s2: number;
  if (official && score1 !== undefined && score2 !== undefined) {
    [s1, s2] = cleanTotal(score1, score2, n);
    const [g1, g2] = tally(games);
    if (g1 !== s1 || g2 !== s2) games = [];
  } else if (games.length) {
    [s1, s2] = tally(games);
    if (!decided(s1, s2, n)) throw new ScoringError(`Матч до ${n} побед, сейчас ${s1} : ${s2}.`);
  } else [s1, s2] = cleanTotal(score1, score2, n);
  await finishMatch(x, l, user, s1, s2, games);
  await log(x, l, user);
}

/** «Вызвать пару на стол» ✳ (09.12.2026; flows/06 Э6.6): пара и стол известны, матч не сыгран. Повторный вызов
 *  меняет режим. Игрокам и судье стола — уведомление «вы вызваны на стол N». */
async function callPair(x: Exec, l: Loaded, user: User, noRefereeIn: unknown) {
  const { m, t } = l;
  if (!(await canCall(x, t, user))) throw new ScoringDenied('Пару вызывает главный судья или тот, у кого полномочия.');
  checkLive(t);
  if (m.status === FINISHED) throw new ScoringError('Матч уже сыгран.');
  if (!m.player1Id || !m.player2Id) throw new ScoringError('Пара этого матча ещё не определена.');
  if (!m.tableNumber) throw new ScoringError('У матча нет стола.');
  if (await calledElsewhere(x, t, [m.player1Id, m.player2Id])) throw new ScoringError('Игрок сейчас на столе в другом разряде.');
  const noReferee = noRefereeIn === true || noRefereeIn === 'true';
  if (!noReferee && !m.refereeId && !t.noTableReferees) throw new ScoringError('На столе нет судьи — вызовите пару «без судьи».');
  await save(x, l, { calledAt: nowMicro(), calledById: user.id, noReferee });
  await notifyMatchCalled(x, { ...m, noReferee }, l.kind === 'group' ? 'group' : 'bracket', t.id);
}

/** Сменился победитель матча плей-офф: в следующем матче он заменяет прежнего — пока тот матч не начат
    (ENGINE.md R4; пошаговое правило для сыгранной ветки ждём от судей — QUESTIONS 21.8). У сетки «до двух
    поражений» ✳ (04.12.2026) так же меняется и проигравший в нижней сетке или встрече за места. */
async function moveWinner(x: Exec, m: MatchRow, winner: string) {
  if (m.winnerId === winner) return;
  const loser = winner === m.player1Id ? m.player2Id : m.player1Id;
  const moves = ([[m.winnerNextId, m.winnerNextSlot, winner], [m.loserNextId, m.loserNextSlot, loser]] as const)
    .filter(([id]) => id !== null);
  const targets = [];
  for (const [id, slot, who] of moves) {
    const next = (await fetchMatch(x, id))!;
    if (await heldForDraw(x, m, next)) continue;
    if (next.status === FINISHED || next.score1 !== null) throw new ScoringError('Следующий матч сетки уже начат — победителя не изменить.');
    targets.push({ next, slot, who });
  }
  for (const { next, slot, who } of targets) {
    if (slot === 1) next.player1Id = who; else next.player2Id = who;
    await saveMatch(x, next);
  }
}

/** Правка подтверждённого результата — держатель полномочий главного судьи, после закрытия протокола — главный
    судья; всегда с основанием, в журнал. Правка в группе после начала плей-офф не должна менять вышедших. */
async function correct(x: Exec, l: Loaded, user: User, games: unknown, score1: unknown, score2: unknown, reasonIn: unknown) {
  if (!(await canCorrect(x, l.t, user))) {
    checkLive(l.t);
    throw new ScoringDenied(l.t.protocolClosedAt ? 'Закрытый протокол правит только главный судья.' : 'Подтверждённый результат правит тот, у кого полномочия главного судьи.');
  }
  checkLive(l.t);
  const reason = (reasonIn === null || reasonIn === undefined ? '' : pyStr(reasonIn)).trim().slice(0, 300);
  if (!reason) throw new ScoringError('Укажите основание правки.');
  if (l.m.status !== FINISHED || l.m.isWalkover) throw new ScoringError('Править можно только подтверждённый результат.');
  const n = l.t.gamesToWin;
  const clean = cleanGames(games, n);
  const [s1, s2] = clean.length ? tally(clean) : cleanTotal(score1, score2, n);
  const winner = s1 > s2 ? l.m.player1Id! : l.m.player2Id!;
  if (l.kind === 'playoff') await moveWinner(x, l.m, winner);
  const before = l.kind === 'group' && (await hasPlayoff(x, l.t)) ? JSON.stringify(await seededPositions(x, l.t)) : null;
  await save(x, l, { games: clean, team: teamKept(l, s1, s2), score1: s1, score2: s2, winnerId: winner, resultById: user.id, resultAt: nowMicro() });
  if (l.kind === 'group') {
    await recomputeGroupStandings(x, l.m.groupId);
    if (before !== null && JSON.stringify(await seededPositions(x, l.t)) !== before) {
      throw new ScoringError('Плей-офф уже идёт: правка меняет выход из группы.');
    }
  }
  await log(x, l, user, 'correct', reason);
}

// ── Вид для экрана ───────────────────────────────────────────────────

type Extras = Map<string, { region?: string; sex?: string; figure?: string | null }>;

/** Регион и пол — из рейтинговой карточки; фигура — снимок «в рост» учётки ✳ (09.12.2026, миграция 0023), а у члена
 *  сборной — его фигура из профиля сборной (она главнее). */
export async function peopleExtras(x: Exec, ids: string[]): Promise<Extras> {
  const out: Extras = new Map();
  if (!ids.length) return out;
  for (const p of await x.select({ u: profiles.userId, region: profiles.region, sex: profiles.sex }).from(profiles).where(inArray(profiles.userId, ids))) {
    out.set(p.u, { region: p.region, sex: p.sex });
  }
  for (const u of await x.select({ u: usersUser.id, figure: usersUser.figure }).from(usersUser).where(and(inArray(usersUser.id, ids), isNotNull(usersUser.figure)))) {
    if (u.figure) out.set(u.u, { ...(out.get(u.u) ?? {}), figure: fileUrl(u.figure) });
  }
  for (const m of await x.select({ u: nationalMembers.userId, figure: nationalMembers.figure }).from(nationalMembers)
    .where(and(inArray(nationalMembers.userId, ids), ne(nationalMembers.figure, ''))).orderBy(asc(nationalMembers.id))) {
    out.set(m.u, { ...(out.get(m.u) ?? {}), figure: fileUrl(m.figure) });
  }
  return out;
}

function personOf(u: SideUser | undefined, extras: Extras) {
  if (!u) return null;
  const e = extras.get(u.id) ?? {};
  return { id: u.id, name: u.name, avatar: fileUrl(u.avatar), region: u.members ? '' : (e.region ?? ''), sex: e.sex ?? '', figure: e.figure ?? null, members: u.members ?? [] };
}

export async function serialize(x: Exec, l: Loaded, user: User, extrasIn?: Extras) {
  const { m, t } = l;
  const pair = [m.player1Id, m.player2Id].filter((v): v is string => !!v);
  const extras = extrasIn ?? (await peopleExtras(x, pair));
  const users = await sideUsers(x, t.id, pair);
  const by = (await usersOf(x, [m.resultById])).get(m.resultById ?? '');
  const finished = m.status === FINISHED;
  const live = t.scheduleStatus === 'final' && t.status !== 'finished';
  return {
    id: l.kind === 'group' ? m.id : wireId(m),
    tournament: { id: t.id, name: t.name },
    group: l.kind === 'group' ? l.g.name : await labelOf(x, l.m, l.t),
    round: l.kind === 'group' ? l.m.roundNumber : null,
    table: m.tableNumber,
    scheduled_at: isoPy(m.scheduledAt),
    status: l.kind === 'group' ? m.status : playoffStatus(l.m),
    games_to_win: t.gamesToWin,
    discipline: t.discipline,
    player1: personOf(m.player1Id ? users.get(m.player1Id) : undefined, extras),
    player2: personOf(m.player2Id ? users.get(m.player2Id) : undefined, extras),
    games: m.games ?? [],
    score1: m.score1,
    score2: m.score2,
    winner_id: m.winnerId,
    is_walkover: m.isWalkover,
    result_by: by?.name ?? '',
    result_at: isoPy(m.resultAt),
    can_score: live && !finished && isTableReferee(m, user) && !!m.player1Id && !!m.player2Id,
    called_at: isoPy(m.calledAt),
    no_referee: m.noReferee,
    can_correct: live && finished && !m.isWalkover && (await canCorrect(x, t, user)),
  };
}

/** Матч по номеру из адреса: положительный — матч группы, отрицательный — плей-офф. */
export async function load(x: Exec, pk: string, matchId: string, lock = false): Promise<Loaded | null> {
  if (!isUuid(pk) || !/^-?\d+$/.test(matchId)) return null;
  if (lock) await lockTournament(x, pk);
  const id = Number(matchId);
  if (id < 0) {
    const q = x.select({ m: matches, t: tournaments }).from(matches).innerJoin(tournaments, eq(tournaments.id, matches.tournamentId))
      .where(and(eq(matches.id, -id), eq(matches.tournamentId, pk), inArray(tournaments.format, ['groups', 'group_playoff', 'double_elimination', 'single_elimination', 'pools'])));
    const [row] = lock ? await q.for('update', { of: matches }) : await q;
    return row ? { kind: 'playoff', ...row } : null;
  }
  const q = x.select({ m: groupMatches, g: groups, t: tournaments }).from(groupMatches)
    .innerJoin(groups, eq(groups.id, groupMatches.groupId)).innerJoin(tournaments, eq(tournaments.id, groups.tournamentId))
    .where(and(eq(groupMatches.id, id), eq(groups.tournamentId, pk)));
  const [row] = lock ? await q.for('update', { of: groupMatches }) : await q;
  return row ? { kind: 'group', ...row } : null;
}

// ── Ручки ────────────────────────────────────────────────────────────

/** GET /api/tournaments/my-table/ — матчи групп и плей-офф (с известной парой), на которые судью посадили, в
    идущих турнирах; по времени. */
export const myTableRoute = withLogin(async (_request, _ctx, user) => {
  const x = db();
  const live = and(eq(tournaments.scheduleStatus, 'final'), ne(tournaments.status, 'finished'));
  const group = await x.select({ m: groupMatches, g: groups, t: tournaments }).from(groupMatches)
    .innerJoin(groups, eq(groups.id, groupMatches.groupId)).innerJoin(tournaments, eq(tournaments.id, groups.tournamentId))
    .where(and(eq(groupMatches.refereeId, user.id), live))
    .orderBy(asc(groupMatches.scheduledAt), asc(groupMatches.tableNumber), asc(groupMatches.matchNumber), asc(groupMatches.id));
  const playoff = await x.select({ m: matches, t: tournaments }).from(matches).innerJoin(tournaments, eq(tournaments.id, matches.tournamentId))
    .where(and(refereePlayoffWhere(user.id), live)).orderBy(asc(matches.scheduledAt), asc(matches.roundNumber), asc(matches.matchNumber));
  const loaded: Loaded[] = [...group.map((r) => ({ kind: 'group' as const, ...r })), ...playoff.map((r) => ({ kind: 'playoff' as const, ...r }))];
  const extras = await peopleExtras(x, [...new Set(loaded.flatMap((r) => [r.m.player1Id, r.m.player2Id]).filter((v): v is string => !!v))]);
  const out = [];
  for (const r of loaded) out.push(await serialize(x, r, user, extras));
  // Матчи группы, затем плей-офф: время у плей-офф позже последнего матча групп.
  return json({ matches: out });
});

type Ctx = { params: Promise<{ pk: string; matchId: string }> };

/** GET /api/tournaments/<pk>/group-matches/<id>/scoring/ — матч со счётом по партиям (любому вошедшему). */
export const scoringRoute = withLogin(async (_request, ctx: Ctx, user) => {
  const { pk, matchId } = await ctx.params;
  const x = db();
  const l = await load(x, pk, matchId);
  if (!l) return notFound();
  const t = await settleIfDue(l.t);
  return json(await serialize(x, { ...l, t }, user));
});

class UnknownAction extends Error {}

/** POST … {action: call | start | game | set_game | undo | submit | correct, …}. */
export const scoringPostRoute = withLogin(async (request, ctx: Ctx, user) => {
  const { pk, matchId } = await ctx.params;
  const x = db();
  const first = await load(x, pk, matchId);
  if (!first) return notFound();
  await settleIfDue(first.t);
  const d = await readData(request);
  try {
    await x.transaction(async (tx) => {
      const l = (await load(tx, pk, matchId, true))!;
      switch (d.action) {
        case 'call': return callPair(tx, l, user, d.no_referee);
        case 'start': return start(tx, l, user);
        case 'game': return recordGame(tx, l, user, d.a, d.b);
        case 'set_game': return setGame(tx, l, user, d.index, d.a, d.b);
        case 'undo': return undoGame(tx, l, user);
        case 'submit': return submitResult(tx, l, user, d.score1, d.score2);
        case 'correct': return correct(tx, l, user, d.games, d.score1, d.score2, d.reason);
        default: throw new UnknownAction();
      }
    });
  } catch (e) {
    if (e instanceof UnknownAction) return json({ detail: 'Неизвестное действие.' }, { status: 400 });
    if (e instanceof ScoringDenied) return denied(user, e.message);
    if (e instanceof ScoringError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
  return json(await serialize(x, (await load(x, pk, matchId))!, user));
});
