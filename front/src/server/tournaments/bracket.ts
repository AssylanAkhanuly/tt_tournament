import 'server-only';

import { and, asc, desc, eq, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  ratingRatingprofile as profiles, tournamentsGroupmatch as groupMatches,
  tournamentsGroupparticipant as groupParts, tournamentsMatch as matches, tournamentsSidemember as sideMembers, tournamentsTournament as tournaments,
  tournamentsTournamentgroup as groups, tournamentsTournamentparticipant as participants, tournamentsTournamenttable as tables,
} from '../db/schema';
import { sideRating } from '@/shared/lib/side';
import type { Tournament } from './admission';
import type { GraphMatch } from './bracketGraph';
import { notifyMatchReady } from './notify';
import { holdsFinal } from './bracketDraw';
import { planNumber, poolOf, sheetNumber } from './poolsPlan';
import { seedOrder as standardSeedOrder } from './playoffDraw';

/* Движок сеток ✳ (перенос back/tournaments/bracket.py — 29.11.2026, ENGINE.md): олимпийская система,
   сетка «за все места» (лестница RTTF), группы змейкой по рейтингу, плей-офф из групп, продвижение
   победителя и проигравшего, отмена результата. Логика та же, строка в строку; матчи читаются из базы
   заново там, где Python брал их запросом, — иначе устаревшая копия затёрла бы соседнюю правку. */

export type MatchRow = typeof matches.$inferSelect;
type MatchInsert = typeof matches.$inferInsert;

export const PENDING = 'pending';
export const IN_PROGRESS = 'in_progress';
export const SCORE_PROPOSED = 'score_proposed';
export const FINISHED = 'finished';

export { seedOrder as standardSeedOrder } from './playoffDraw';

export const blankMatch = (fields: Partial<MatchInsert> & Pick<MatchInsert, 'tournamentId' | 'roundNumber' | 'matchNumber'>): MatchInsert => ({
  score1: null, score2: null, status: PENDING, player1Id: null, player2Id: null, winnerId: null, tableNumber: null,
  isConsolation: false, loserNextId: null, loserNextSlot: null, winnerNextId: null, winnerNextSlot: null, placeHi: null, placeLo: null,
  isWalkover: false, pool: null, proposedAt: null, proposedById: null, proposedScore1: null, proposedScore2: null, proposedWinnerId: null,
  ...fields,
});

/** Записать матч целиком (как `save()` Django). */
export async function saveMatch(x: Exec, m: MatchRow): Promise<MatchRow> {
  const { id, ...rest } = m;
  const [saved] = await x.update(matches).set(rest).where(eq(matches.id, id)).returning();
  return saved;
}

export const fetchMatch = async (x: Exec, id: number | null | undefined) =>
  id === null || id === undefined ? null : ((await x.select().from(matches).where(eq(matches.id, id)))[0] ?? null);

// ── Столы ────────────────────────────────────────────────────────────

/** Свободный стол с наименьшим номером — матчу сетки; столов нет — ничего. */
export async function autoAssignTable(x: Exec, match: MatchRow): Promise<MatchRow> {
  // Матч плей-офф по расписанию ✳ (30.11.2026): стол и время ему уже дало расписание — не перебиваем.
  if (match.scheduledAt !== null) return match;
  const active = await x.select().from(tables).where(and(eq(tables.tournamentId, match.tournamentId), eq(tables.isActive, true))).orderBy(asc(tables.number));
  if (!active.length) return match;
  const used = new Set((await x.select({ n: matches.tableNumber }).from(matches).where(and(
    eq(matches.tournamentId, match.tournamentId), inArray(matches.status, [IN_PROGRESS, SCORE_PROPOSED]), ne(matches.id, match.id), isNotNull(matches.tableNumber),
  ))).map((r) => r.n));
  for (const t of active) {
    if (!used.has(t.number)) {
      const [saved] = await x.update(matches).set({ tableNumber: t.number }).where(eq(matches.id, match.id)).returning();
      await notifyMatchReady(x, saved, 'bracket', match.tournamentId);
      return saved;
    }
  }
  return match;
}

// ── Олимпийская система ──────────────────────────────────────────────

export async function generateBracket(x: Exec, t: Tournament) {
  const parts = await x.select().from(participants).where(eq(participants.tournamentId, t.id)).orderBy(asc(participants.joinedAt), asc(participants.id));
  const n = parts.length;
  if (n < 2) throw new Error('Нужно минимум 2 участника для начала турнира.');
  const size = 2 ** Math.ceil(Math.log2(n));
  await singleElimination(x, t, [...parts.map((p) => p.userId), ...Array(size - n).fill(null)]);
}

/** Сетка на выбывание по готовым позициям сверху вниз (длина — степень двойки, `null` — пропуск круга) ✳
    (30.11.2026): общая для олимпийской системы и плей-офф по карте групп (`playoff.ts`). Прежние матчи турнира —
    прочь. `autoTables` — готовому матчу сразу свободный стол турнира (олимпийская система); у плей-офф по
    расписанию столы и время раскладывает расписание. */
export async function singleElimination(x: Exec, t: Tournament, players: (string | null)[], o: { autoTables?: boolean } = {}) {
  const autoTables = o.autoTables ?? true;
  await x.delete(matches).where(eq(matches.tournamentId, t.id));
  const rounds = Math.round(Math.log2(players.length));
  const size = players.length;
  const map = new Map<string, MatchRow>();
  for (let r = 1; r <= rounds; r++) {
    for (let m = 1; m <= size / 2 ** r; m++) {
      const [rec] = await x.insert(matches).values(blankMatch({ tournamentId: t.id, roundNumber: r, matchNumber: m })).returning();
      map.set(`${r}:${m}`, rec);
    }
  }
  // Связь «победитель идёт в …» ✳ (30.11.2026): без неё следующий круг не видит, кто его питает, и после
  // первого полуфинала закрывал финал проходом (ошибка, перенесённая из Django; ENGINE.md, «Олимпийская система»).
  for (let r = 1; r < rounds; r++) {
    for (let m = 1; m <= size / 2 ** r; m++) {
      const rec = map.get(`${r}:${m}`)!;
      rec.winnerNextId = map.get(`${r + 1}:${Math.ceil(m / 2)}`)!.id;
      rec.winnerNextSlot = m % 2 === 1 ? 1 : 2;
      map.set(`${r}:${m}`, await saveMatch(x, rec));
    }
  }
  const filled = new Set<string>();
  const setSlot = async (r: number, m: number, slot: number, value: string | null): Promise<void> => {
    let rec = map.get(`${r}:${m}`)!;
    if (slot === 1) rec.player1Id = value; else rec.player2Id = value;
    rec = await saveMatch(x, rec);
    map.set(`${r}:${m}`, rec);
    filled.add(`${r}:${m}:${slot}`);
    if (!filled.has(`${r}:${m}:${3 - slot}`)) return;
    const [p1, p2] = [rec.player1Id, rec.player2Id];
    const up = async (winner: string | null) => { if (r < rounds) await setSlot(r + 1, Math.ceil(m / 2), m % 2 === 1 ? 1 : 2, winner); };
    if (p1 === null && p2 === null) {
      rec.status = FINISHED; map.set(`${r}:${m}`, await saveMatch(x, rec)); await up(null);
    } else if (p1 === null || p2 === null) {
      rec.winnerId = p1 ?? p2; rec.status = FINISHED; map.set(`${r}:${m}`, await saveMatch(x, rec)); await up(rec.winnerId);
    } else {
      rec.status = IN_PROGRESS; rec = await saveMatch(x, rec); map.set(`${r}:${m}`, autoTables ? await autoAssignTable(x, rec) : rec);
    }
  };
  for (let m = 1; m <= size / 2; m++) {
    await setSlot(1, m, 1, players[(m - 1) * 2]);
    await setSlot(1, m, 2, players[(m - 1) * 2 + 1]);
  }
}

// ── Сетка «за все места» (лестница RTTF) ────────────────────────────

class Node {
  p: (string | null)[] = [null, null];
  wNext: [Node, number] | null = null;
  lNext: [Node, number] | null = null;
  wPlace: number | null = null;
  lPlace: number | null = null;
  constructor(public idx: number) {}
}
type Out = [Node, 'W' | 'L'];
type Input = string | null | Out;

const isOut = (v: Input): v is Out => Array.isArray(v);

function buildLadder(inputs: Input[], lo: number, nodes: Node[]): void {
  const mk = () => { const nd = new Node(nodes.length); nodes.push(nd); return nd; };
  const out = ([src, kind]: Out, dst: Node, slot: number) => { if (kind === 'W') src.wNext = [dst, slot]; else src.lNext = [dst, slot]; };
  const place = ([src, kind]: Out, pl: number) => { if (kind === 'W') src.wPlace = pl; else src.lPlace = pl; };
  const feed = (node: Node, slot: number, inp: Input) => { if (isOut(inp)) out(inp, node, slot); else node.p[slot] = inp; };

  const m = inputs.length;
  if (m === 1) { place(inputs[0] as Out, lo); return; }
  if (m === 2) {
    const dm = mk();
    feed(dm, 0, inputs[0]); feed(dm, 1, inputs[1]);
    dm.wPlace = lo; dm.lPlace = lo + 1;
    return;
  }
  const j = Math.round(Math.log2(m));
  const wb: Node[][] = [];
  for (let r = 1; r <= j; r++) wb.push(Array.from({ length: m / 2 ** r }, () => mk()));
  for (let i = 0; i < m / 2; i++) { feed(wb[0][i], 0, inputs[2 * i]); feed(wb[0][i], 1, inputs[2 * i + 1]); }
  for (let r = 2; r <= j; r++) {
    for (let i = 0; i < m / 2 ** r; i++) {
      out([wb[r - 2][2 * i], 'W'], wb[r - 1][i], 0);
      out([wb[r - 2][2 * i + 1], 'W'], wb[r - 1][i], 1);
    }
  }
  const final = wb[j - 1][0];
  final.wPlace = lo; final.lPlace = lo + 1;

  let bandHi = lo + m - 1;
  const drop = (louts: Out[]) => {
    const s = louts.length;
    const blo = bandHi - s + 1;
    if (s === 1) place(louts[0], blo); else buildLadder(louts, blo, nodes);
    bandHi = blo - 1;
  };
  const minor = (pool: Out[]) => {
    const wins: Out[] = [], lous: Out[] = [], mats: Node[] = [];
    for (let i = 0; i < pool.length / 2; i++) {
      const dm = mk();
      out(pool[2 * i], dm, 0); out(pool[2 * i + 1], dm, 1);
      wins.push([dm, 'W']); lous.push([dm, 'L']); mats.push(dm);
    }
    return { wins, lous, mats };
  };
  let pool: Out[] = Array.from({ length: m / 2 }, (_, i) => [wb[0][i], 'L'] as Out);
  let wbRound = 1;
  for (;;) {
    const { wins, lous, mats } = minor(pool);
    if (mats.length === 1) { mats[0].wPlace = lo + 2; mats[0].lPlace = lo + 3; break; }
    drop(lous); pool = wins;
    wbRound += 1;
    const wbl: Out[] = Array.from({ length: m / 2 ** wbRound }, (_, i) => [wb[wbRound - 1][i], 'L'] as Out);
    const nwins: Out[] = [], nlous: Out[] = [];
    for (let i = 0; i < pool.length; i++) {
      const dm = mk();
      out(pool[i], dm, 0); out(wbl[i], dm, 1);
      nwins.push([dm, 'W']); nlous.push([dm, 'L']);
    }
    drop(nlous); pool = nwins;
  }
}

/** Сетка «за все места»: основная сетка и лестница утешения, разыгрываются все места. Игроки — в порядке посева. */
export async function generateAllPlacesBracket(x: Exec, t: Tournament, players: string[]) {
  const n = players.length;
  if (n < 2) throw new Error('Нужно минимум 2 участника для плей-офф.');
  const size = 2 ** Math.ceil(Math.log2(n));
  const padded = standardSeedOrder(size).map((s) => (s - 1 < n ? players[s - 1] : null));
  const nodes: Node[] = [];
  buildLadder(padded, 1, nodes);

  const pmin = new Map<number, number>();
  const pmax = new Map<number, number>();
  const range = (nd: Node): [number, number] => {
    if (pmin.has(nd.idx)) return [pmin.get(nd.idx)!, pmax.get(nd.idx)!];
    pmin.set(nd.idx, 1); pmax.set(nd.idx, size);
    const outRange = (pl: number | null, nxt: [Node, number] | null): [number, number] => (pl !== null ? [pl, pl] : range(nxt![0]));
    const [wa, wb2] = outRange(nd.wPlace, nd.wNext);
    const [la, lb] = outRange(nd.lPlace, nd.lNext);
    pmin.set(nd.idx, Math.min(wa, la)); pmax.set(nd.idx, Math.max(wb2, lb));
    return [pmin.get(nd.idx)!, pmax.get(nd.idx)!];
  };
  for (const nd of nodes) range(nd);

  const feeders = new Map<number, Node[]>();
  for (const nd of nodes) {
    if (nd.wNext) feeders.set(nd.wNext[0].idx, [...(feeders.get(nd.wNext[0].idx) ?? []), nd]);
    if (nd.lNext) feeders.set(nd.lNext[0].idx, [...(feeders.get(nd.lNext[0].idx) ?? []), nd]);
  }
  const col = new Map<number, number>();
  const colOf = (nd: Node): number => {
    if (col.has(nd.idx)) return col.get(nd.idx)!;
    col.set(nd.idx, 1);
    const fs = feeders.get(nd.idx) ?? [];
    col.set(nd.idx, fs.length ? Math.max(...fs.map(colOf)) + 1 : 1);
    return col.get(nd.idx)!;
  };
  for (const nd of nodes) colOf(nd);

  const ordered = [...nodes].sort((a, b) => col.get(a.idx)! - col.get(b.idx)! || a.idx - b.idx);
  const number = new Map(ordered.map((nd, i) => [nd.idx, i + 1]));
  await writeBracketGraph(x, t, ordered.map((nd) => ({
    number: number.get(nd.idx)!, round: col.get(nd.idx)!, players: [nd.p[0], nd.p[1]],
    winnerTo: nd.wNext ? [number.get(nd.wNext[0].idx)!, (nd.wNext[1] + 1) as 1 | 2] : null,
    loserTo: nd.lNext ? [number.get(nd.lNext[0].idx)!, (nd.lNext[1] + 1) as 1 | 2] : null,
    placeLo: pmin.get(nd.idx)!, placeHi: pmax.get(nd.idx)!,
  })));
}

/** Записать сетку-граф ✳ (04.12.2026; вынесено из `generateAllPlacesBracket`, общее с сетками «до двух поражений»):
    прежние матчи турнира — прочь, встречи — строками с номером, кругом, полосой мест (`is_consolation` — не за 1–2)
    и связями «победитель / проигравший идёт в …». Затем круг за кругом: пустое место, которое уже не заполнится,
    — проход; оба на месте — матч начат и получает свободный стол (`autoTables: false` — нет: столы и время
    раскладывает расписание). */
export async function writeBracketGraph(x: Exec, t: Tournament, graph: GraphMatch[], o: { autoTables?: boolean } = {}) {
  const autoTables = o.autoTables ?? true;
  await x.delete(matches).where(eq(matches.tournamentId, t.id));
  // Одним запросом ✳ (30.12.2026): у «Подгрупп» встреч сотни. Номер подгруппы сидит в номере плана (`poolsPlan.ts`).
  const placed = graph.length ? await x.insert(matches).values(graph.map((g) => blankMatch({
    tournamentId: t.id, roundNumber: g.round, matchNumber: sheetNumber(g.number), pool: poolOf(g.number), isConsolation: g.placeLo > 2,
    placeLo: g.placeLo, placeHi: g.placeHi, player1Id: g.players[0], player2Id: g.players[1],
  }))).returning() : [];
  const byNumber = new Map(placed.map((m) => [planNumber(m), m]));
  for (const g of graph) {
    const m = byNumber.get(g.number)!;
    if (g.winnerTo) { m.winnerNextId = byNumber.get(g.winnerTo[0])!.id; m.winnerNextSlot = g.winnerTo[1]; }
    if (g.loserTo) { m.loserNextId = byNumber.get(g.loserTo[0])!.id; m.loserNextSlot = g.loserTo[1]; }
  }

  const all = [...byNumber.values()];
  const slotFeeder = new Map<string, [MatchRow, 'W' | 'L']>();
  for (const s of all) {
    if (s.winnerNextId) slotFeeder.set(`${s.winnerNextId}:${s.winnerNextSlot}`, [s, 'W']);
    if (s.loserNextId) slotFeeder.set(`${s.loserNextId}:${s.loserNextSlot}`, [s, 'L']);
  }
  const permEmpty = (m: MatchRow, slot: number) => {
    if ((slot === 1 ? m.player1Id : m.player2Id) !== null) return false;
    const fdr = slotFeeder.get(`${m.id}:${slot}`);
    return !fdr || fdr[0].status === FINISHED;
  };
  for (const m of [...all].sort((a, b) => a.roundNumber - b.roundNumber || a.matchNumber - b.matchNumber)) {
    for (const slot of [1, 2]) {
      if ((slot === 1 ? m.player1Id : m.player2Id) !== null) continue;
      const fdr = slotFeeder.get(`${m.id}:${slot}`);
      if (fdr && fdr[1] === 'W' && fdr[0].status === FINISHED && fdr[0].winnerId) {
        if (slot === 1) m.player1Id = fdr[0].winnerId; else m.player2Id = fdr[0].winnerId;
      }
    }
    const [e1, e2] = [m.player1Id === null, m.player2Id === null];
    const [pe1, pe2] = [permEmpty(m, 1), permEmpty(m, 2)];
    if (e1 && e2) m.status = pe1 && pe2 ? FINISHED : PENDING;
    else if ((e1 && !pe1) || (e2 && !pe2)) m.status = PENDING;
    else if (e1) { m.winnerId = m.player2Id; m.status = FINISHED; }
    else if (e2) { m.winnerId = m.player1Id; m.status = FINISHED; }
    else m.status = IN_PROGRESS;
  }
  for (let i = 0; i < all.length; i += 200) {
    const rows = all.slice(i, i + 200).map((m) => sql`(${m.id}::bigint, ${m.winnerNextId}::bigint, ${m.winnerNextSlot}::smallint, ${m.loserNextId}::bigint, ${m.loserNextSlot}::smallint, ${m.player1Id}::uuid, ${m.player2Id}::uuid, ${m.winnerId}::uuid, ${m.status}::varchar)`);
    await x.execute(sql`update tournaments_match m set winner_next_id = v.wn, winner_next_slot = v.ws, loser_next_id = v.ln, loser_next_slot = v.ls, player1_id = v.p1, player2_id = v.p2, winner_id = v.w, status = v.st
      from (values ${sql.join(rows, sql`, `)}) as v(id, wn, ws, ln, ls, p1, p2, w, st) where m.id = v.id`);
  }
  if (autoTables) for (const m of all.sort((a, b) => a.roundNumber - b.roundNumber || a.matchNumber - b.matchNumber)) if (m.status === IN_PROGRESS) await autoAssignTable(x, m);
}

// ── Группы ───────────────────────────────────────────────────────────

/** Участники по рейтингу (у кого карточки нет — в конце), при равенстве — по времени записи. */
export async function byRating(x: Exec, tournamentId: string, only?: (typeof participants.$inferSelect)[]) {
  const rows = await x.select({ p: participants, value: profiles.value }).from(participants)
    .leftJoin(profiles, eq(profiles.userId, participants.userId))
    .where(eq(participants.tournamentId, tournamentId))
    .orderBy(sql`${profiles.value} DESC NULLS LAST`, asc(participants.joinedAt), asc(participants.id));
  const allow = only ? new Set(only.map((p) => p.id)) : null;
  // Пары и команды ✳ (30.12.2026) — по рейтингу стороны (`sideRating`), а не первого игрока.
  const inSides = await x.select({ side: sideMembers.participantId, value: profiles.value }).from(sideMembers).leftJoin(profiles, eq(profiles.userId, sideMembers.userId))
    .where(eq(sideMembers.tournamentId, tournamentId));
  if (inSides.length) {
    const value = (p: (typeof rows)[number]['p']) =>
      sideRating(inSides.filter((m) => m.side === p.id).map((m) => (m.value === null ? null : Number(m.value))), p.title ? 'team' : 'doubles') ?? -Infinity;
    const of = new Map(rows.map((r) => [r.p.id, value(r.p)]));
    rows.sort((a, b) => (of.get(a.p.id) === of.get(b.p.id) ? 0 : of.get(b.p.id)! - of.get(a.p.id)!) || a.p.joinedAt.localeCompare(b.p.joinedAt) || a.p.id - b.p.id);
  }
  return rows.filter((r) => !allow || allow.has(r.p.id)).map((r) => r.p);
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Имя группы по порядку: A … Z, дальше AA, AB, … — у большого турнира групп больше 26, а имя в турнире одно. */
export const groupName = (i: number): string => (i < LETTERS.length ? '' : groupName(Math.floor(i / LETTERS.length) - 1)) + LETTERS[i % LETTERS.length];

export async function insertGroupMatch(x: Exec, fields: Partial<typeof groupMatches.$inferInsert> & Pick<typeof groupMatches.$inferInsert, 'groupId' | 'matchNumber' | 'player1Id' | 'player2Id'>) {
  await x.insert(groupMatches).values({
    score1: null, score2: null, status: PENDING, winnerId: null, tableNumber: null, isWalkover: false, proposedAt: null, proposedById: null,
    proposedScore1: null, proposedScore2: null, proposedWinnerId: null, refereeId: null, roundNumber: null, scheduledAt: null, games: [],
    resultAt: null, resultById: null, ...fields,
  });
}

/** Группы змейкой по рейтингу, внутри — каждый с каждым; отмеченные неявкой — сразу неявкой; турнир идёт. */
export async function generateGroupBracket(x: Exec, t: Tournament) {
  await x.delete(groups).where(eq(groups.tournamentId, t.id));
  const parts = await byRating(x, t.id);
  const n = parts.length;
  if (n < 2) throw new Error('Нужно минимум 2 участника для начала турнира.');
  const size = Math.max(2, t.groupSize);
  const count = Math.floor((n + size - 1) / size);
  const split: (typeof parts)[] = Array.from({ length: count }, () => []);
  parts.forEach((p, seed) => {
    const row = Math.floor(seed / count);
    const pos = seed % count;
    split[row % 2 === 0 ? pos : count - 1 - pos].push(p);
  });
  for (let idx = 0; idx < split.length; idx++) {
    const [g] = await x.insert(groups).values({ tournamentId: t.id, name: groupName(idx), order: idx }).returning();
    const members = split[idx];
    if (members.length) await x.insert(groupParts).values(members.map((p, seed) => ({ groupId: g.id, userId: p.userId, seed, points: 0, wins: 0, losses: 0, diff: 0 })));
    let number = 1;
    if (t.format === 'groups') {
      // «Группы» ✳ (07.12.2026): туры в порядке протокола федерации «Ш4» / «Ш6».
      const { groupSheetRounds } = await import('./groupSheet');
      for (const [r, pairs] of groupSheetRounds(members.map((p) => p.userId), t.groupSize).entries()) {
        for (const [a, b] of pairs) {
          await insertGroupMatch(x, { groupId: g.id, matchNumber: number, roundNumber: r + 1, player1Id: a, player2Id: b });
          number += 1;
        }
      }
    } else {
      for (let i = 0; i < members.length; i++) {
        for (let j = i + 1; j < members.length; j++) {
          await insertGroupMatch(x, { groupId: g.id, matchNumber: number, player1Id: members[i].userId, player2Id: members[j].userId });
          number += 1;
        }
      }
    }
  }
  const { applyAbsence } = await import('./standings');
  const absent = await x.select({ u: participants.userId }).from(participants).where(and(eq(participants.tournamentId, t.id), eq(participants.isAbsent, true)));
  for (const { u } of absent) await applyAbsence(x, t, u, true);
  await x.update(tournaments).set({ status: 'in_progress' }).where(eq(tournaments.id, t.id));
}

/** Плей-офф из групп: все игроки по местам, группы «снаружи внутрь» (A, D, B, C), сетка «за все места». */
export async function generatePlayoffFromGroups(x: Exec, t: Tournament, advanceCount?: number) {
  const gs = await x.select().from(groups).where(eq(groups.tournamentId, t.id)).orderBy(asc(groups.order), asc(groups.id));
  if (!gs.length) throw new Error('Нет групп для генерации плей-офф.');
  const membersOf = async (gid: number) =>
    x.select().from(groupParts).where(eq(groupParts.groupId, gid)).orderBy(desc(groupParts.points), desc(groupParts.wins), desc(groupParts.diff), asc(groupParts.id));
  const tables = await Promise.all(gs.map((g) => membersOf(g.id)));
  const advance = advanceCount ?? Math.max(...tables.map((m) => m.length));
  const order: number[] = [];
  let lo = 0, hi = gs.length - 1;
  while (lo <= hi) { order.push(lo); if (lo !== hi) order.push(hi); lo += 1; hi -= 1; }
  const pool: string[] = [];
  for (let pos = 0; pos < advance; pos++) for (const gi of order) if (tables[gi].length > pos) pool.push(tables[gi][pos].userId);
  if (pool.length < 2) throw new Error('Недостаточно игроков для плей-офф.');
  await generateAllPlacesBracket(x, t, pool);
}

// ── Продвижение и отмена ─────────────────────────────────────────────

/** Результаты одного турнира пишутся по очереди ✳ (30.12.2026): строка турнира держится до конца транзакции. Своего матча
 *  мало — результат меняет и соседей: два судьи подтвердили матчи одной пары разом, и второй затирал победителя первого;
 *  так же два последних матча групп не видели друг друга, и плей-офф не заводился. Читать матч — только после этого
 *  вызова. `no key update`: строки, что ссылаются на турнир (журнал счёта), очереди не ждут. */
export async function lockTournament(x: Exec, id: string): Promise<Tournament | null> {
  const [t] = await x.select().from(tournaments).where(eq(tournaments.id, id)).for('no key update');
  return t ?? null;
}

async function slotFeederLive(x: Exec, match: MatchRow, slot: number) {
  const [f] = await x.select().from(matches).where(and(
    or(and(eq(matches.winnerNextId, match.id), eq(matches.winnerNextSlot, slot)), and(eq(matches.loserNextId, match.id), eq(matches.loserNextSlot, slot))),
    ne(matches.id, match.id),
  )).orderBy(asc(matches.id)).limit(1);
  return f ?? null;
}

async function permEmptyLive(x: Exec, nxt: MatchRow, slot: number) {
  if ((slot === 1 ? nxt.player1Id : nxt.player2Id) !== null) return false;
  const feeder = await slotFeederLive(x, nxt, slot);
  return feeder === null || feeder.status === FINISHED;
}

/** Пересмотреть матч после того, как закончился один из питающих: начат, проход (bye), пустой или ждёт. */
export async function resolveAfterFill(x: Exec, nxt: MatchRow): Promise<void> {
  if (nxt.status === FINISHED) return;
  const [p1, p2] = [nxt.player1Id, nxt.player2Id];
  if (p1 !== null && p2 !== null) {
    if (nxt.status !== IN_PROGRESS) {
      nxt.status = IN_PROGRESS;
      await autoAssignTable(x, await saveMatch(x, nxt));
    } else await saveMatch(x, nxt);
    return;
  }
  const [pe1, pe2] = [await permEmptyLive(x, nxt, 1), await permEmptyLive(x, nxt, 2)];
  const [e1, e2] = [p1 === null, p2 === null];
  if (e1 && e2) {
    if (pe1 && pe2) {
      nxt.status = FINISHED;
      await advanceWinnerAndLoser(x, await saveMatch(x, nxt), null, null);
    } else await saveMatch(x, nxt);
    return;
  }
  if ((e1 && !pe1) || (e2 && !pe2)) { await saveMatch(x, nxt); return; }
  const bye = e1 ? p2 : p1;
  nxt.winnerId = bye;
  nxt.status = FINISHED;
  await advanceWinnerAndLoser(x, await saveMatch(x, nxt), bye, null);
}

/** Вышедший из подгруппы ждёт жеребьёвки финала ✳ (30.12.2026): в сетку его поставит она (`draw.ts`), а не этот результат. */
export async function heldForDraw(x: Exec, from: MatchRow, to: MatchRow): Promise<boolean> {
  if (from.pool === null || to.pool !== null || to.placeLo !== 1) return false;
  const [t] = await x.select().from(tournaments).where(eq(tournaments.id, from.tournamentId));
  return holdsFinal(t);
}

/** Сыгран матч: победитель — в `winner_next`, проигравший — в `loser_next`; цели пересматриваются всегда. */
export async function advanceWinnerAndLoser(x: Exec, match: MatchRow, winner: string | null, loser: string | null): Promise<void> {
  let nxt: MatchRow | null = null;
  let slot = 1;
  if (match.winnerNextId) {
    nxt = await fetchMatch(x, match.winnerNextId);
    slot = match.winnerNextSlot ?? 1;
  } else if (match.placeLo === null) {
    slot = match.matchNumber % 2 === 1 ? 1 : 2;
    [nxt] = await x.select().from(matches).where(and(
      eq(matches.tournamentId, match.tournamentId), eq(matches.roundNumber, match.roundNumber + 1), eq(matches.matchNumber, Math.ceil(match.matchNumber / 2)),
    )).limit(1);
    nxt = nxt ?? null;
  }
  if (nxt && !(await heldForDraw(x, match, nxt))) {
    if (winner) { if (slot === 1) nxt.player1Id = winner; else nxt.player2Id = winner; }
    await resolveAfterFill(x, nxt);
  }
  if (match.loserNextId) {
    const lm = await fetchMatch(x, match.loserNextId);
    if (lm && !(await heldForDraw(x, match, lm))) {
      if (loser) { if (match.loserNextSlot === 1) lm.player1Id = loser; else lm.player2Id = loser; }
      await resolveAfterFill(x, lm);
    }
  }
}

/** Отменить сыгранный матч: счёт и победитель прочь, продвинутые игроки — назад; неявки ниже — каскадом. */
export async function resetMatch(x: Exec, matchIn: MatchRow, cascade = false): Promise<void> {
  const match = (await fetchMatch(x, matchIn.id))!;
  if (match.status !== FINISHED || match.score1 === null || match.score2 === null) throw new Error('Этот матч не сыгран — отменять нечего.');
  const winner = match.winnerId;
  const loser = match.winnerId === match.player2Id ? match.player1Id : match.player2Id;
  const routes: [number | null, number | null, string | null][] = [[match.winnerNextId, match.winnerNextSlot, winner], [match.loserNextId, match.loserNextSlot, loser]];
  for (const [nid] of routes) {
    if (!nid) continue;
    const nxt = await fetchMatch(x, nid);
    if (nxt && nxt.status === FINISHED && nxt.score1 !== null) {
      if (nxt.isWalkover) await resetMatch(x, nxt, true);
      else throw new Error('Сначала отмените результат следующего матча.');
    }
  }
  for (const [nid, slot, who] of routes) {
    if (!nid || who === null) continue;
    const nxt = await fetchMatch(x, nid);
    if (!nxt) continue;
    if (slot === 1 && nxt.player1Id === who) nxt.player1Id = null;
    else if (slot === 2 && nxt.player2Id === who) nxt.player2Id = null;
    if (nxt.status !== PENDING) { nxt.status = PENDING; if (nxt.scheduledAt === null) nxt.tableNumber = null; }
    await saveMatch(x, nxt);
  }
  Object.assign(match, {
    winnerId: null, score1: null, score2: null, status: IN_PROGRESS, isWalkover: false, proposedScore1: null, proposedScore2: null,
    proposedWinnerId: null, proposedById: null, proposedAt: null,
  });
  const saved = await saveMatch(x, match);
  if (!cascade) await autoAssignTable(x, saved);
}
