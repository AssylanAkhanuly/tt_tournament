import { readFileSync } from 'node:fs';
import path from 'node:path';

import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsMatch as matches, tournamentsTournamentparticipant as participants } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { RATING_TABLES, reload, tournament } from '../testing/rating';
import { advanceWinnerAndLoser, FINISHED, IN_PROGRESS, type MatchRow, saveMatch } from './bracket';
import { finalPlaces } from './bracketGraph';
import { generateSheetBracket } from './doubleElim';
import { DOUBLE_ELIMINATION_SIZES } from './doubleElimPlan';
import { freshParticipant } from './model';
import { forfeitReadyBracketMatches } from './standings';

/* Сетки «до двух поражений» в базе ✳ (04.12.2026, ENGINE.md «Двойное выбывание»; по TDD). Две проверки на каждую
   сетку книги федерации (docs/refs/setki-minus2-8-48-2026-12-04.xlsx → fixtures/net-*.json):
   1) записанная сетка равна листу встреча за встречей — кто на какой позиции, куда уходят победитель и
      проигравший (связи `winner_next` / `loser_next` с местом 1|2), какие места дают последние встречи;
   2) сетка доигрывается общим продвижением (`advanceWinnerAndLoser`) со случайными, но повторяемыми исходами,
      и держит правила системы: встреча начинается, как только известны оба игрока; за медали после второго
      поражения не играют; с одним поражением заканчивают только 2-е и 3-и места; чемпион без поражений;
      места получают все и ровно те, что пишет лист. */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable']);

type Source = { seed: number } | { winner: number } | { loser: number };
type DocMatch = { n: number; a: Source; b: Source; winnerPlace: number | null; loserPlace: number | null; branch: string };
const fixture = (net: string): { size: number; matches: DocMatch[] } =>
  JSON.parse(readFileSync(path.join(__dirname, 'fixtures', `net-${net}.json`), 'utf8'));

const text = (s: Source) => ('seed' in s ? `поз.${s.seed}` : 'winner' in s ? `W${s.winner}` : `L${s.loser}`);
const docRow = (m: DocMatch) => `${m.n}: ${text(m.a)} — ${text(m.b)} | ${m.winnerPlace ?? '·'}/${m.loserPlace ?? '·'} | ${m.branch}`;

/** Повторяемый случай (mulberry32). */
function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function netOf(n: number, absent: number[] = []) {
  const owner = await makeUser({ name: 'Главный судья' });
  const t = await tournament(owner.id, { name: 'Первенство', status: 'open', format: 'double_elimination' });
  const players: string[] = [];
  for (let i = 0; i < n; i++) {
    const u = await makeUser({ name: `Позиция ${i + 1}` });
    await db().insert(participants).values(freshParticipant({ tournamentId: t.id, userId: u.id, isAbsent: absent.includes(i) }));
    players.push(u.id);
  }
  await generateSheetBracket(db(), t, players);
  return { t, players };
}

const rows = (tid: string) =>
  db().select().from(matches).where(eq(matches.tournamentId, tid)).orderBy(asc(matches.roundNumber), asc(matches.matchNumber));

const branchOf = (m: MatchRow) => (m.placeLo === 1 ? 'upper' : m.placeLo === 3 ? 'lower' : 'places');

/** Записанная сетка — в тех же строках, что лист: входы встречи из связей и позиций, места последних встреч. */
function asDoc(all: MatchRow[], players: string[]) {
  const label = new Map(players.map((p, i) => [p, i + 1]));
  const source = (m: MatchRow, slot: 1 | 2): Source => {
    const w = all.find((f) => f.winnerNextId === m.id && f.winnerNextSlot === slot);
    if (w) return { winner: w.matchNumber };
    const l = all.find((f) => f.loserNextId === m.id && f.loserNextSlot === slot);
    if (l) return { loser: l.matchNumber };
    return { seed: label.get((slot === 1 ? m.player1Id : m.player2Id)!)! };
  };
  return [...all].sort((p, q) => p.matchNumber - q.matchNumber).map((m) => docRow({
    n: m.matchNumber, a: source(m, 1), b: source(m, 2),
    winnerPlace: m.winnerNextId === null ? m.placeLo : null,
    loserPlace: m.loserNextId === null ? m.placeHi : null,
    branch: branchOf(m),
  }));
}

/** Доиграть сетку: готовый матч (оба на месте, начат) за готовым, исход — по случаю. Возвращает поражения в борьбе
    за медали (верхняя и нижняя ветви, `place_lo` ≤ 3) и встречи за медали, где играл уже дважды проигравший. */
async function playAll(tid: string, rnd: () => number, absent = false) {
  const medalLosses = new Map<string, number>();
  const outAfterTwo: number[] = [];
  for (;;) {
    const [m] = await db().select().from(matches)
      .where(and(eq(matches.tournamentId, tid), eq(matches.status, IN_PROGRESS), isNotNull(matches.player1Id), isNotNull(matches.player2Id)))
      .orderBy(asc(matches.roundNumber), asc(matches.matchNumber)).limit(1);
    if (!m) return { medalLosses, outAfterTwo };
    const medal = m.placeLo! <= 3;
    if (medal && Math.max(medalLosses.get(m.player1Id!) ?? 0, medalLosses.get(m.player2Id!) ?? 0) >= 2) outAfterTwo.push(m.matchNumber);
    const first = rnd() < 0.5;
    const winner = first ? m.player1Id! : m.player2Id!;
    const loser = first ? m.player2Id! : m.player1Id!;
    if (medal) medalLosses.set(loser, (medalLosses.get(loser) ?? 0) + 1);
    Object.assign(m, { score1: first ? 3 : 1, score2: first ? 1 : 3, winnerId: winner, status: FINISHED, tableNumber: null });
    await advanceWinnerAndLoser(db(), await saveMatch(db(), m), winner, loser);
    if (absent) await forfeitReadyBracketMatches(db(), (await reload(tid))!);
  }
}

/** Правила системы по итогу: места у всех, ровно из листа; чемпион без поражений; с одним поражением в борьбе за
    медали — только 2-е и 3-и места, остальные ушли на втором. */
function expectSystem(all: MatchRow[], players: string[], doc: { matches: DocMatch[] }, medalLosses: Map<string, number>) {
  const places = finalPlaces(all);
  expect([...places.keys()].sort()).toEqual([...players].sort());
  const docPlaces = doc.matches.flatMap((m) => [m.winnerPlace, m.loserPlace]).filter((p): p is number => p !== null);
  const left = [...docPlaces];
  for (const p of places.values()) {
    const i = left.indexOf(p);
    expect([p, i >= 0]).toEqual([p, true]);
    left.splice(i, 1);
  }
  const losses = new Map<string, number>();
  for (const m of all) {
    if (!m.winnerId || !m.player1Id || !m.player2Id) continue;
    const l = m.winnerId === m.player1Id ? m.player2Id : m.player1Id;
    losses.set(l, (losses.get(l) ?? 0) + 1);
  }
  const wrong = [...places].filter(([p, place]) => (place === 1 ? (losses.get(p) ?? 0) !== 0 : (medalLosses.get(p) ?? 0) !== (place <= 3 ? 1 : 2)));
  expect(wrong.map(([p, place]) => `место ${place}: поражений за медали ${medalLosses.get(p) ?? 0}`)).toEqual([]);
  return places;
}

describe('double elimination in the database', () => {
  it.each(DOUBLE_ELIMINATION_SIZES.map((n) => [n]))('net %i-2 is written exactly as the sheet', async (size) => {
    const { t, players } = await netOf(size);
    const doc = fixture(`${size}-2`);
    expect(asDoc(await rows(t.id), players)).toEqual(doc.matches.map(docRow));
  }, 120_000);

  it.each(DOUBLE_ELIMINATION_SIZES.map((n) => [n]))('net %i-2 plays through by the rules of the system', async (size) => {
    const { t, players } = await netOf(size);
    const doc = fixture(`${size}-2`);
    const { medalLosses, outAfterTwo } = await playAll(t.id, random(size));
    expect(outAfterTwo).toEqual([]);
    const all = await rows(t.id);
    // Каждая встреча сыграна по-настоящему: оба игрока пришли, прохода не было.
    expect(all.filter((m) => m.status !== FINISHED || !m.player1Id || !m.player2Id || m.isWalkover || m.score1 === null).map((m) => m.matchNumber)).toEqual([]);
    expect(all.length).toBe(doc.matches.length);
    const places = expectSystem(all, players, doc, medalLosses);
    expect(places.size).toBe(size); // лист раздаёт все места — каждому своё (у 16 два третьих)
  }, 180_000);

  it('the draw positions land where the sheet puts them (16: 1 on top, 2 at the bottom)', async () => {
    const { t, players } = await netOf(16);
    const all = await rows(t.id);
    const at = (n: number) => all.find((m) => m.matchNumber === n)!;
    expect([at(1).player1Id, at(1).player2Id]).toEqual([players[0], players[15]]);
    expect([at(8).player1Id, at(8).player2Id]).toEqual([players[14], players[1]]);
    expect(all.filter((m) => m.status === IN_PROGRESS).map((m) => m.matchNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('a lower match waits for both inputs: 10 (L6 — W8) does not start after 8 alone', async () => {
    const { t } = await netOf(8);
    const rnd = random(1);
    // Сыграть первый круг верхней и встречу 8 нижней.
    for (const n of [1, 2, 3, 4, 8]) {
      const m = (await rows(t.id)).find((r) => r.matchNumber === n)!;
      expect([n, m.status]).toEqual([n, IN_PROGRESS]);
      const first = rnd() < 0.5;
      Object.assign(m, { score1: 3, score2: 1, winnerId: first ? m.player1Id : m.player2Id, status: FINISHED, tableNumber: null });
      await advanceWinnerAndLoser(db(), await saveMatch(db(), m), m.winnerId, first ? m.player2Id : m.player1Id);
    }
    const ten = (await rows(t.id)).find((r) => r.matchNumber === 10)!;
    const eight = (await rows(t.id)).find((r) => r.matchNumber === 8)!;
    expect([ten.status, ten.player1Id, ten.player2Id]).toEqual(['pending', null, eight.winnerId]);
  });

  it.each([[6, 8], [10, 12], [13, 16], [20, 24], [27, 32], [40, 48]])(
    '%i entries on the %i sheet: empty positions are byes, everyone gets a place', async (n, size) => {
      const { t, players } = await netOf(n);
      const { medalLosses, outAfterTwo } = await playAll(t.id, random(n));
      expect(outAfterTwo).toEqual([]);
      const all = await rows(t.id);
      expect(all.filter((m) => m.status !== FINISHED).map((m) => m.matchNumber)).toEqual([]);
      // Пустая позиция никого не задерживает: встреча с одним игроком закрыта проходом, а не висит.
      expect(all.filter((m) => (m.player1Id === null) !== (m.player2Id === null) && m.winnerId === null).map((m) => m.matchNumber)).toEqual([]);
      expectSystem(all, players, fixture(`${size}-2`), medalLosses);
    }, 180_000);

  it('an absent player forfeits in the upper bracket and again in the lower one', async () => {
    const { t, players } = await netOf(8, [7]);
    await forfeitReadyBracketMatches(db(), t);
    const one = (await rows(t.id)).find((m) => m.matchNumber === 1)!;
    expect([one.status, one.isWalkover, one.winnerId]).toEqual([FINISHED, true, players[0]]);
    await playAll(t.id, random(7), true);
    const all = await rows(t.id);
    const eight = all.find((m) => m.matchNumber === 8)!; // L1 — L2
    expect([eight.player1Id, eight.isWalkover]).toEqual([players[7], true]);
    expect(finalPlaces(all).get(players[7])).toBe(8);
  }, 60_000);

  it('refuses more entries than the largest federation sheet', async () => {
    const owner = await makeUser({ name: 'Главный судья' });
    const t = await tournament(owner.id, { name: 'Первенство', status: 'open', format: 'double_elimination' });
    await expect(generateSheetBracket(db(), t, Array.from({ length: 49 }, (_, i) => `p${i}`))).rejects.toThrow(/48/);
  });
});
