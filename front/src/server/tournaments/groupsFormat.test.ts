import { asc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsGroupmatch as groupMatches, tournamentsGroupparticipant as groupParts, tournamentsTournament as tournaments, tournamentsTournamentgroup as groups } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { PLAYOFF_TABLES, playGroups, playoffMatchesOf, scheduledWorld } from '../testing/playoff';
import { tournament } from '../testing/rating';
import * as core from './core';
import { groupSheetRounds } from './groupSheet';
import { isPlayed } from './protocol';

/* Формат «Группы» по протоколам федерации «Ш4» / «Ш6» в базе ✳ (07.12.2026; по TDD): группы по 4 или по 6, туры в
   порядке листа, плей-офф нет — турнир сыгран, когда сыграны группы; «Группы и плей-офф» — только в архиве. */

withTestDatabase(PLAYOFF_TABLES);

const reload = async (id: string) => (await db().select().from(tournaments).where(eq(tournaments.id, id)))[0];

/** Пары каждой группы в порядке номеров — и те же пары по листу для её посева. */
async function groupPairs(tid: string) {
  const gs = await db().select().from(groups).where(eq(groups.tournamentId, tid)).orderBy(asc(groups.order));
  const out = [];
  for (const g of gs) {
    const members = (await db().select().from(groupParts).where(eq(groupParts.groupId, g.id)).orderBy(asc(groupParts.seed))).map((p) => p.userId);
    const ms = await db().select().from(groupMatches).where(eq(groupMatches.groupId, g.id)).orderBy(asc(groupMatches.matchNumber));
    out.push({ size: members.length, members, written: ms.map((m) => [m.roundNumber, m.player1Id, m.player2Id]) });
  }
  return out;
}
const expected = (members: string[], size: number) =>
  groupSheetRounds(members, size).flatMap((pairs, r) => pairs.map(([a, b]) => [r + 1, a, b]));

describe('«Группы» by the federation protocols', () => {
  it('8 players in groups of 4: two groups in the Ш4 order; no playoff — played after the groups', async () => {
    const w = await scheduledWorld({ format: 'groups', groupSize: 4, players: 8 });
    const gs = await groupPairs(w.t.id);
    expect(gs.map((g) => g.size)).toEqual([4, 4]);
    for (const g of gs) expect(g.written).toEqual(expected(g.members, 4));
    await playGroups(w);
    expect(await playoffMatchesOf(w.t.id)).toHaveLength(0);
    expect(await isPlayed(db(), await reload(w.t.id))).toBe(true);
  }, 120_000);

  it('11 players in groups of 6: the second group of five plays the Ш6 order without position 6', async () => {
    const w = await scheduledWorld({ format: 'groups', groupSize: 6, players: 11, refs: 4, tables: 3, finalize: false });
    const gs = await groupPairs(w.t.id);
    // Змейка по рейтингу: одиннадцатый уходит во вторую группу — пятеро в первой, шестеро во второй.
    expect(gs.map((g) => g.size).sort()).toEqual([5, 6]);
    for (const g of gs) expect(g.written).toEqual(expected(g.members, 6));
    expect(gs.find((g) => g.size === 5)!.written).toHaveLength(10);
    expect(gs.find((g) => g.size === 6)!.written).toHaveLength(15);
  }, 120_000);

  it('groups by 4 to 10; subgroups by table are a working format again', async () => {
    const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
    const create = (body: Record<string, unknown>) => callJson(core.createRoute, { user: admin.id, body });
    expect((await create({ name: 'Тройки', format: 'groups', group_size: 3 })).status).toBe(400);
    expect((await create({ name: 'Одиннадцать', format: 'groups', group_size: 11 })).status).toBe(400);
    expect((await create({ name: 'Пятёрки', format: 'groups', group_size: 5 })).status).toBe(201);
    expect((await create({ name: 'Четвёрки', format: 'groups', group_size: 4 })).status).toBe(201);
    expect((await create({ name: 'Таблицей', format: 'group_playoff' })).status).toBe(201);

    const t = await tournament(admin.id, { name: 'Кубок', status: 'open', format: 'single_elimination', groupSize: 4 });
    const edit = (data: unknown) => callJson(core.updateRoute, { user: admin.id, method: 'PATCH', body: data, params: { pk: t.id } });
    expect((await edit({ format: 'group_playoff', pool_advance: 7 })).status).toBe(400);
    expect((await edit({ format: 'group_playoff', pool_advance: 3 })).status).toBe(200);
    expect((await edit({ format: 'groups', group_size: 11 })).status).toBe(400);
    expect((await edit({ format: 'groups', group_size: 6 })).status).toBe(200);
    // Прежний турнир «Группы и плей-офф» остаётся каким был и правится в остальном.
    const old = await tournament(admin.id, { name: 'Прежний', status: 'open', format: 'group_playoff', groupSize: 5 });
    const r = await callJson(core.updateRoute, { user: admin.id, method: 'PATCH', body: { name: 'Прежний кубок' }, params: { pk: old.id } });
    expect([r.status, (await reload(old.id)).format]).toEqual([200, 'group_playoff']);
  });
});
