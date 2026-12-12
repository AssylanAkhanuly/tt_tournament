import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsRefereeapplication as applications, tournamentsTournament, tournamentsTournamentparticipant as parts } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { enroll, RATING_TABLES, tournament } from '../testing/rating';
import * as core from './core';
import * as medical from './medical';
import * as r from './roster';
import { scheduleRoute } from './scheduleRoutes';

/* Менеджеры-наблюдатели ✳ (30.11.2026, роли 3–4, flows/03-04 Э3.2): все модули соревнований на чтение —
   календарь, состав, коллегия, заявки судей, допуск врача, расписание, — и ни одной записи. Право на чтение
   у них отдельное от права на запись. Черновиков они не видят ✳ (08.12.2026): черновик — только правящим. */

withTestDatabase([...RATING_TABLES, 'tournaments_refereeapplication', 'tournaments_publication']);

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const sports = await makeUser({ name: 'Менеджер спорта', roles: ['sports_manager'] });
  const events = await makeUser({ name: 'Менеджер соревнований', roles: ['competitions_manager'] });
  const stranger = await makeUser({ name: 'Посторонний' });
  const t = await tournament(chair.id, { name: 'Кубок', status: 'open' });
  const draft = await tournament(chair.id, { name: 'Черновик', status: 'open' }, { draft: true });
  const player = await makeUser({ name: 'Спортсмен' });
  await enroll(t.id, player.id);
  const referee = await makeUser({ name: 'Судья', roles: ['referee'] });
  const [application] = await db().insert(applications).values({
    id: randomUUID(), tournamentId: t.id, userId: referee.id, positions: ['referee'], status: 'pending', position: '', createdAt: new Date().toISOString(),
  }).returning();
  return { chair, sports, events, stranger, t, draft, player, referee, application };
}
beforeEach(async () => { w = await makeWorld(); });

const get = (route: Parameters<typeof callJson>[0], user: string, pk = w.t.id) => callJson(route, { user, params: { pk } });

describe('observers read every competition module', () => {
  it('see only published tournaments in the calendar, like referees and plain users; drafts are the federation’s', async () => {
    const names = async (user: string) => ((await callJson(core.listRoute, { user })).data as { name: string }[]).map((t) => t.name).sort();
    expect(await names(w.chair.id)).toEqual(['Кубок', 'Черновик']);
    expect(await names(w.sports.id)).toEqual(['Кубок']);
    expect(await names(w.events.id)).toEqual(['Кубок']);
    expect(await names(w.referee.id)).toEqual(['Кубок']);
    expect(await names(w.stranger.id)).toEqual(['Кубок']);
  });

  it('read the roster, the brigade, referee applications, medical admission and the schedule', async () => {
    for (const who of [w.sports.id, w.events.id]) {
      const players = await get(r.participantsRoute, who);
      expect([players.status, players.data.map((p: { user: { name: string } }) => p.user.name)]).toEqual([200, ['Спортсмен']]);
      expect((await get(r.refereesRoute, who)).status).toBe(200);
      const apps = await get(r.refereeApplicationsRoute, who);
      expect([apps.status, apps.data.map((a: { name: string }) => a.name)]).toEqual([200, ['Судья']]);
      expect((await get(medical.medicalRoute, who)).data.can_decide).toBe(false);
      expect((await get(scheduleRoute, who)).status).toBe(200);
    }
    // Тот же запрос постороннего — отказ: чтение открыто ролью, а не входом.
    expect((await get(r.participantsRoute, w.stranger.id)).status).toBe(403);
    expect((await get(r.refereeApplicationsRoute, w.stranger.id)).status).toBe(403);
  });

  it('change nothing: no roster, referee decision, details, cancellation or medical decision', async () => {
    const other = await makeUser({ name: 'Новый' });
    for (const who of [w.sports.id, w.events.id]) {
      expect((await callJson(r.participantAddRoute, { user: who, body: { user_id: other.id }, params: { pk: w.t.id } })).status).toBe(403);
      expect((await callJson(r.refereeAddRoute, { user: who, body: { user_id: other.id, position: 'referee' }, params: { pk: w.t.id } })).status).toBe(403);
      expect((await callJson(r.applicationDecisionRoute('accept'), { user: who, params: { pk: w.t.id, applicationId: w.application.id } })).status).toBe(403);
      expect((await callJson(core.updateRoute, { user: who, method: 'PATCH', body: { name: 'Чужое' }, params: { pk: w.t.id } })).status).toBe(403);
      expect((await callJson(core.cancelRoute, { user: who, body: { reason: 'Просто так' }, params: { pk: w.t.id } })).status).toBe(403);
      expect((await callJson(medical.medicalPostRoute, { user: who, body: { user_id: w.player.id, status: 'admitted' }, params: { pk: w.t.id } })).status).toBe(403);
    }
    const [t] = await db().select().from(tournamentsTournament).where(eq(tournamentsTournament.id, w.t.id));
    expect([t.name, t.status]).toEqual(['Кубок', 'open']);
    expect(await db().select().from(parts).where(eq(parts.tournamentId, w.t.id))).toHaveLength(1);
    expect((await db().select().from(applications).where(eq(applications.id, w.application.id)))[0].status).toBe('pending');
  });
});
