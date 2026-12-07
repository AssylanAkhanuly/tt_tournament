import 'server-only';

import { eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { tournamentsGroupparticipant as groupParts, tournamentsMatch as matches, tournamentsTournamentgroup as groups, usersUser } from '../db/schema';
import { fileUrl } from '../files/storage';
import type { Tournament } from './admission';
import { finalPlaces } from './bracketGraph';
import { isSheetFormat } from './doubleElimPlan';
import { peopleExtras } from './scoring';

/* Итоговые места турнира ✳ (01.12.2026, решение владельца продукта: вкладка «Результаты» как «Race Result»).

   Плей-офф (сетка — матчи `tournaments_match`): победитель финала — 1, проигравший — 2, проигравшие полуфиналов
   делят 3-е, четвертьфиналов — 5-е, круга k от финала — 2^k + 1 (как принято в настольном теннисе). Кто в сетку не
   вышел — дальше, по месту в группе: все третьи места групп делят одно место, за ними четвёртые и т. д.; внутри —
   очки, победы, разница партий. Без сетки (одна группа) — места группы. Ручной ввод результатов мест не даёт.
   Сетка «до двух поражений» ✳ (04.12.2026) — места по последней встрече игрока (`bracketGraph.finalPlaces`). */

export type Placing = {
  place: number;
  player: { id: string; name: string; avatar: string | null; region: string; figure: string | null };
  wins: number;
  losses: number;
};

type Part = typeof groupParts.$inferSelect;
const compare = (a: Part, b: Part) => b.points - a.points || b.wins - a.wins || b.diff - a.diff || a.seed - b.seed;

export async function placings(x: Exec, t: Tournament): Promise<Placing[]> {
  const place = new Map<string, number>();
  const won = new Map<string, number>();
  const lost = new Map<string, number>();
  const add = (m: Map<string, number>, id: string) => m.set(id, (m.get(id) ?? 0) + 1);

  // Сетка: места по кругу вылета; у сетки «до двух поражений» ✳ (04.12.2026) — каждое место разыгрывается, место
  // даёт последняя встреча игрока (`finalPlaces`: победитель встречи без продолжения — `place_lo`, проигравший —
  // `place_hi`; у 16 два третьих места, как на листе федерации).
  const ms = await x.select().from(matches).where(eq(matches.tournamentId, t.id));
  if (ms.length && isSheetFormat(t.format)) {
    for (const m of ms) {
      if (!m.winnerId || !m.player1Id || !m.player2Id) continue;
      add(won, m.winnerId);
      add(lost, m.winnerId === m.player1Id ? m.player2Id : m.player1Id);
    }
    const got = [...finalPlaces(ms)];
    // «До одного поражения» (лист 32-1 на 32 позиции): при неполной сетке места листа идут с пропусками (полоса
    // проигравших первого круга — 17…32 и при восьми участниках) — места занимаются подряд в их порядке ✳
    // (07.12.2026; правило **наше**, в книге его нет).
    if (t.format === 'single_elimination') got.sort((a, b) => a[1] - b[1]).forEach((e, i) => (e[1] = i + 1));
    for (const [id, p] of got) place.set(id, p);
  } else if (ms.length) {
    const last = Math.max(...ms.map((m) => m.roundNumber));
    for (const m of ms) {
      if (!m.winnerId) continue;
      const loser = m.player1Id === m.winnerId ? m.player2Id : m.player1Id;
      add(won, m.winnerId);
      if (m.roundNumber === last) place.set(m.winnerId, 1);
      if (loser) {
        add(lost, loser);
        place.set(loser, 2 ** (last - m.roundNumber) + 1);
      }
    }
  }

  // Группы: место в группе; кто не вышел в сетку — после неё, местами групп.
  const parts = (await x.select({ p: groupParts }).from(groupParts).innerJoin(groups, eq(groups.id, groupParts.groupId)).where(eq(groups.tournamentId, t.id))).map((r) => r.p);
  const groupPlace = new Map<string, number>();
  for (const g of new Set(parts.map((p) => p.groupId))) {
    parts.filter((p) => p.groupId === g).sort(compare).forEach((p, i) => groupPlace.set(p.userId, i + 1));
  }
  for (const p of parts) {
    won.set(p.userId, (won.get(p.userId) ?? 0) + p.wins);
    lost.set(p.userId, (lost.get(p.userId) ?? 0) + p.losses);
  }
  const rest = parts.filter((p) => !place.has(p.userId)).sort((a, b) => groupPlace.get(a.userId)! - groupPlace.get(b.userId)! || compare(a, b));
  let next = place.size + 1;
  for (let i = 0; i < rest.length; ) {
    const gp = groupPlace.get(rest[i].userId);
    const bucket = rest.slice(i).filter((p, k) => k === 0 || groupPlace.get(p.userId) === gp);
    // Без сетки места не делятся: одна группа — её порядок.
    const shared = place.size > 0 && bucket.length > 1;
    let j = 0;
    while (i + j < rest.length && groupPlace.get(rest[i + j].userId) === gp) {
      place.set(rest[i + j].userId, shared ? next : next + j);
      j += 1;
    }
    next += j;
    i += j;
  }

  const ids = [...place.keys()];
  if (!ids.length) return [];
  const users = new Map((await x.select().from(usersUser).where(inArray(usersUser.id, ids))).map((u) => [u.id, u]));
  const extras = await peopleExtras(x, ids);
  return ids
    .filter((id) => users.has(id))
    .map((id) => {
      const u = users.get(id)!;
      const e = extras.get(id) ?? {};
      return {
        place: place.get(id)!,
        player: { id, name: u.name, avatar: fileUrl(u.avatar), region: e.region ?? '', figure: e.figure ?? null },
        wins: won.get(id) ?? 0,
        losses: lost.get(id) ?? 0,
      };
    })
    .sort((a, b) => a.place - b.place || a.player.name.localeCompare(b.player.name, 'ru'));
}
