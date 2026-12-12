import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsTournament } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { player, RATING_TABLES, tournament } from '../testing/rating';
import { siteCalendar, regionsOf } from './calendar';
import { ageBandOf, filterFromParams, inferCategory, platformStatus, statusByDates } from './calendarModel';

/* Календарь сайта ✳ (03.12.2026, calendar.ts, calendarModel.ts; SITE.md «Соревнования, календарь,
   результаты, сборные»): что попадает в ленту, отбор, возрастные группы, категории. */

withTestDatabase([...RATING_TABLES, 'tournaments_publication']);

const TODAY = '2026-12-10';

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
  it('only published tournaments, in the published form; drafts never', async () => {
    const owner = await player('Организатор');
    await tournament(owner.id, { name: 'Черновик', status: 'open', startsAt: '2026-12-15T05:00:00Z' }, { draft: true });
    const t = await tournament(owner.id, { name: 'Кубок РК', status: 'open', startsAt: '2026-12-15T05:00:00Z', endsAt: '2026-12-17', city: 'Астана', region: 'Астана' });
    await db().update(tournamentsTournament).set({ name: 'Кубок РК (правка)' }).where(eq(tournamentsTournament.id, t.id));
    const all = await siteCalendar(db(), {}, TODAY);
    expect(all.map((i) => [i.title, i.category, i.status])).toEqual([['Кубок РК', 'cup', 'upcoming']]);
    expect(all[0]).toMatchObject({ href: `/competitions/${t.id}`, place: 'Астана', startsOn: '2026-12-15', endsOn: '2026-12-17' });
    expect(regionsOf(all)).toEqual(['Астана']);
  });

  it('filters: dates (overlap), category, age, status, region, search, year', async () => {
    const owner = await player('Организатор');
    await tournament(owner.id, { name: 'Чемпионат РК', status: 'finished', startsAt: '2026-11-01T05:00:00Z', endsAt: '2026-11-03', region: 'Алматы' });
    await tournament(owner.id, { name: 'Первенство до 15', status: 'in_progress', startsAt: '2026-12-09T05:00:00Z', endsAt: '2026-12-11', ageMax: 15, region: 'Шымкент' });
    await tournament(owner.id, { name: 'Кубок отменённый', status: 'cancelled', startsAt: '2027-01-15T05:00:00Z', region: 'Алматы' });
    await tournament(owner.id, { name: 'Прошлогодний кубок', status: 'finished', startsAt: '2025-06-01T05:00:00Z' });
    await tournament(owner.id, { name: 'УТС в Китае', status: 'in_progress', startsAt: '2026-11-30T05:00:00Z', endsAt: '2026-12-12', region: 'Китай' });
    const titles = async (f: Parameters<typeof siteCalendar>[1]) => (await siteCalendar(db(), f, TODAY)).map((i) => i.title);
    expect(await titles({ from: '2026-12-10', to: '2026-12-31' })).toEqual(['УТС в Китае', 'Первенство до 15']);
    expect(await titles({ category: 'cup' })).toEqual(['Прошлогодний кубок', 'Кубок отменённый']);
    expect(await titles({ age: 'u15' })).toEqual(['Первенство до 15']);
    expect(await titles({ age: 'adult' })).toEqual(['Прошлогодний кубок', 'Чемпионат РК', 'УТС в Китае', 'Кубок отменённый']);
    expect(await titles({ status: 'live' })).toEqual(['УТС в Китае', 'Первенство до 15']);
    expect(await titles({ status: 'finished' })).toEqual(['Прошлогодний кубок', 'Чемпионат РК']);
    expect(await titles({ region: 'Алматы' })).toEqual(['Чемпионат РК', 'Кубок отменённый']);
    expect(await titles({ q: 'КУБОК' })).toEqual(['Прошлогодний кубок', 'Кубок отменённый']);
    expect(await titles({ year: 2025 })).toEqual(['Прошлогодний кубок']);
    const cancelled = (await siteCalendar(db(), { q: 'отменённый' }, TODAY))[0];
    expect([cancelled.cancelled, cancelled.status]).toEqual([true, 'upcoming']);
  });
});
