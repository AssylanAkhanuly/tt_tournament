import { randomUUID } from 'node:crypto';

import { desc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { auditEntry, siteEvent, tournamentsTournament } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { player, RATING_TABLES, tournament } from '../testing/rating';
import { siteCalendar, regionsOf, yearsOf } from './calendar';
import { ageBandOf, filterFromParams, inferCategory, platformStatus, statusByDates } from './calendarModel';
import * as routes from './eventRoutes';

/* Календарь сайта ✳ (03.12.2026, calendar.ts, calendarModel.ts, events.ts; SITE.md «Соревнования, календарь,
   результаты, сборные»): что попадает в ленту, отбор, возрастные группы, категории, события администратора. */

withTestDatabase([...RATING_TABLES, 'tournaments_publication', 'site_event', 'site_tournament_category', 'audit_entry']);

const TODAY = '2026-12-10';

async function event(fields: Partial<typeof siteEvent.$inferInsert> = {}) {
  const [e] = await db().insert(siteEvent).values({
    id: randomUUID(), title: 'WTT Feeder Doha', startsOn: '2026-12-20', endsOn: '2026-12-23', place: 'Доха', region: 'Катар', category: 'international',
    isPublished: true, ...fields,
  }).returning();
  return e;
}

describe('calendar model', () => {
  it('age band comes from the upper age limit; no limit is adults', () => {
    expect([null, 11, 13, 14, 15, 17, 19, 21, 23].map(ageBandOf)).toEqual(['adult', 'u13', 'u13', 'u15', 'u15', 'u19', 'u19', 'u21', 'adult']);
  });

  it('a category is inferred from the name, then from the age', () => {
    expect(inferCategory('Чемпионат РК 2026', null)).toBe('championship');
    expect(inferCategory('Кубок Республики Казахстан', null)).toBe('cup');
    expect(inferCategory('Турнир ТОП-12', null)).toBe('top12');
    expect(inferCategory('УТС сборной', null)).toBe('camp');
    expect(inferCategory('Первенство Алматы', 17)).toBe('youth');
    expect(inferCategory('Первенство Алматы', null)).toBe('other');
  });

  it('status by dates and by the platform state', () => {
    expect(statusByDates('2026-12-01', '2026-12-05', TODAY)).toBe('finished');
    expect(statusByDates('2026-12-09', '2026-12-11', TODAY)).toBe('live');
    expect(statusByDates('2026-12-10', null, TODAY)).toBe('live');
    expect(statusByDates('2026-12-11', null, TODAY)).toBe('upcoming');
    expect(platformStatus('in_progress', '2026-12-20', null, TODAY)).toBe('live');
    expect(platformStatus('finished', '2026-12-20', null, TODAY)).toBe('finished');
    expect(platformStatus('open', '2026-12-09', '2026-12-11', TODAY)).toBe('upcoming');
    expect(platformStatus('open', '2026-12-01', '2026-12-02', TODAY)).toBe('finished');
  });

  it('search params: unknown values are dropped', () => {
    expect(filterFromParams({ category: 'cup', age: 'u15', status: 'live', from: '2026-12-01', to: 'вчера', q: ' кубок ', year: '2026' }))
      .toEqual({ category: 'cup', age: 'u15', status: 'live', from: '2026-12-01', q: 'кубок', year: 2026 });
    expect(filterFromParams({ category: 'olympics', age: 'u99', year: '1900' })).toEqual({});
  });
});

describe('site calendar', () => {
  it('only published tournaments in the published form, plus published site events; drafts never', async () => {
    const owner = await player('Организатор');
    await tournament(owner.id, { name: 'Черновик', status: 'open', startsAt: '2026-12-15T05:00:00Z' }, { draft: true });
    const t = await tournament(owner.id, { name: 'Кубок РК', status: 'open', startsAt: '2026-12-15T05:00:00Z', endsAt: '2026-12-17', city: 'Астана', region: 'Астана' });
    await db().update(tournamentsTournament).set({ name: 'Кубок РК (правка)' }).where(eq(tournamentsTournament.id, t.id));
    await event();
    await event({ title: 'Скрытое событие', isPublished: false });
    const all = await siteCalendar(db(), {}, TODAY);
    expect(all.map((i) => [i.title, i.source, i.category, i.status])).toEqual([
      ['Кубок РК', 'platform', 'cup', 'upcoming'],
      ['WTT Feeder Doha', 'event', 'international', 'upcoming'],
    ]);
    expect(all[0]).toMatchObject({ href: `/competitions/${t.id}`, place: 'Астана', startsOn: '2026-12-15', endsOn: '2026-12-17' });
    expect(regionsOf(all)).toEqual(['Астана', 'Катар']);
  });

  it('filters: dates (overlap), category, age, status, region, search, year', async () => {
    const owner = await player('Организатор');
    await tournament(owner.id, { name: 'Чемпионат РК', status: 'finished', startsAt: '2026-11-01T05:00:00Z', endsAt: '2026-11-03', region: 'Алматы' });
    await tournament(owner.id, { name: 'Первенство до 15', status: 'in_progress', startsAt: '2026-12-09T05:00:00Z', endsAt: '2026-12-11', ageMax: 15, region: 'Шымкент' });
    await tournament(owner.id, { name: 'Кубок отменённый', status: 'cancelled', startsAt: '2027-01-15T05:00:00Z', region: 'Алматы' });
    await tournament(owner.id, { name: 'Прошлогодний кубок', status: 'finished', startsAt: '2025-06-01T05:00:00Z' });
    await event({ title: 'УТС в Китае', category: 'camp', startsOn: '2026-11-30', endsOn: '2026-12-12', region: 'Китай' });
    const titles = async (f: Parameters<typeof siteCalendar>[1]) => (await siteCalendar(db(), f, TODAY)).map((i) => i.title);
    expect(await titles({ from: '2026-12-10', to: '2026-12-31' })).toEqual(['УТС в Китае', 'Первенство до 15']);
    expect(await titles({ category: 'cup' })).toEqual(['Прошлогодний кубок', 'Кубок отменённый']);
    expect(await titles({ age: 'u15' })).toEqual(['Первенство до 15']);
    // У события возраста нет — под возрастной отбор оно не попадает, а под «взрослых» — только турниры без предела.
    expect(await titles({ age: 'adult' })).toEqual(['Прошлогодний кубок', 'Чемпионат РК', 'Кубок отменённый']);
    expect(await titles({ status: 'live' })).toEqual(['УТС в Китае', 'Первенство до 15']);
    expect(await titles({ status: 'finished' })).toEqual(['Прошлогодний кубок', 'Чемпионат РК']);
    expect(await titles({ region: 'Алматы' })).toEqual(['Чемпионат РК', 'Кубок отменённый']);
    expect(await titles({ q: 'КУБОК' })).toEqual(['Прошлогодний кубок', 'Кубок отменённый']);
    expect(await titles({ year: 2025 })).toEqual(['Прошлогодний кубок']);
    expect(await titles({ platformOnly: true, status: 'finished' })).toEqual(['Прошлогодний кубок', 'Чемпионат РК']);
    const cancelled = (await siteCalendar(db(), { q: 'отменённый' }, TODAY))[0];
    expect([cancelled.cancelled, cancelled.status]).toEqual([true, 'upcoming']);
    expect(yearsOf(await siteCalendar(db(), {}, TODAY))).toEqual([2027, 2026, 2025]);
  });
});

describe('site calendar admin', () => {
  async function world() {
    const admin = await makeUser({ name: 'Администратор', roles: ['federation_admin'] });
    const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
    return { admin, chair };
  }
  const lastAudit = async () => (await db().select().from(auditEntry).orderBy(desc(auditEntry.id)).limit(1))[0];

  it('only the federation admin; an event is a draft until published; every step is journaled', async () => {
    const w = await world();
    const body = { title: 'Азиатский чемпионат', starts_on: '2026-12-20', ends_on: '2026-12-25', place: 'Ташкент', region: 'Узбекистан', category: 'international', url: 'https://attu.org' };
    expect((await callJson(routes.createRoute, { user: w.chair.id, method: 'POST', body })).status).toBe(403);
    expect((await callJson(routes.listRoute, {})).status).toBe(401);
    const bad = await callJson(routes.createRoute, { user: w.admin.id, method: 'POST', body: { ...body, ends_on: '2026-12-01', url: 'ftp://x' } });
    expect(bad.status).toBe(400);
    expect(Object.keys(bad.data).sort()).toEqual(['ends_on', 'url']);

    const created = await callJson(routes.createRoute, { user: w.admin.id, method: 'POST', body });
    expect(created.status).toBe(201);
    const id = created.data.id as string;
    expect(await siteCalendar(db(), {}, TODAY)).toEqual([]);
    expect((await lastAudit()).action).toBe('site_event_created');

    await callJson(routes.publishRoute, { user: w.admin.id, method: 'POST', body: { published: true }, params: { id } });
    expect((await lastAudit()).action).toBe('site_event_published');
    expect((await siteCalendar(db(), {}, TODAY)).map((i) => [i.title, i.url])).toEqual([['Азиатский чемпионат', 'https://attu.org']]);

    const edited = await callJson(routes.updateRoute, { user: w.admin.id, method: 'PATCH', body: { title: 'Чемпионат Азии', category: 'camp' }, params: { id } });
    expect(edited.data).toMatchObject({ title: 'Чемпионат Азии', category: 'camp', place: 'Ташкент' });
    const log = await lastAudit();
    expect([log.action, log.details]).toEqual(['site_event_updated', [
      { label: 'Название', before: 'Азиатский чемпионат', after: 'Чемпионат Азии' },
      { label: 'Категория', before: 'Международные', after: 'УТС' },
    ]]);

    expect((await callJson(routes.deleteRoute, { user: w.admin.id, method: 'DELETE', params: { id } })).status).toBe(204);
    expect((await lastAudit()).action).toBe('site_event_deleted');
    expect(await siteCalendar(db(), {}, TODAY)).toEqual([]);
  });

  it('a tournament category: set, shown publicly, back to auto; the same value twice is not journaled', async () => {
    const w = await world();
    const t = await tournament(w.admin.id, { name: 'Открытый турнир', status: 'open', startsAt: '2026-12-15T05:00:00Z' });
    const before = await callJson(routes.categoriesRoute, { user: w.admin.id });
    expect(before.data.find((r: { id: string }) => r.id === t.id)).toMatchObject({ category: null, inferred: 'other', published: true });

    const set = await callJson(routes.categorySetRoute, { user: w.admin.id, method: 'PUT', body: { category: 'top12' }, params: { id: t.id } });
    expect(set.data).toEqual({ id: t.id, category: 'top12' });
    expect((await siteCalendar(db(), { category: 'top12' }, TODAY)).map((i) => i.title)).toEqual(['Открытый турнир']);
    const n = (await db().select().from(auditEntry)).length;
    await callJson(routes.categorySetRoute, { user: w.admin.id, method: 'PUT', body: { category: 'top12' }, params: { id: t.id } });
    expect((await db().select().from(auditEntry)).length).toBe(n);
    expect((await lastAudit()).details).toEqual([{ label: 'Категория сайта', before: 'авто (Другие)', after: 'TOP-12' }]);

    await callJson(routes.categorySetRoute, { user: w.admin.id, method: 'PUT', body: { category: null }, params: { id: t.id } });
    expect((await siteCalendar(db(), {}, TODAY))[0].category).toBe('other');
    expect((await callJson(routes.categorySetRoute, { user: w.admin.id, method: 'PUT', body: { category: 'olympics' }, params: { id: t.id } })).status).toBe(400);
    expect((await callJson(routes.categorySetRoute, { user: w.chair.id, method: 'PUT', body: { category: 'cup' }, params: { id: t.id } })).status).toBe(403);
  });
});
