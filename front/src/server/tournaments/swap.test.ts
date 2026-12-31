import { describe, expect, it } from 'vitest';

import { withTestDatabase } from '../testing/db';
import { callJson } from '../testing/http';
import { groupMatchesOf, playGroups, PLAYOFF_TABLES, scheduledWorld } from '../testing/playoff';
import * as R from './scheduleRoutes';

/* Замена участника ✳ (31.12.2026, просьба федерации: «группы объявлены, а кто-то не приехал»). */

withTestDatabase(PLAYOFF_TABLES);

describe('замена участника', () => {
  it('меняет двоих местами и после объявления; сыгравших не трогает; чужому нельзя', async () => {
    const w = await scheduledWorld({ players: 8, groupSize: 4, refs: 2, tables: 2 });
    const pk = { pk: w.t.id };
    const groups = async () => (await callJson(R.scheduleRoute, { user: w.chief.id, params: pk })).data.groups as { players: { id: string }[] }[];
    const swap = (user: string, a: string, b: string) => callJson(R.scheduleActionRoute('swap'), { user, params: pk, body: { user_id: a, with_id: b } });
    const before = await groups();
    const [a, b] = [before[0].players[0].id, before[1].players[1].id];
    expect((await swap(w.players[0].id, a, b)).status).toBe(403);
    expect((await swap(w.chief.id, a, b)).status).toBe(200);
    const after = await groups();
    expect([after[0].players[0].id, after[1].players[1].id]).toEqual([b, a]);
    const matches = await groupMatchesOf(w.t.id);
    expect(matches.every((m) => m.player1Id !== m.player2Id)).toBe(true);
    expect(matches.filter((m) => m.player1Id === a || m.player2Id === a)).toHaveLength(3);
    await playGroups(w);
    expect((await swap(w.chief.id, a, b)).status).toBe(400);
  }, 60_000);
});
