import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsMatch, tournamentsTournament } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { RATING_TABLES } from '../testing/rating';
import * as core from '../tournaments/core';
import { competition, roundLabel } from './competition';
import { tournamentsTournamentparticipant } from '../db/schema';
import { freshParticipant } from '../tournaments/model';

/* Страница соревнования для гостя ✳ (30.11.2026, competition.ts; SITE.md). */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable', 'clubs_club', 'clubs_clubtable', 'tournaments_tournamenttemplate']);

async function world() {
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const created = await callJson(core.createRoute, { user: chair.id, body: { name: 'Кубок черновик', starts_at: '2026-12-15T07:00:00Z', format: 'single_elimination' } });
  const pk = created.data.id as string;
  return { chair, pk, publish: () => callJson(core.publishRoute, { user: chair.id, method: 'POST', body: {}, params: { pk } }) };
}

describe('roundLabel', () => {
  it('names the last rounds by their place', () => {
    expect(roundLabel(3, 3, false)).toBe('Финал');
    expect(roundLabel(2, 3, false)).toBe('Полуфинал');
    expect(roundLabel(1, 3, false)).toBe('1/4 финала');
    expect(roundLabel(1, 3, true)).toBe('Утешительный');
    expect(roundLabel(1, 1, false, false)).toBe('');
    expect(roundLabel(2, 3, false, false)).toBe('Круг 2');
  });
});

describe('competition page', () => {
  it('a draft has no public page; after publishing the guest sees the published details, not later edits', async () => {
    const w = await world();
    expect(await competition(db(), w.pk)).toBeNull();
    await w.publish();
    await callJson(core.updateRoute, { user: w.chair.id, method: 'PATCH', body: { name: 'Новое название' }, params: { pk: w.pk } });
    const page = await competition(db(), w.pk);
    expect(page).toMatchObject({ name: 'Кубок черновик', startsOn: '2026-12-15', version: 1, status: 'open', cancelReason: null });
    expect(await competition(db(), 'not-a-uuid')).toBeNull();
  });

  it('lists participants and finished matches; unfinished ones only when the schedule is sent', async () => {
    const w = await world();
    await w.publish();
    const a = await makeUser({ name: 'Иванов Иван Иванович' });
    const b = await makeUser({ name: 'Петров Пётр' });
    for (const u of [a, b]) await db().insert(tournamentsTournamentparticipant).values(freshParticipant({ tournamentId: w.pk, userId: u.id }));
    const base = { tournamentId: w.pk, player1Id: a.id, player2Id: b.id, isConsolation: false, isWalkover: false };
    await db().insert(tournamentsMatch).values([
      { ...base, roundNumber: 1, matchNumber: 1, status: 'finished', score1: 3, score2: 1, winnerId: a.id },
      { ...base, roundNumber: 2, matchNumber: 1, status: 'pending', score1: null, score2: null, winnerId: null },
    ]);
    let page = (await competition(db(), w.pk))!;
    expect(page.participants.map((p) => p.name)).toEqual(['ИВАНОВ Иван Иванович', 'ПЕТРОВ Пётр']);
    expect(page.matches).toHaveLength(1);
    expect(page.matches[0]).toMatchObject({ label: 'Полуфинал', player1: 'ИВАНОВ Иван Иванович', score1: 3, score2: 1, winner: 1, finished: true });
    await db().update(tournamentsTournament).set({ scheduleStatus: 'final' }).where(eq(tournamentsTournament.id, w.pk));
    page = (await competition(db(), w.pk))!;
    expect(page.matches.map((m) => [m.label, m.finished])).toEqual([['Полуфинал', true], ['Финал', false]]);
  });
});
