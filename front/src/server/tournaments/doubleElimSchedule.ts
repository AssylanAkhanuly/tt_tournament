import 'server-only';

import { asc, eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { tournamentsMatch as matches, usersUser } from '../db/schema';
import { isoPy } from '../http/drf';
import type { Tournament } from './admission';
import { FINISHED, type MatchRow } from './bracket';
import { sectionLabel, sectionMatches } from './bracketGraph';
import { generateSheetBracket } from './doubleElim';
import { hasLowerBracket } from './doubleElimPlan';
import { assignPlayoff, graphJobs } from './playoffPlan';
import { aware, person, playSlots, tableReferees, type PlayDay } from './schedule';

/* Сетка «до двух поражений» по расписанию ✳ (04.12.2026, ENGINE.md «Двойное выбывание» → «В продукте»; тесты —
   `doubleElimSchedule.test.ts`, по TDD). Черновик главного судьи: сетка федерации по рейтингу (`generateDoubleElimination`
   без столов), каждому матчу, который будет сыгран, — слот игрового дня, стол и судья стола по тем же правилам,
   что у плей-офф (`playoffPlan.assignPlayoff`): в слоте не больше min(столов, судей) матчей, судья — наименее
   загруженный и не тот, кто может в этом матче играть. «Может играть» и «круг» считает `graphJobs` по связям
   сетки: матч нижней сетки раскладывается только после всех, кто его питает. Дальше — общий путь расписания:
   «На согласование», утверждение ГСК, турнир идёт, счёт ведёт судья стола (`scoring.ts`, номер отрицательный). */

/** Матчи, которые будут сыграны: без проходов при заведении и без тех, где второго игрока не будет никогда. */
const toPlay = (rows: MatchRow[]) =>
  graphJobs(rows.map((m) => ({
    id: m.id, round: m.roundNumber, players: [m.player1Id, m.player2Id],
    winnerTo: m.winnerNextId ? ([m.winnerNextId, m.winnerNextSlot as 1 | 2] as [number, 1 | 2]) : null,
    loserTo: m.loserNextId ? ([m.loserNextId, m.loserNextSlot as 1 | 2] as [number, 1 | 2]) : null,
    finished: m.status === FINISHED, winnerId: m.winnerId,
  })));

/** Черновик: сетка федерации и время, стол, судья каждому матчу. Не влезает в игровые дни — ошибка с числами. */
export async function buildDoubleSchedule(x: Exec, t: Tournament, players: string[], o: { tables: number; minutes: number; days: PlayDay[] }) {
  await generateSheetBracket(x, t, players, { autoTables: false });
  const rows = await x.select().from(matches).where(eq(matches.tournamentId, t.id));
  const jobs = toPlay(rows);
  const refs = t.noTableReferees ? [] : (await tableReferees(x, t)).map((r) => r.id);
  const placed = assignPlayoff(jobs, o.tables, refs);
  if (!placed.length) return;
  const starts = playSlots(o.days, o.minutes, Math.max(...placed.map((p) => p[1])) + 1);
  for (const [id, slot, table, ref] of placed) {
    await x.update(matches).set({ tableNumber: table, refereeId: ref, scheduledAt: aware(starts[slot]) }).where(eq(matches.id, id));
  }
}

/** Матчи черновика, которым нужны время и судья, — те же, что раскладывает `buildDoubleSchedule`. ✳ 27.12.2026: при
    малом составе матч нижней сетки с одним возможным игроком времени не получает (закроется проходом сам), а считался
    неразложенным — расписание было не утвердить. У турнира «без судей стола» ✳ (07.12.2026) судья не нужен. */
export const unscheduled = (rows: MatchRow[], noReferees = false) => {
  const played = new Set(toPlay(rows).map((j) => j.key));
  return rows.filter((m) => played.has(m.id) && (m.scheduledAt === null || (!noReferees && m.refereeId === null)));
};

/** Сетка для экрана: встречи по разделам с номерами федерации и строки расписания — матчи с известной парой. */
export async function doubleView(x: Exec, t: Tournament) {
  const rows = await x.select().from(matches).where(eq(matches.tournamentId, t.id)).orderBy(asc(matches.matchNumber));
  if (!rows.length) return null;
  const ids = [...new Set(rows.flatMap((m) => [m.player1Id, m.player2Id, m.refereeId]).filter((v): v is string => !!v))];
  const users = new Map(ids.length ? (await x.select().from(usersUser).where(inArray(usersUser.id, ids))).map((u) => [u.id, u]) : []);
  const lower = hasLowerBracket(t.format);
  const sections = sectionMatches(rows, (id) => person(users.get(id))!, { at: (m) => isoPy(m.scheduledAt), lower });
  const list = rows.filter((m) => m.player1Id && m.player2Id).map((m) => ({
    id: -m.id, stage: 'playoff', group: 0, group_name: sectionLabel(m, lower), round: null, number: m.matchNumber,
    player1: person(users.get(m.player1Id!)), player2: person(users.get(m.player2Id!)), referee: person(m.refereeId ? users.get(m.refereeId) : null),
    table: m.tableNumber, scheduled_at: isoPy(m.scheduledAt), status: m.status === 'in_progress' && m.score1 === null ? 'pending' : m.status,
    score1: m.score1, score2: m.score2, winner: m.winnerId, is_walkover: m.isWalkover, games: m.games ?? [], called_at: isoPy(m.calledAt), no_referee: m.noReferee,
  }));
  return { kind: 'double' as const, rounds: Math.max(...rows.map((m) => m.roundNumber)), sections, list };
}
