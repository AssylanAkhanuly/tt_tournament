import { and, asc, eq, inArray } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsGroupmatch as groupMatches, tournamentsMatch as matches, tournamentsTournament as tournaments, tournamentsTournamentgroup as groups } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { enroll, RATING_TABLES, tournament } from '../testing/rating';
import * as schedule from './schedule';
import { scoringPostRoute } from './scoring';

/* Результаты разом ✳ (30.12.2026): судьи за соседними столами подтверждают матчи в одну секунду. Каждый победитель
   обязан дойти до следующего матча, а последний результат групп — завести плей-офф (`lockTournament`). */

withTestDatabase([...RATING_TABLES, 'tournaments_scorelog', 'tournaments_tournamenttable']);

async function world(format: string, players: number, groupSize = 4) {
  const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
  const t = await tournament(admin.id, { name: 'Кубок', status: 'open', format, groupSize, gamesToWin: 3, startsAt: '2026-11-14T12:00:00+05:00' });
  const referee = await makeUser({ name: 'Судья', roles: ['referee'] });
  for (let i = 0; i < players; i++) await enroll(t.id, (await makeUser({ name: `Игрок ${i}` })).id);
  await db().transaction(async (tx) => {
    const read = async () => (await tx.select().from(tournaments).where(eq(tournaments.id, t.id)))[0];
    await schedule.build(tx, await read(), { tables: 4, matchMinutes: 30, days: [{ date: '2026-11-14', start: '08:00', end: '22:00' }], noTableReferees: true });
    await schedule.finalize(tx, await read());
  });
  await db().update(matches).set({ refereeId: referee.id }).where(eq(matches.tournamentId, t.id));
  const own = db().select({ id: groups.id }).from(groups).where(eq(groups.tournamentId, t.id));
  await db().update(groupMatches).set({ refereeId: referee.id }).where(inArray(groupMatches.groupId, own));
  const submit = (matchId: number) => callJson(scoringPostRoute, { user: referee.id, body: { action: 'submit', score1: 3, score2: 1 }, params: { pk: t.id, matchId: String(matchId) } });
  return { t, submit };
}

describe('results confirmed at the same moment', () => {
  it('both winners reach the next bracket match', async () => {
    const { t, submit } = await world('single_elimination', 8);
    const ready = await db().select().from(matches).where(and(eq(matches.tournamentId, t.id), eq(matches.status, 'in_progress'))).orderBy(asc(matches.id));
    expect(ready).toHaveLength(4);
    expect((await Promise.all(ready.map((m) => submit(-m.id)))).map((r) => r.status)).toEqual([200, 200, 200, 200]);
    const next = await db().select().from(matches).where(inArray(matches.id, ready.map((m) => m.winnerNextId!)));
    expect(next.flatMap((m) => [m.player1Id, m.player2Id]).sort()).toEqual(ready.map((m) => m.player1Id).sort());
  });

  it('the last two group results start the playoff', async () => {
    const { t, submit } = await world('group_playoff', 8);
    const all = (await db().select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
      .where(eq(groups.tournamentId, t.id)).orderBy(asc(groupMatches.id))).map((r) => r.m);
    // Последние — из разных групп: в одной группе вторая запись и так ждёт таблицу группы.
    const last = [all[0], all.find((m) => m.groupId !== all[0].groupId)!];
    for (const m of all.filter((v) => !last.includes(v))) expect((await submit(m.id)).status).toBe(200);
    expect((await Promise.all(last.map((m) => submit(m.id)))).map((r) => r.status)).toEqual([200, 200]);
    expect((await db().select().from(matches).where(eq(matches.tournamentId, t.id))).length).toBeGreaterThan(0);
  });
});
