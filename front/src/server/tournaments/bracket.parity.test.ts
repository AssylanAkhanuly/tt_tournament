import { readFileSync } from 'node:fs';
import path from 'node:path';

import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsMatch as matches, tournamentsTournamentparticipant as participants, tournamentsTournamenttable as tables } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { RATING_TABLES, reload, tournament } from '../testing/rating';
import { freshParticipant } from './model';
import { advanceWinnerAndLoser, FINISHED, generateAllPlacesBracket, generateBracket, IN_PROGRESS, saveMatch } from './bracket';
import { forfeitReadyBracketMatches } from './standings';

/* Сверка движка сеток с Python ✳ (29.11.2026): те же турниры, что записал
   back/tournaments/tools/dump_bracket_parity.py, строятся и доигрываются здесь по тому же правилу, и
   каждая строка каждого матча обязана совпасть — номера, места, игроки, проходы, неявки, столы, переходы.
   ✳ (30.11.2026) Случаи олимпийской системы из сверки убраны: в Python финал закрывался проходом после первого
   полуфинала, ошибку исправили (bracket.single.test.ts), и записанное Python поведение больше не эталон. */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable']);

type Row = (string | number | boolean | null)[];
interface Case { kind: 'all_places' | 'single'; n: number; tables: number; absent: number[]; built: Row[]; played: Row[] }

const cases: Case[] = JSON.parse(readFileSync(path.join(__dirname, 'bracket.parity.json'), 'utf8'));

/** Тот же, что в Python: обычно сильнейший, каждый третий раз — наоборот. */
const winnerIndex = (a: number, b: number, round: number) => ((a + b + round) % 3 === 0 ? Math.max(a, b) : Math.min(a, b));

async function snapshot(tid: string, index: Map<string, number>): Promise<Row[]> {
  const rows = await db().select().from(matches).where(eq(matches.tournamentId, tid)).orderBy(asc(matches.roundNumber), asc(matches.matchNumber));
  const nums = new Map(rows.map((m) => [m.id, m.matchNumber]));
  const ix = (u: string | null) => (u === null ? null : index.get(u)!);
  return rows.map((m) => [
    m.roundNumber, m.matchNumber, m.isConsolation, m.placeLo, m.placeHi, ix(m.player1Id), ix(m.player2Id), ix(m.winnerId), m.score1, m.score2,
    m.status, m.tableNumber, m.isWalkover, m.winnerNextId ? nums.get(m.winnerNextId)! : null, m.winnerNextSlot, m.loserNextId ? nums.get(m.loserNextId)! : null, m.loserNextSlot,
  ]);
}

async function playAll(tid: string, index: Map<string, number>, absent: boolean) {
  const x = db();
  for (;;) {
    const [m] = await x.select().from(matches).where(and(eq(matches.tournamentId, tid), eq(matches.status, IN_PROGRESS), isNotNull(matches.player1Id), isNotNull(matches.player2Id)))
      .orderBy(asc(matches.roundNumber), asc(matches.matchNumber)).limit(1);
    if (!m) return;
    const [a, b] = [index.get(m.player1Id!)!, index.get(m.player2Id!)!];
    const winner = winnerIndex(a, b, m.roundNumber) === a ? m.player1Id! : m.player2Id!;
    const loser = winner === m.player1Id ? m.player2Id! : m.player1Id!;
    Object.assign(m, { score1: winner === m.player1Id ? 3 : 1, score2: winner === m.player1Id ? 1 : 3, winnerId: winner, status: FINISHED, tableNumber: null });
    await advanceWinnerAndLoser(x, await saveMatch(x, m), winner, loser);
    if (absent) await forfeitReadyBracketMatches(x, (await reload(tid))!);
  }
}

describe('bracket engine matches Python', () => {
  it('the fixture covers all-places with byes, tables and walkovers', () => {
    expect(cases.length).toBeGreaterThan(20);
    expect(cases.every((c) => c.kind === 'all_places') && cases.some((c) => c.absent.length) && cases.some((c) => c.tables)).toBe(true);
  });

  it.each(cases.map((c) => [`${c.kind} n=${c.n} tables=${c.tables} absent=[${c.absent}]`, c] as const))('%s', async (_name, c) => {
    const owner = await makeUser({ name: 'Владелец' });
    const t = await tournament(owner.id, { name: 'Сверка', status: 'open', format: 'single_elimination' });
    const players = [];
    for (let i = 0; i < c.n; i++) players.push(await makeUser({ name: `Игрок ${i}` }));
    const index = new Map(players.map((u, i) => [u.id, i]));
    for (const [i, u] of players.entries()) await db().insert(participants).values(freshParticipant({ tournamentId: t.id, userId: u.id, isAbsent: c.absent.includes(i) }));
    for (let k = 0; k < c.tables; k++) await db().insert(tables).values({ tournamentId: t.id, number: k + 1, name: '', isActive: true });
    if (c.kind === 'all_places') await generateAllPlacesBracket(db(), t, players.map((u) => u.id));
    else await generateBracket(db(), t);
    if (c.absent.length) await forfeitReadyBracketMatches(db(), t);
    expect(await snapshot(t.id, index)).toEqual(c.built);
    await playAll(t.id, index, c.absent.length > 0);
    expect(await snapshot(t.id, index)).toEqual(c.played);
  });
});
