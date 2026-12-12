import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsMatch as matches } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { grant } from '../testing/factories';
import { callJson } from '../testing/http';
import { PLAYOFF_TABLES, playPlayoff, scheduledWorld } from '../testing/playoff';
import { tournament } from '../testing/rating';
import { refereeProfileRoute } from './roster';

/* Профиль судьи после турнира ✳ (07.12.2026, проверка владельца продукта «рейтинг судей обновляется»): матчи
   судьёй стола считаются и в сетке по листу (таблица матчей сетки, а не только групп), «последний турнир» — по
   последней дате, турнир без даты его не затирает. */

withTestDatabase(PLAYOFF_TABLES);

describe('referee profile after a bracket tournament', () => {
  it('counts the bracket matches a table referee judged and the last dated tournament', async () => {
    const w = await scheduledWorld({ format: 'double_elimination', players: 8, refs: 3, tables: 2 });
    await playPlayoff(w);
    const ref = w.referees[0];
    const judged = await db().select().from(matches).where(and(eq(matches.tournamentId, w.t.id), eq(matches.refereeId, ref.id), eq(matches.status, 'finished')));
    expect(judged.length).toBeGreaterThan(0);

    // Турнир без даты, где тот же судья в наряде, — «последний» остаётся датированным.
    const undated = await tournament(w.admin.id, { name: 'Без даты', status: 'open', startsAt: null });
    await grant(ref.id, 'referee', 'tournament', undated.id);

    const profile = await callJson(refereeProfileRoute, { user: w.admin.id, params: { userId: ref.id } });
    expect(profile.status).toBe(200);
    expect(profile.data.matches).toBe(judged.length);
    expect(profile.data.last).toBe(new Date(w.t.startsAt!).toISOString().replace('.000Z', '+00:00'));
    const row = profile.data.history.find((h: { tournament: { id: string } }) => h.tournament.id === w.t.id);
    expect(row.matches).toBe(judged.length);
  }, 120_000);
});
