import 'server-only';

import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  tournamentsGroupmatch as groupMatches, tournamentsGroupparticipant as groupParts, tournamentsMatch as matches,
  tournamentsTournamentgroup as groups,
} from '../db/schema';
import { isoPy } from '../http/drf';
import type { Tournament } from './admission';
import { FINISHED, IN_PROGRESS, singleElimination, writeBracketGraph, type MatchRow } from './bracket';
import { sectionLabel } from './bracketGraph';
import { hasLowerBracket, isSheetBracket, isSheetFormat, planGraph } from './doubleElimPlan';
import { doubleView } from './doubleElimSchedule';
import { assignPlayoff, playoffJobs, roundLabel, type PlayoffJob } from './playoffPlan';
import { placeBeside, toPlay } from './eventSchedule';
import { allSlots, aware, daysOf, FINAL, person, playoffDraw, rankCompare, withUsers, tableReferees } from './schedule';
import { sideUsers, usersOf } from './sides';
import { forfeitReadyBracketMatches } from './standings';
import { tableFinal } from './tablePools';

/* Плей-офф по итогам групп ✳ (30.11.2026, ENGINE.md «Плей-офф по итогам групп»; тесты — `playoff.test.ts`,
   чистая часть — `playoffPlan.ts`). Когда подтверждён последний матч групп отправленного расписания, сетка
   заводится из карты плей-офф — той же, что видна в «Сетке» (`schedule.playoffDraw`, двое из группы —
   QUESTIONS 10.2): позиции по местам в группах, движок олимпийской системы (`bracket.singleElimination`, со
   связями `winner_next`), пропуск круга — сразу проход. Матчам сразу дают время (слоты игровых дней после
   последнего матча групп), стол и судью стола — по тем же правилам, что группам.

   Матч плей-офф в ответах расписания и счёта — с **отрицательным** номером (`-id`): у матчей групп и сетки
   свои счётчики, и экраны («Мой стол», табло судьи, «Расписание») различают их по знаку, не зная о сетке. */

/** Номер матча плей-офф в ответах: отрицательный (см. выше). */
export const wireId = (m: { id: number }) => -m.id;


/** Группы с игроками по местам (очки, победы, разница партий, посев). */
async function rankedGroups(x: Exec, t: Tournament) {
  const gs = await x.select().from(groups).where(eq(groups.tournamentId, t.id)).orderBy(asc(groups.order), asc(groups.id));
  const members = gs.length ? await withUsers(x, t.id, await x.select().from(groupParts).where(inArray(groupParts.groupId, gs.map((g) => g.id)))) : [];
  return gs.map((g) => ({ g, ranked: members.filter((m) => m.groupId === g.id).sort(rankCompare) }));
}

/** Финал без мест, третьего места и второй сетки — прежняя олимпийская сетка-плакат; остальное — лист (`tablePools.tableFinal`). */
const plain = (t: Tournament) => t.finalFormat === 'single_elimination' && t.noThirdPlaceMatch && !t.playPlaces && !t.lowerFinal;

/** Финал листом: план и кто на какой позиции. */
async function sheetFinal(x: Exec, t: Tournament) {
  const ranked = await rankedGroups(x, t);
  const { plan, seat } = tableFinal(ranked.map((r) => r.ranked.length), {
    pools: ranked.length, advance: t.poolAdvance, finalFormat: t.finalFormat, third: !t.noThirdPlaceMatch, places: t.playPlaces, lowerFinal: t.lowerFinal,
  });
  return { plan, player: (position: number) => { const s = seat(position); return s && ranked[s[0]].ranked[s[1] - 1].userId; } };
}

/** Кто вышел и на какое место — одной строкой: правка счёта группы её менять не должна. */
export async function exitsOf(x: Exec, t: Tournament): Promise<string> {
  if (plain(t)) return JSON.stringify(await seededPositions(x, t));
  const { plan, player } = await sheetFinal(x, t);
  return JSON.stringify(plan.flatMap((m) => [m.a, m.b].flatMap((s) => ('seed' in s ? [[s.seed, player(s.seed)]] : []))));
}

/** Позиции сетки сверху вниз по карте: игрок и метка («A1»); `null` — пропуск круга. */
export async function seededPositions(x: Exec, t: Tournament): Promise<({ userId: string; label: string } | null)[]> {
  const ranked = await rankedGroups(x, t);
  return playoffDraw(ranked.map((r) => r.ranked.length), t.poolAdvance).map((slot) => {
    if (!slot) return null;
    const { g, ranked: list } = ranked[slot[0]];
    return { userId: list[slot[1] - 1].userId, label: `${g.name}${slot[1]}` };
  });
}

export const hasPlayoff = async (x: Exec, t: Tournament) =>
  (await x.select({ id: matches.id }).from(matches).where(eq(matches.tournamentId, t.id)).limit(1)).length > 0;

/** Все матчи групп сыграны (и они есть). */
async function groupsDone(x: Exec, t: Tournament) {
  const rows = await x.select({ status: groupMatches.status }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
    .where(eq(groups.tournamentId, t.id));
  return rows.length > 0 && rows.every((r) => r.status === FINISHED);
}

/** Сетка по расписанию: отправленное расписание формата «группы + плей-офф» или ✳ (04.12.2026) «до двух
    поражений» — у неё сетка и есть весь турнир. */
export const scheduled = (t: Tournament) => (t.format === 'group_playoff' || isSheetFormat(t.format)) && t.scheduleStatus === FINAL;

/** После каждого результата группы: группы сыграны целиком, а сетки ещё нет — завести. Идемпотентно. */
export async function afterGroupResult(x: Exec, t: Tournament): Promise<boolean> {
  if (!scheduled(t) || (await hasPlayoff(x, t)) || !(await groupsDone(x, t))) return false;
  await startPlayoff(x, t);
  return true;
}

/** Завести плей-офф по карте и разложить его по слотам, столам и судьям. */
export async function startPlayoff(x: Exec, t: Tournament) {
  if (!plain(t)) {
    const { plan, player } = await sheetFinal(x, t);
    await writeBracketGraph(x, t, planGraph(plan, player), { autoTables: false });
    await forfeitReadyBracketMatches(x, t);
    await timetable(x, t, toPlay(await x.select().from(matches).where(eq(matches.tournamentId, t.id))));
    return;
  }
  const positions = await seededPositions(x, t);
  await singleElimination(x, t, positions.map((p) => p?.userId ?? null), { autoTables: false });
  const rows = await x.select().from(matches).where(eq(matches.tournamentId, t.id));
  const at = (round: number, number: number) => rows.find((m) => m.roundNumber === round && m.matchNumber === number)!;
  await timetable(x, t, playoffJobs(positions.map((p) => p?.userId ?? null)).map((j) => ({ ...j, key: at(j.round + 1, j.slot + 1).id })));
}

const msOf = (value: string) => Date.parse(isoPy(value)!);

/** Время, стол и судья каждому матчу сетки: круг за кругом, после последнего матча групп; нагрузка судей — вместе
    с групповым этапом. Слотов игровых дней не хватило — матч остаётся без времени (дни задаёт человек). */
async function timetable(x: Exec, t: Tournament, jobs: PlayoffJob<number, string>[]) {
  const refs = t.noTableReferees ? [] : (await tableReferees(x, t)).map((r) => r.id);
  const group = await x.select({ ref: groupMatches.refereeId, at: groupMatches.scheduledAt }).from(groupMatches)
    .innerJoin(groups, eq(groups.id, groupMatches.groupId)).where(eq(groups.tournamentId, t.id));
  const load = new Map<string, number>();
  for (const g of group) if (g.ref) load.set(g.ref, (load.get(g.ref) ?? 0) + 1);
  const lastGroup = Math.max(0, ...group.filter((g) => g.at).map((g) => msOf(g.at!)));
  const slots = allSlots(daysOf(t.scheduleDays), t.scheduleMatchMinutes).filter((s) => Date.parse(aware(s)) > lastGroup);
  // Рядом идут другие разряды ✳ (31.12.2026) — финал встаёт вокруг них; не поместился — обычной раскладкой, время правит человек.
  const beside = await placeBeside(x, t, jobs, { starts: slots.map(aware), minutes: t.scheduleMatchMinutes, tables: t.scheduleTables, referees: refs });
  if (beside && beside !== 'full') {
    for (const [id, at, table, ref] of beside) await x.update(matches).set({ tableNumber: table, refereeId: ref, scheduledAt: at }).where(eq(matches.id, id));
    return;
  }
  for (const [id, slot, table, ref] of assignPlayoff(jobs, t.scheduleTables, refs, load)) {
    await x.update(matches).set({ tableNumber: table, refereeId: ref, scheduledAt: slots[slot] ? aware(slots[slot]) : null }).where(eq(matches.id, id));
  }
}

// ── Для экрана ───────────────────────────────────────────────────────

/** Состояние матча сетки для экрана: готовый, но не начатый (счёта ещё нет) — «ждёт», как матч группы. */
export const playoffStatus = (m: MatchRow) => (m.status === IN_PROGRESS && m.score1 === null ? 'pending' : m.status);

/** Название круга матча сетки; у сетки «до двух поражений» — раздел («Верхняя сетка», «Места 5–6»). */
export async function labelOf(x: Exec, m: MatchRow, t?: Tournament) {
  if (t && (isSheetFormat(t.format) || isSheetBracket(t.format, [m]))) return sectionLabel(m, hasLowerBracket(t));
  const [{ rounds }] = await x.select({ rounds: sql<number>`max(${matches.roundNumber})` }).from(matches).where(eq(matches.tournamentId, m.tournamentId));
  return roundLabel(m.roundNumber - 1, Number(rounds));
}

type Person = ReturnType<typeof person>;
type Side = { label: string; player: Person } | null;

/** Сетка из базы для «Сетки» и строк расписания: игрок с меткой позиции, счёт, победитель, состояние. */
export async function playoffView(x: Exec, t: Tournament) {
  // Сетка «до двух поражений» ✳ (04.12.2026) — видна и в черновике расписания: она и есть расписание.
  if (isSheetFormat(t.format) && t.resultsMode !== 'manual') {
    const v = await doubleView(x, t);
    return v && { advance: 0, rounds: v.rounds, map: [], list: v.list, kind: v.kind, sections: v.sections };
  }
  // Матчи сетки бывают и у турнира «вручную» (`manualResults.ts`) — это не плей-офф.
  if (!scheduled(t)) return null;
  const rows = await x.select().from(matches).where(eq(matches.tournamentId, t.id)).orderBy(asc(matches.roundNumber), asc(matches.matchNumber));
  if (!rows.length) return null;
  if (isSheetBracket(t.format, rows)) {
    const v = (await doubleView(x, t))!;
    return { advance: t.poolAdvance, rounds: v.rounds, map: [], list: v.list, kind: v.kind, sections: v.sections };
  }
  const rounds = Math.max(...rows.map((m) => m.roundNumber));
  const labels = new Map((await seededPositions(x, t)).flatMap((p) => (p ? [[p.userId, p.label] as const] : [])));
  const users = await sideUsers(x, t.id, rows.flatMap((m) => [m.player1Id, m.player2Id]));
  const judges = await usersOf(x, rows.map((m) => m.refereeId));
  const side = (id: string | null): Side => (id ? { label: labels.get(id) ?? '', player: person(users.get(id)) } : null);
  const map = rows.map((m) => ({
    round: m.roundNumber - 1, slot: m.matchNumber - 1, a: side(m.player1Id), b: side(m.player2Id),
    score1: m.score1, score2: m.score2, winner: m.winnerId, status: playoffStatus(m),
  }));
  // Строки «Матчей», «Дня» и «Столов» — матчи с известной парой; проход (пропуск круга) — не матч.
  const played = rows.filter((m) => m.player1Id && m.player2Id);
  const list = played.map((m) => ({
    id: wireId(m), stage: 'playoff', group: 0, group_name: roundLabel(m.roundNumber - 1, rounds), round: null, number: m.matchNumber,
    player1: person(users.get(m.player1Id!)), player2: person(users.get(m.player2Id!)), referee: person(m.refereeId ? judges.get(m.refereeId) : null),
    table: m.tableNumber, scheduled_at: isoPy(m.scheduledAt), status: playoffStatus(m), score1: m.score1, score2: m.score2,
    winner: m.winnerId, is_walkover: m.isWalkover, games: m.games ?? [], called_at: isoPy(m.calledAt), no_referee: m.noReferee,
  }));
  return { advance: t.poolAdvance, rounds, map, list, kind: undefined, sections: undefined };
}

/** Матчи плей-офф судьи стола с известной парой — в идущих турнирах (для «Моего стола»). */
export const refereePlayoffWhere = (userId: string) => and(eq(matches.refereeId, userId), isNotNull(matches.player1Id), isNotNull(matches.player2Id));
