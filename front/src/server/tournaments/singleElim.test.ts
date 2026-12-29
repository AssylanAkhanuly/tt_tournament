import { readFileSync } from 'node:fs';
import path from 'node:path';

import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsMatch as matches, tournamentsTournamentparticipant as participants } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { RATING_TABLES, reload, tournament } from '../testing/rating';
import { advanceWinnerAndLoser, FINISHED, IN_PROGRESS, type MatchRow, saveMatch, standardSeedOrder } from './bracket';
import { generateSheetBracket } from './doubleElim';
import { freshParticipant } from './model';
import { placings } from './placings';

/* Сетка «до одного поражения с розыгрышем мест» в базе ✳ (07.12.2026; по TDD). Лист «32-1» книги федерации
   (fixtures/net-32-1.json): 1) записанная сетка равна листу встреча за встречей; 2) доигрывается общим
   продвижением, у каждого — одно поражение в основной сетке и ровно одно место из 1…32; 3) неполная сетка —
   участники по стандартному посеву, места подряд 1…n (правила **наши**, в книге их нет). */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable']);

type Source = { seed: number } | { winner: number } | { loser: number };
type DocMatch = { n: number; a: Source; b: Source; winnerPlace: number | null; loserPlace: number | null; branch: string };
const sheet: DocMatch[] = JSON.parse(readFileSync(path.join(__dirname, 'fixtures', 'net-32-1.json'), 'utf8')).matches;
const text = (s: Source) => ('seed' in s ? `поз.${s.seed}` : 'winner' in s ? `W${s.winner}` : `L${s.loser}`);
const docRow = (m: DocMatch) => `${m.n}: ${text(m.a)} — ${text(m.b)} | ${m.winnerPlace ?? '·'}/${m.loserPlace ?? '·'} | ${m.branch}`;

async function netOf(n: number) {
  const owner = await makeUser({ name: 'Главный судья' });
  const t = await tournament(owner.id, { name: 'Первенство', status: 'open', format: 'single_elimination' });
  const players: string[] = [];
  for (let i = 0; i < n; i++) {
    const u = await makeUser({ name: `Посев ${i + 1}` });
    await db().insert(participants).values(freshParticipant({ tournamentId: t.id, userId: u.id }));
    players.push(u.id);
  }
  await generateSheetBracket(db(), t, players);
  return { t, players };
}
const rows = (tid: string) => db().select().from(matches).where(eq(matches.tournamentId, tid)).orderBy(asc(matches.matchNumber));

/** Сыграть всё, что готово: побеждает игрок с меньшим посевом (повторяемо). */
async function playAll(tid: string, seedOf: Map<string, number>) {
  const losses = new Map<string, number>();
  for (;;) {
    const [m] = await db().select().from(matches)
      .where(and(eq(matches.tournamentId, tid), eq(matches.status, IN_PROGRESS), isNotNull(matches.player1Id), isNotNull(matches.player2Id)))
      .orderBy(asc(matches.roundNumber), asc(matches.matchNumber)).limit(1);
    if (!m) return losses;
    const first = seedOf.get(m.player1Id!)! < seedOf.get(m.player2Id!)!;
    const [winner, loser] = first ? [m.player1Id!, m.player2Id!] : [m.player2Id!, m.player1Id!];
    if (m.placeLo === 1) losses.set(loser, (losses.get(loser) ?? 0) + 1);
    Object.assign(m, { score1: first ? 3 : 1, score2: first ? 1 : 3, winnerId: winner, status: FINISHED, tableNumber: null });
    await advanceWinnerAndLoser(db(), await saveMatch(db(), m), winner, loser);
  }
}

describe('single elimination with all places (sheet 32-1) in the database', () => {
  it('32 players: the written net equals the sheet, positions by the standard seeding', async () => {
    const { t, players } = await netOf(32);
    const order = standardSeedOrder(32);
    const position = new Map(order.map((seed, k) => [players[seed - 1], k + 1]));
    const all = await rows(t.id);
    const source = (m: MatchRow, slot: 1 | 2): Source => {
      const w = all.find((f) => f.winnerNextId === m.id && f.winnerNextSlot === slot);
      if (w) return { winner: w.matchNumber };
      const l = all.find((f) => f.loserNextId === m.id && f.loserNextSlot === slot);
      if (l) return { loser: l.matchNumber };
      return { seed: position.get((slot === 1 ? m.player1Id : m.player2Id)!)! };
    };
    const written = all.map((m) => docRow({
      n: m.matchNumber, a: source(m, 1), b: source(m, 2),
      winnerPlace: m.winnerNextId === null ? m.placeLo : null, loserPlace: m.loserNextId === null ? m.placeHi : null,
      branch: m.placeLo === 1 ? 'upper' : 'places',
    }));
    expect(written).toEqual(sheet.map(docRow));
  });

  it('32 players play through: one loss in the main net each, every place 1…32 once, seeds finish in order', async () => {
    const { t, players } = await netOf(32);
    const seedOf = new Map(players.map((p, i) => [p, i + 1]));
    const losses = await playAll(t.id, seedOf);
    expect((await rows(t.id)).every((m) => m.status === FINISHED && m.player1Id && m.player2Id)).toBe(true);
    expect([...losses.values()].every((n) => n === 1)).toBe(true);
    expect(losses.has(players[0])).toBe(false);
    const got = await placings(db(), (await reload(t.id))!);
    expect(got.map((p) => p.place).sort((a, b) => a! - b!)).toEqual(Array.from({ length: 32 }, (_, i) => i + 1));
    // Сильнейший всегда выигрывает: по посеву полуфиналы 1 — 4 и 2 — 3, медали — посевы 1…4 по порядку. Ниже места
    // зависят от того, кто с кем сошёлся в полосе, — с посевом не совпадают и не обязаны.
    const top = got.filter((p) => p.place! <= 4).sort((a, b) => a.place! - b.place!).map((p) => seedOf.get(p.player.id));
    expect(top).toEqual([1, 2, 3, 4]);
  }, 180_000);

  it('4 players: the strongest go through to the semifinals, places are 1–4', async () => {
    const { t, players } = await netOf(4);
    expect((await rows(t.id)).filter((m) => m.status === IN_PROGRESS && m.player1Id && m.player2Id).map((m) => m.matchNumber)).toEqual([29, 30]);
    await playAll(t.id, new Map(players.map((p, i) => [p, i + 1])));
    const got = await placings(db(), (await reload(t.id))!);
    expect(got.map((p) => p.place).sort((a, b) => a! - b!)).toEqual([1, 2, 3, 4]);
  }, 120_000);

  it('20 players: places go 1…20 without gaps', async () => {
    const { t, players } = await netOf(20);
    await playAll(t.id, new Map(players.map((p, i) => [p, i + 1])));
    const got = await placings(db(), (await reload(t.id))!);
    expect(got.map((p) => p.place).sort((a, b) => a! - b!)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  }, 180_000);
});
