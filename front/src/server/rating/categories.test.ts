import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { auditEntry } from '../db/schema';

import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { enroll, knownParams, RATING_TABLES, tournament, x } from '../testing/rating';
import * as manual from './manual';
import * as r from './routes';
import { ageCategoriesOf } from './services';

/* Правка возрастных категорий турнира после заведения ✳ (30.11.2026, RATING.md 3.10): тот же разбор, что при
   заведении турнира вручную; заменяется весь список. Закрыта, когда условия допуска уже не меняются. */

withTestDatabase(RATING_TABLES);
beforeEach(knownParams);

const chairman = () => makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
const U18 = { name: '2009 г.р. и моложе', born_from: '2009-01-01', born_to: '2026-11-30' };
const VET = { name: '', born_from: '1977-01-01', born_to: '1986-12-31' };
const put = (user: string | null, pk: string, body: unknown) =>
  callJson(r.ageCategoriesRoute, { user, method: 'PUT', body, params: { pk }, url: `http://test/api/rating/protocols/${pk}/age-categories/` });

describe('setAgeCategories', () => {
  it('replaces the whole list, in the given order', async () => {
    const ch = await chairman();
    const t = await tournament(ch.id, { status: 'open' });
    await manual.setAgeCategories(x(), t, [U18, VET]);
    expect((await ageCategoriesOf(x(), t.id)).map((c) => [c.name, c.bornFrom, c.bornTo])).toEqual([
      ['2009 г.р. и моложе', '2009-01-01', '2026-11-30'],
      ['', '1977-01-01', '1986-12-31'],
    ]);
    await manual.setAgeCategories(x(), t, [VET]);
    expect((await ageCategoriesOf(x(), t.id)).map((c) => c.bornFrom)).toEqual(['1977-01-01']);
    await manual.setAgeCategories(x(), t, []);
    expect(await ageCategoriesOf(x(), t.id)).toEqual([]);
  });

  it('the creation rules apply: both dates, «from» not after «to», not more than 12, distinct labels', async () => {
    const ch = await chairman();
    const t = await tournament(ch.id, { status: 'open' });
    await manual.setAgeCategories(x(), t, [U18]);
    await expect(manual.setAgeCategories(x(), t, [{ name: 'X', born_from: '2010-01-01', born_to: '2009-01-01' }])).rejects.toThrow(/позже/);
    await expect(manual.setAgeCategories(x(), t, [{ name: 'X', born_from: '2010-01-01' }])).rejects.toThrow(/обязательны/);
    await expect(manual.setAgeCategories(x(), t, Array.from({ length: 13 }, () => VET))).rejects.toThrow(/не больше 12/);
    await expect(manual.setAgeCategories(x(), t, [U18, U18])).rejects.toThrow(/одинаковое название/);
    // Отказ не трогает прежний список.
    expect((await ageCategoriesOf(x(), t.id)).map((c) => c.name)).toEqual(['2009 г.р. и моложе']);
  });

  it('closed once the field is entered (status open, someone in) or the tournament is not open', async () => {
    const ch = await chairman();
    const t = await tournament(ch.id, { status: 'open' });
    await enroll(t.id, (await makeUser({ name: 'Игрок' })).id);
    await expect(manual.setAgeCategories(x(), t, [U18])).rejects.toThrow(/условия допуска не меняются/);
    const done = await tournament(ch.id, { status: 'finished' });
    await expect(manual.setAgeCategories(x(), done, [U18])).rejects.toThrow(/условия допуска не меняются/);
  });

  it('a manual tournament stays editable with participants until it is counted', async () => {
    const ch = await chairman();
    const t = await manual.createManualTournament(x(), { name: 'Кубок вручную', date: null, level: 'republic', gamesToWin: 3, ageCategories: [], actorId: ch.id });
    await manual.addParticipant(x(), t, (await makeUser({ name: 'Игрок' })).id);
    await manual.setAgeCategories(x(), t, [U18]);
    expect((await ageCategoriesOf(x(), t.id)).length).toBe(1);
  });
});

describe('PUT protocols/<id>/age-categories/', () => {
  it('only the chairman', async () => {
    const ch = await chairman();
    const t = await tournament(ch.id, { status: 'open' });
    expect((await put(null, t.id, { age_categories: [U18] })).status).toBe(401);
    expect((await put((await makeUser({ isStaff: true })).id, t.id, { age_categories: [U18] })).status).toBe(403);
  });

  it('answers the protocol page with the new labels; a refusal is a 400 with the reason', async () => {
    const ch = await chairman();
    const t = await tournament(ch.id, { status: 'open' });
    const ok = await put(ch.id, t.id, { age_categories: [U18, VET] });
    expect(ok.status).toBe(200);
    expect(ok.data.age_categories.map((c: { name: string }) => c.name)).toEqual(['2009 г.р. и моложе', '01.01.1977 — 31.12.1986']);
    const [log] = await db().select().from(auditEntry).where(and(eq(auditEntry.action, 'age_categories_updated'), eq(auditEntry.objectId, t.id)));
    expect([log.actorId, log.category, log.details]).toEqual([ch.id, 'tournaments', [
      { label: 'Возрастные категории', before: null, after: '2009 г.р. и моложе; 01.01.1977 — 31.12.1986' },
    ]]);
    const bad = await put(ch.id, t.id, { age_categories: 'все' });
    expect([bad.status, bad.data.detail]).toEqual([400, 'Возрастные ограничения — список диапазонов дат рождения']);
    expect((await put(ch.id, '00000000-0000-0000-0000-000000000000', { age_categories: [] })).status).toBe(404);
  });
});
