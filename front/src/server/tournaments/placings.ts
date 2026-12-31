import 'server-only';

import { eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { tournamentsGroupparticipant as groupParts, tournamentsMatch as matches, tournamentsTournamentgroup as groups } from '../db/schema';
import { fileUrl } from '../files/storage';
import { sideUsers } from './sides';
import type { Tournament } from './admission';
import { finalPlaces } from './bracketGraph';
import { isSheetBracket } from './doubleElimPlan';
import { peopleExtras } from './scoring';

/* Итоговые места турнира ✳ (01.12.2026, решение владельца продукта: вкладка «Результаты» как «Race Result»).

   Плей-офф (сетка — матчи `tournaments_match`): победитель финала — 1, проигравший — 2, проигравшие полуфиналов
   делят 3-е, четвертьфиналов — 5-е, круга k от финала — 2^k + 1 (как принято в настольном теннисе). Кто в сетку не
   вышел — дальше, по месту в группе: все третьи места групп делят одно место, за ними четвёртые и т. д.; внутри —
   очки, победы, разница партий. Без сетки (одна группа) — места группы. Ручной ввод результатов мест не даёт.
   Матчи, внесённые списком ✳ (29.12.2026, замечание федерации): не сетка — в последнем круге не один матч; мест такой
   список не даёт (`place: null`), остаются победы и поражения. Раньше весь список считался финалом, и каждый
   получал 1 или 2 по своему последнему матчу.
   Сетка «до двух поражений» ✳ (04.12.2026) — места по последней встрече игрока (`bracketGraph.finalPlaces`). */

export type Placing = {
  /** `null` — турнир мест не даёт (матчи внесены списком). */
  place: number | null;
  player: { id: string; name: string; avatar: string | null; region: string; sex: string; figure: string | null };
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
  const sheet = isSheetBracket(t.format, ms);
  const last = Math.max(0, ...ms.map((m) => m.roundNumber));
  const list = !sheet && ms.filter((m) => m.roundNumber === last && !m.isConsolation).length > 1;
  if (sheet || list) {
    for (const m of ms) {
      if (!m.winnerId || !m.player1Id || !m.player2Id) continue;
      add(won, m.winnerId);
      add(lost, m.winnerId === m.player1Id ? m.player2Id : m.player1Id);
    }
    const got = sheet ? [...finalPlaces(ms)] : [];
    // «До одного поражения» (лист 32-1 на 32 позиции): при неполной сетке места листа идут с пропусками (полоса
    // проигравших первого круга — 17…32 и при восьми участниках) — места занимаются подряд в их порядке ✳
    // (07.12.2026; правило **наше**, в книге его нет).
    // Делящие место ✳ (30.12.2026: два третьих, выбывшие подгрупп) остаются на одном.
    if (t.format !== 'double_elimination') {
      const raw = got.sort((a, b) => a[1] - b[1]).map((e) => e[1]);
      got.forEach((e) => (e[1] = raw.indexOf(e[1]) + 1));
    }
    for (const [id, p] of got) place.set(id, p);
  } else if (ms.length) {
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
  const rest = list ? [] : parts.filter((p) => !place.has(p.userId)).sort((a, b) => groupPlace.get(a.userId)! - groupPlace.get(b.userId)! || compare(a, b));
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

  const ids = list ? [...new Set([...won.keys(), ...lost.keys()])] : [...place.keys()];
  if (!ids.length) return [];
  const users = await sideUsers(x, t.id, ids);
  const extras = await peopleExtras(x, ids);
  return ids
    .filter((id) => users.has(id))
    .map((id) => {
      const u = users.get(id)!;
      const e = extras.get(id) ?? {};
      return {
        place: place.get(id) ?? null,
        player: { id, name: u.name, avatar: fileUrl(u.avatar), region: e.region ?? '', sex: u.sex ?? '', figure: e.figure ?? null },
        wins: won.get(id) ?? 0,
        losses: lost.get(id) ?? 0,
      };
    })
    .sort((a, b) => (a.place ?? 0) - (b.place ?? 0) || (list ? b.wins - a.wins || a.losses - b.losses : 0) || a.player.name.localeCompare(b.player.name, 'ru'));
}
