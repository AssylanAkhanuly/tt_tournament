import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { withTestDatabase } from '../testing/db';
import { PLAYOFF_TABLES, playoffMatchesOf, playPlayoff, scheduledWorld } from '../testing/playoff';
import { reload } from '../testing/rating';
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
