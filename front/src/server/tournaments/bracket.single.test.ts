import { and, asc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsMatch as matches, tournamentsTournamentparticipant as participants } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { RATING_TABLES, tournament } from '../testing/rating';
import { advanceWinnerAndLoser, FINISHED, generateBracket, IN_PROGRESS, PENDING, saveMatch } from './bracket';
import { freshParticipant } from './model';
import { forfeitReadyBracketMatches } from './standings';

/* Олимпийская система (`single_elimination`) ✳ (30.11.2026, решение владельца продукта — исправить ошибку,
   перенесённую из Django). Раньше у матчей этой сетки не было связи «победитель идёт в …» (`winner_next`), и
   следующий круг не знал, кто его питает: после первого полуфинала финал закрывался проходом, победитель
   второго полуфинала в него не попадал. ENGINE.md, «Олимпийская система». */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable']);

async function bracketOf(n: number, absent: number[] = []) {
  const owner = await makeUser({ name: 'Организатор' });
  const t = await tournament(owner.id, { name: 'Кубок', status: 'open', format: 'single_elimination' });
  const players = [];
  for (let i = 0; i < n; i++) {
    const u = await makeUser({ name: `Игрок ${i}` });
    await db().insert(participants).values(freshParticipant({ tournamentId: t.id, userId: u.id, isAbsent: absent.includes(i) }));
    players.push(u.id);
  }
  await generateBracket(db(), t);
  return { t, players };
}

const rows = (tid: string) =>
  db().select().from(matches).where(eq(matches.tournamentId, tid)).orderBy(asc(matches.roundNumber), asc(matches.matchNumber));
const at = async (tid: string, round: number, number: number) =>
  (await db().select().from(matches).where(and(eq(matches.tournamentId, tid), eq(matches.roundNumber, round), eq(matches.matchNumber, number))))[0];

/** Сыграть матч: побеждает первый игрок. */
async function win(tid: string, round: number, number: number) {
  const m = await at(tid, round, number);
  expect([m.status, m.player1Id !== null, m.player2Id !== null]).toEqual([IN_PROGRESS, true, true]);
  Object.assign(m, { score1: 3, score2: 1, winnerId: m.player1Id, status: FINISHED, tableNumber: null });
  await advanceWinnerAndLoser(db(), await saveMatch(db(), m), m.player1Id, m.player2Id);
  return m.player1Id!;
}

describe('single elimination', () => {
  it('every match except the final knows where its winner goes', async () => {
    const { t } = await bracketOf(8);
    const all = await rows(t.id);
    const ids = new Map(all.map((m) => [`${m.roundNumber}:${m.matchNumber}`, m.id]));
    for (const m of all) {
      if (m.roundNumber === 3) {
        expect([m.winnerNextId, m.winnerNextSlot]).toEqual([null, null]);
        continue;
      }
      expect([m.winnerNextId, m.winnerNextSlot]).toEqual([ids.get(`${m.roundNumber + 1}:${Math.ceil(m.matchNumber / 2)}`), m.matchNumber % 2 === 1 ? 1 : 2]);
    }
  });

  it('the final waits for the second semifinal instead of closing as a walkover', async () => {
    const { t } = await bracketOf(4);
    const first = await win(t.id, 1, 1);
    const waiting = await at(t.id, 2, 1);
    expect([waiting.status, waiting.player1Id, waiting.player2Id, waiting.winnerId, waiting.isWalkover]).toEqual([PENDING, first, null, null, false]);
    const second = await win(t.id, 1, 2);
    const final = await at(t.id, 2, 1);
    expect([final.status, final.player1Id, final.player2Id, final.winnerId]).toEqual([IN_PROGRESS, first, second, null]);
  });

  it('the semifinals can finish in either order', async () => {
    const { t } = await bracketOf(4);
    const second = await win(t.id, 1, 2);
    expect((await at(t.id, 2, 1)).status).toBe(PENDING);
    const first = await win(t.id, 1, 1);
    const final = await at(t.id, 2, 1);
    expect([final.status, final.player1Id, final.player2Id]).toEqual([IN_PROGRESS, first, second]);
  });

  it('a bye goes through, and its next match still waits for the real semifinal', async () => {
    const { t, players } = await bracketOf(3);
    const bye = await at(t.id, 1, 2);
    expect([bye.status, bye.winnerId, bye.player1Id, bye.player2Id]).toEqual([FINISHED, players[2], players[2], null]);
    expect((await at(t.id, 2, 1)).status).toBe(PENDING);
    const first = await win(t.id, 1, 1);
    const final = await at(t.id, 2, 1);
    expect([final.status, final.player1Id, final.player2Id]).toEqual([IN_PROGRESS, first, players[2]]);
  });

  it('eight players play through to one champion, every match really played', async () => {
    const { t, players } = await bracketOf(8);
    for (let n = 1; n <= 4; n++) await win(t.id, 1, n);
    for (let n = 1; n <= 2; n++) await win(t.id, 2, n);
    const champion = await win(t.id, 3, 1);
    expect(champion).toBe(players[0]);
    const all = await rows(t.id);
    expect(all.every((m) => m.status === FINISHED && !m.isWalkover && m.score1 === 3)).toBe(true);
  });

  it('an absent player forfeits, and the next round still waits for the other semifinal', async () => {
    const { t, players } = await bracketOf(4, [1]);
    await forfeitReadyBracketMatches(db(), t);
    const semi = await at(t.id, 1, 1);
    expect([semi.status, semi.isWalkover, semi.winnerId]).toEqual([FINISHED, true, players[0]]);
    expect((await at(t.id, 2, 1)).status).toBe(PENDING);
    const second = await win(t.id, 1, 2);
    const final = await at(t.id, 2, 1);
    expect([final.status, final.player1Id, final.player2Id]).toEqual([IN_PROGRESS, players[0], second]);
  });
});
