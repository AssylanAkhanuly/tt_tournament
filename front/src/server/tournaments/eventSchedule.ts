import 'server-only';

import { and, eq, inArray, isNotNull, ne } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { tournamentsGroupmatch as groupMatches, tournamentsMatch as matches, tournamentsTournamentgroup as groups } from '../db/schema';
import type { Tournament } from './admission';
import { FINISHED, type MatchRow } from './bracket';
import { placeAround, type PlanJob, type Taken } from './eventPlan';
import { siblingsOf } from './events';
import { graphJobs } from './playoffPlan';
import { sidePlayers } from './sides';

/* Расписание разряда рядом с остальными ✳ (30.12.2026, ENGINE.md «Несколько разрядов в одном турнире»): чем заняты столы, судьи и
   игроки в других разрядах, и раскладка вокруг этого (`eventPlan.placeAround`). */

/** Матчи, которые будут сыграны: без проходов при заведении и без тех, где второго игрока не будет никогда. */
export const toPlay = (rows: MatchRow[]) =>
  graphJobs(rows.map((m) => ({
    id: m.id, round: m.roundNumber, players: [m.player1Id, m.player2Id],
    winnerTo: m.winnerNextId ? ([m.winnerNextId, m.winnerNextSlot as 1 | 2] as [number, 1 | 2]) : null,
    loserTo: m.loserNextId ? ([m.loserNextId, m.loserNextSlot as 1 | 2] as [number, 1 | 2]) : null,
    finished: m.status === FINISHED, winnerId: m.winnerId,
  })));

/** Занятое другими разрядами. Пара сетки ещё не известна — заняты все, кто может до неё дойти. */
export async function takenByOthers(x: Exec, t: Tournament): Promise<Taken[]> {
  const out: Taken[] = [];
  for (const s of await siblingsOf(x, t)) {
    if (s.status === 'cancelled') continue;
    const inGroups = (await x.select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
      .where(and(eq(groups.tournamentId, s.id), isNotNull(groupMatches.scheduledAt)))).map((r) => r.m);
    const bracket = await x.select().from(matches).where(eq(matches.tournamentId, s.id));
    const may = new Map(toPlay(bracket).map((j) => [j.key, j.players]));
    const rows = [
      ...inGroups.map((m) => ({ m, leads: [m.player1Id, m.player2Id] })),
      ...bracket.filter((m) => m.scheduledAt).map((m) => ({ m, leads: may.get(m.id) ?? [m.player1Id, m.player2Id].filter((v): v is string => !!v) })),
    ];
    const players = await sidePlayers(x, s.id, [...new Set(rows.flatMap((r) => r.leads))]);
    for (const { m, leads } of rows) {
      const start = Date.parse(m.scheduledAt!);
      out.push({ start, end: start + s.scheduleMatchMinutes * 60_000, table: m.tableNumber, referee: m.refereeId, players: leads.flatMap((u) => players.get(u) ?? [u]) });
    }
  }
  return out;
}

/** Время, стол и судья вокруг других разрядов: `[ключ, начало слота, стол, судья]`. Других расписаний нет — `null`: раскладывают
    обычные правила. Не поместилось — `'full'`. `starts` — слоты игровых дней со сдвигом пояса. */
export async function placeBeside<K>(x: Exec, t: Tournament, jobs: PlanJob<K>[], o: { starts: string[]; minutes: number; tables: number; referees: string[] }): Promise<[K, string, number, string | null][] | 'full' | null> {
  const taken = await takenByOthers(x, t);
  if (!taken.length) return null;
  const players = await sidePlayers(x, t.id, [...new Set(jobs.flatMap((j) => j.players))]);
  const at = new Map(o.starts.map((s) => [Date.parse(s), s]));
  const placed = placeAround(jobs.map((j) => ({ ...j, players: j.players.flatMap((u) => players.get(u) ?? [u]) })), {
    starts: [...at.keys()], length: o.minutes * 60_000, tables: o.tables, referees: o.referees, taken,
  });
  return placed ? placed.map((p) => [p.key, at.get(p.start)!, p.table, p.referee]) : 'full';
}

/** Кто из сторон матча сейчас вызван на стол в другом разряде — id людей. */
export async function calledElsewhere(x: Exec, t: Tournament, leads: string[]): Promise<boolean> {
  const others = (await siblingsOf(x, t)).map((s) => s.id);
  if (!others.length) return false;
  const mine = new Set([...(await sidePlayers(x, t.id, leads)).values()].flat());
  const live = [
    ...(await x.select({ t: matches.tournamentId, a: matches.player1Id, b: matches.player2Id }).from(matches)
      .where(and(inArray(matches.tournamentId, others), isNotNull(matches.calledAt), ne(matches.status, FINISHED)))),
    ...(await x.select({ t: groups.tournamentId, a: groupMatches.player1Id, b: groupMatches.player2Id }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
      .where(and(inArray(groups.tournamentId, others), isNotNull(groupMatches.calledAt), ne(groupMatches.status, FINISHED)))),
  ];
  for (const m of live) if ([...(await sidePlayers(x, m.t, [m.a, m.b])).values()].flat().some((u) => mine.has(u))) return true;
  return false;
}
