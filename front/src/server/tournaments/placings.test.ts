import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { withTestDatabase } from '../testing/db';
import { PLAYOFF_TABLES, playoffMatchesOf, playPlayoff, scheduledWorld } from '../testing/playoff';
import { tournamentsMatch } from '../db/schema';
import { player, reload, tournament } from '../testing/rating';
import { blankMatch } from './bracket';
import { finalPlaces } from './bracketGraph';
import { placings } from './placings';
import { view } from './protocol';

/* Итоговые места сетки «до двух поражений» ✳ (04.12.2026, ENGINE.md «Двойное выбывание»; по TDD). Места по
   кругу вылета (2^k + 1) для этой сетки неверны: у неё каждое место разыгрывается, и место даёт последняя встреча
   игрока — победитель встречи без продолжения получает `place_lo`, проигравший — `place_hi` (`finalPlaces`).
   Итоговый протокол показывает эти места, как только турнир сыгран. */

withTestDatabase([...PLAYOFF_TABLES, 'tournaments_tournamenttable']);

describe('placings of a double elimination net', () => {
  it('every player gets the place of his last match — 1…8, as the sheet gives them', async () => {
    const w = await scheduledWorld({ format: 'double_elimination' });
    await playPlayoff(w);
    const rows = await placings(db(), (await reload(w.t.id))!);
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const expected = finalPlaces(await playoffMatchesOf(w.t.id));
    expect(rows.map((r) => [r.player.id, r.place])).toEqual([...expected].sort((a, b) => a[1] - b[1]));
    // Чемпион без поражений, второй — с одним (финал верхней), четвёртый — с двумя.
    expect([rows[0].losses, rows[1].losses, rows[3].losses]).toEqual([0, 1, 2]);
  }, 60_000);

  it('the 16 net gives two third places and no fourth, like the sheet', async () => {
    const w = await scheduledWorld({ format: 'double_elimination', players: 16, tables: 4 });
    await playPlayoff(w);
    const rows = await placings(db(), (await reload(w.t.id))!);
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  }, 120_000);

  it('the final protocol shows these places once the tournament is played', async () => {
    const w = await scheduledWorld({ format: 'double_elimination' });
    expect((await view(db(), (await reload(w.t.id))!, w.chief)).placings).toEqual([]);
    await playPlayoff(w);
    const p = await view(db(), (await reload(w.t.id))!, w.chief);
    expect(p.state).toBe('played');
    expect(p.placings.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  }, 60_000);
});

describe('placings of matches entered as a list', () => {
  it('a list is not a final: no places, only wins and losses, best first', async () => {
    const [a, b, c] = await Promise.all(['А', 'Б', 'В'].map((n) => player(n)));
    const t = await tournament(a.id, { name: 'ЕЛНТ', status: 'finished', format: 'group_playoff' });
    const played = (n: number, won: string, lost: string) =>
      db().insert(tournamentsMatch).values(blankMatch({ tournamentId: t.id, roundNumber: 1, matchNumber: n, player1Id: won, player2Id: lost, score1: 3, score2: 0, winnerId: won, status: 'finished' }));
    await played(1, c.id, a.id);
    await played(2, c.id, b.id);
    await played(3, a.id, b.id);
    const rows = await placings(db(), (await reload(t.id))!);
    expect(rows.map((r) => [r.player.id, r.place, r.wins, r.losses])).toEqual([[c.id, null, 2, 0], [a.id, null, 1, 1], [b.id, null, 0, 2]]);
  });
});

describe('placings of an older single elimination net', () => {
  it('matches without sheet places: the final decides 1 and 2, semi-final losers share 3', async () => {
    const [a, b, c, d] = await Promise.all(['А', 'Б', 'В', 'Г'].map((n) => player(n)));
    const t = await tournament(a.id, { name: 'Кубок', status: 'finished', format: 'single_elimination' });
    const played = (round: number, n: number, p1: string, p2: string, won: string) =>
      db().insert(tournamentsMatch).values(blankMatch({ tournamentId: t.id, roundNumber: round, matchNumber: n, player1Id: p1, player2Id: p2, score1: won === p1 ? 3 : 1, score2: won === p1 ? 1 : 3, winnerId: won, status: 'finished' }));
    await played(1, 1, a.id, d.id, a.id);
    await played(1, 2, b.id, c.id, c.id);
    await played(2, 1, a.id, c.id, c.id);
    const rows = await placings(db(), (await reload(t.id))!);
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3, 3]);
    expect(rows.slice(0, 2).map((r) => r.player.id)).toEqual([c.id, a.id]);
  });
});
