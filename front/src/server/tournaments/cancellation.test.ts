import { desc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { auditEntry, notificationsNotification, tournamentsTournament } from '../db/schema';
import { competition } from '../site/competition';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { RATING_TABLES } from '../testing/rating';
import { apply, singly } from './admission';
import * as core from './core';
import { AdmissionError } from './admission';

/* Отмена и перенос турнира ✳ (30.11.2026, cancellation.ts; TZ.md §4.3, flows/01 Э1.9). */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable', 'clubs_club', 'clubs_clubtable', 'tournaments_tournamenttemplate', 'notifications_notification']);

const START = '2026-12-15T07:00:00Z';

async function world({ published = true } = {}) {
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const admin = await makeUser({ name: 'Администратор', roles: ['federation_admin'] });
  const athlete = await makeUser({ name: 'Спортсмен', roles: ['player'] });
  const created = await callJson(core.createRoute, { user: chair.id, body: { name: 'Кубок РК', starts_at: START, ends_at: '2026-12-17', format: 'single_elimination' } });
  const pk = created.data.id as string;
  if (published) expect((await callJson(core.publishRoute, { user: chair.id, method: 'POST', body: {}, params: { pk } })).status).toBe(201);
  const cancel = (who: string | undefined, reason?: string) => callJson(core.cancelRoute, { user: who, method: 'POST', body: reason === undefined ? {} : { reason }, params: { pk } });
  const postpone = (who: string | undefined, body: Record<string, unknown>) => callJson(core.postponeRoute, { user: who, method: 'POST', body, params: { pk } });
  const row = async () => (await db().select().from(tournamentsTournament).where(eq(tournamentsTournament.id, pk)))[0];
  return { chair, admin, athlete, pk, cancel, postpone, row };
}

const lastAudit = async () => (await db().select().from(auditEntry).orderBy(desc(auditEntry.id)).limit(1))[0];

describe('who may cancel', () => {
  it('the GSK chairman and the federation admin may; an athlete and a guest may not', async () => {
    const w = await world();
    expect((await w.cancel(w.athlete.id, 'Зал закрыт')).status).toBe(403);
    expect((await w.cancel(undefined, 'Зал закрыт')).status).toBe(401);
    const seen = await callJson(core.detailRoute, { user: w.chair.id, params: { pk: w.pk } });
    expect(seen.data.can_cancel).toBe(true);
    expect((await callJson(core.detailRoute, { user: w.athlete.id, params: { pk: w.pk } })).data.can_cancel).toBe(false);
    expect((await w.cancel(w.admin.id, 'Зал закрыт')).status).toBe(200);
  });
});

describe('cancelling', () => {
  it('needs a reason', async () => {
    const w = await world();
    const r = await w.cancel(w.chair.id, '   ');
    expect(r.status).toBe(400);
    expect(r.data.detail).toBe('Укажите причину.');
    expect((await w.row()).status).toBe('open');
  });

  it('becomes «cancelled» with the reason, logs it, notifies participants and stops applications', async () => {
    const w = await world();
    await apply(db(), await w.row(), w.athlete, 'self', singly([w.athlete]));
    const r = await w.cancel(w.chair.id, 'Зал закрыт на ремонт');
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ status: 'cancelled', cancel_reason: 'Зал закрыт на ремонт', can_cancel: false, can_publish: false, player_recruitment_active: false });
    expect(await lastAudit()).toMatchObject({ action: 'tournament_cancelled', objectLabel: 'Кубок РК', actorRole: 'gsk_chairman' });
    expect((await lastAudit()).details).toContainEqual({ label: 'Причина', before: null, after: 'Зал закрыт на ремонт' });
    const notes = await db().select().from(notificationsNotification).where(eq(notificationsNotification.userId, w.athlete.id));
    expect(notes.map((n) => n.type)).toEqual(['tournament_cancelled']);
    // Новая заявка не проходит, а поданная осталась.
    const other = await makeUser({ name: 'Второй', roles: ['player'] });
    await expect(apply(db(), await w.row(), other, 'self', singly([other]))).rejects.toThrow(AdmissionError);
    expect((await competition(db(), w.pk))?.participants).toHaveLength(1);
    // Сведения не правятся, второй раз не отменяется, перенести нельзя.
    expect((await callJson(core.updateRoute, { user: w.chair.id, method: 'PATCH', body: { name: 'Иначе' }, params: { pk: w.pk } })).status).toBe(400);
    expect((await w.cancel(w.chair.id, 'Ещё раз')).data.detail).toBe('Турнир уже отменён — отменить нельзя.');
    expect((await w.postpone(w.chair.id, { starts_at: '2027-01-10T07:00:00Z', ends_at: '2027-01-12', reason: 'x' })).status).toBe(400);
  });

  it('a finished tournament cannot be cancelled', async () => {
    const w = await world();
    await db().update(tournamentsTournament).set({ status: 'finished' }).where(eq(tournamentsTournament.id, w.pk));
    expect((await w.cancel(w.chair.id, 'Поздно')).data.detail).toBe('Турнир завершён — отменить нельзя.');
  });

  it('a tournament with a closed final protocol cannot be cancelled or postponed', async () => {
    const w = await world();
    await db().update(tournamentsTournament).set({ status: 'in_progress', protocolClosedAt: new Date().toISOString() }).where(eq(tournamentsTournament.id, w.pk));
    expect((await w.cancel(w.chair.id, 'Поздно')).data.detail).toBe('Итоговый протокол закрыт — отменить нельзя.');
    expect((await w.postpone(w.chair.id, { starts_at: '2027-01-10T07:00:00Z', ends_at: null, reason: 'x' })).data.detail).toBe('Итоговый протокол закрыт — перенести нельзя.');
    expect((await callJson(core.detailRoute, { user: w.chair.id, params: { pk: w.pk } })).data.can_cancel).toBe(false);
  });

  it('the guest page shows a cancelled tournament with its reason', async () => {
    const w = await world();
    await w.cancel(w.chair.id, 'Траур');
    expect(await competition(db(), w.pk)).toMatchObject({ status: 'cancelled', cancelReason: 'Траур', recruitmentOpen: false });
  });
});

describe('postponing', () => {
  it('moves the dates, keeps the state, publishes only the dates and logs before → after', async () => {
    const w = await world();
    // Неопубликованная правка названия остаётся неопубликованной.
    await callJson(core.updateRoute, { user: w.chair.id, method: 'PATCH', body: { name: 'Кубок РК 2027' }, params: { pk: w.pk } });
    const r = await w.postpone(w.admin.id, { starts_at: '2027-01-10T07:00:00Z', ends_at: '2027-01-12', reason: 'Перенос по просьбе регионов' });
    expect(r.status).toBe(200);
    expect(r.data.status).toBe('open');
    const guest = await callJson(core.detailRoute, { params: { pk: w.pk } });
    expect(guest.data).toMatchObject({ name: 'Кубок РК', ends_at: '2027-01-12', publication: { version: 2 } });
    expect(guest.data.starts_at.slice(0, 10)).toBe('2027-01-10');
    const versions = await callJson(core.publicationsRoute, { user: w.chair.id, params: { pk: w.pk } });
    expect(versions.data.versions[0]).toMatchObject({ version: 2, note: 'Перенос: Перенос по просьбе регионов' });
    expect(versions.data.versions[0].changes.map((c: { field: string }) => c.field).sort()).toEqual(['ends_at', 'starts_at']);
    expect(versions.data.pending.map((c: { field: string }) => c.field)).toEqual(['name']);
    const log = await lastAudit();
    expect(log.action).toBe('tournament_postponed');
    expect(log.details).toEqual(expect.arrayContaining([
      { label: 'Начало', before: '15.12.2026', after: '10.01.2027' },
      { label: 'Окончание', before: '17.12.2026', after: '12.01.2027' },
      { label: 'Версия', before: '1', after: '2' },
    ]));
  });

  it('a draft is postponed without a publication', async () => {
    const w = await world({ published: false });
    expect((await w.postpone(w.chair.id, { starts_at: '2027-01-10T07:00:00Z', ends_at: null, reason: 'Сдвиг' })).status).toBe(200);
    expect((await callJson(core.publicationsRoute, { user: w.chair.id, params: { pk: w.pk } })).data.versions).toEqual([]);
  });

  it('rejects unchanged dates, an end before the start and a missing reason', async () => {
    const w = await world();
    expect((await w.postpone(w.chair.id, { starts_at: START, ends_at: '2026-12-17', reason: 'x' })).data.detail).toBe('Даты не изменились.');
    expect((await w.postpone(w.chair.id, { starts_at: '2027-01-10T07:00:00Z', ends_at: '2027-01-01', reason: 'x' })).data.detail).toBe('Окончание — не раньше начала.');
    expect((await w.postpone(w.chair.id, { starts_at: '2027-01-10T07:00:00Z', ends_at: '2027-01-12', reason: '' })).data.detail).toBe('Укажите причину.');
    expect((await w.postpone(w.chair.id, { ends_at: '2027-01-12', reason: 'x' })).data.detail).toBe('Укажите новые даты.');
  });
});
