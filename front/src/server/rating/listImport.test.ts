import { readFileSync } from 'node:fs';
import path from 'node:path';

import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { issue } from '../auth/jwt';
import { db } from '../db/client';
import { auditEntry, ratingRatingentry, ratingRatingprofile as profiles, usersUser } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { cookieHeader, makeUser } from '../testing/factories';
import { knownParams, RATING_TABLES } from '../testing/rating';
import * as engine from './engine';
import { applyImport, ListImportError, planImport } from './listImport';
import * as r from './routes';
import { createAthlete } from './services';

/* Загрузка рейтинг-листа с экрана ✳ (30.11.2026): план без записи, применение, ручка `import/` — те же
   листы-образцы, что у команды (`commands/fixtures/`). */

withTestDatabase(RATING_TABLES);
beforeEach(knownParams);

const F = (name: string) => path.join(__dirname, '..', 'commands', 'fixtures', name);
const file = (name: string) => ({ name, data: readFileSync(F(name)) });
const cards = () => db().select({ p: profiles, name: usersUser.name }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId));

/** Запрос ручки загрузки: файлы формой, как шлёт экран. */
async function upload(user: string | null, names: string[], fields: Record<string, string> = {}) {
  const form = new FormData();
  for (const n of names) form.append('files', new File([new Uint8Array(readFileSync(F(n)))], n));
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const jar: Record<string, string> = user ? { access_token: await issue(user, 'access') } : {};
  const res = await r.importRoute(new Request('http://test/api/rating/import/', { method: 'POST', headers: { Cookie: cookieHeader(jar) }, body: form }), {} as never);
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}
const chairman = () => makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });

describe('planImport', () => {
  it('lists who will be created and writes nothing', async () => {
    await createAthlete(db(), { name: 'Авазов Шохжахон', region: 'Ташкент', sex: 'm', birthDate: '2013-08-29', origin: engine.ORIGIN_LEGACY, legacy: 30 });
    const plan = await planImport(db(), [file('oct-dry.xlsx')]);
    expect(plan.rows).toBe(2);
    expect(plan.existing).toBe(1);
    expect(plan.fresh.map((a) => a.name)).toEqual(['Иванов Иван']);
    expect(await cards()).toHaveLength(1);
  });

  it('carries the parsed fields: value one to one, sex by the sheet title, region from the fixed list', async () => {
    const plan = await planImport(db(), [file('men.xlsx'), file('u17.xlsx')]);
    const g = plan.fresh.find((a) => a.name === 'Герасименко Кирилл')!;
    expect(g).toEqual({ name: 'Герасименко Кирилл', birthDate: '1996-12-18', region: 'Астана', sex: 'm', value: 79 });
    expect(plan.rows).toBe(5);
    expect(plan.fresh).toHaveLength(4);
  });

  it('region fill is planned only for a card without a region', async () => {
    await createAthlete(db(), { name: 'Авазов Шохжахон', region: '', sex: 'm', birthDate: '2013-08-29', origin: engine.ORIGIN_LEGACY, legacy: 30 });
    await createAthlete(db(), { name: 'Иванов Иван', region: 'Алматы', sex: 'm', birthDate: '2000-01-01', origin: engine.ORIGIN_LEGACY, legacy: 20 });
    expect((await planImport(db(), [file('oct-regions.xlsx')])).regions).toEqual([]);
    const plan = await planImport(db(), [file('oct-regions.xlsx')], { updateRegions: true });
    expect(plan.regions.map((x) => [x.name, x.region])).toEqual([['Авазов Шохжахон', 'Ташкент']]);
  });

  it('refuses with a readable reason: unknown region, unknown sheet title, not an xlsx', async () => {
    await expect(planImport(db(), [file('oct-bad.xlsx')])).rejects.toThrow(/Незнакомый регион: .*Астанаа/);
    await expect(planImport(db(), [file('veterans.xlsx')])).rejects.toThrow(/Пол не понятен по заголовку листа: .*ветераны.*\(veterans\.xlsx\)/);
    await expect(planImport(db(), [{ name: 'notes.xlsx', data: Buffer.from('просто текст') }])).rejects.toThrow(ListImportError);
    await expect(planImport(db(), [])).rejects.toThrow(/хотя бы один файл/);
  });

  it('apply creates exactly the planned cards; a second plan finds them all', async () => {
    const plan = await planImport(db(), [file('men.xlsx'), file('u17.xlsx')]);
    const made = await applyImport(db(), plan);
    expect(made).toHaveLength(4);
    const g = (await cards()).find((c) => c.name === 'Герасименко Кирилл')!.p;
    expect([g.value, g.origin, g.startValue]).toEqual(['79.00', 'legacy', '79.00']);
    const again = await planImport(db(), [file('men.xlsx'), file('u17.xlsx')]);
    expect([again.fresh.length, again.existing]).toEqual([0, 5]);
  });
});

describe('POST import/', () => {
  it('only the chairman', async () => {
    expect((await upload(null, ['men.xlsx'], { dry_run: '1' })).status).toBe(401);
    expect((await upload((await makeUser({ isStaff: true })).id, ['men.xlsx'], { dry_run: '1' })).status).toBe(403);
  });

  it('dry run answers the preview and writes nothing', async () => {
    const ch = await chairman();
    const res = await upload(ch.id, ['men.xlsx', 'u17.xlsx'], { dry_run: '1' });
    expect(res.status).toBe(200);
    expect([res.data.dry_run, res.data.rows, res.data.existing, res.data.created]).toEqual([true, 5, 1, 4]);
    expect(res.data.athletes.find((a: { name: string }) => a.name === 'Герасименко Кирилл')).toEqual({
      name: 'Герасименко Кирилл', birth_date: '1996-12-18', region: 'Астана', sex: 'm', value: '79.00',
    });
    expect(await cards()).toHaveLength(0);
    expect(await db().select().from(ratingRatingentry)).toHaveLength(0);
    expect(await db().select().from(auditEntry).where(and(eq(auditEntry.action, 'rating_list_imported'), eq(auditEntry.actorId, ch.id)))).toHaveLength(0);
  });

  it('apply creates the cards with a start row each', async () => {
    const ch = await chairman();
    const res = await upload(ch.id, ['men.xlsx', 'u17.xlsx']);
    expect([res.status, res.data.dry_run, res.data.created]).toEqual([200, false, 4]);
    expect(await cards()).toHaveLength(4);
    const starts = await db().select().from(ratingRatingentry).where(eq(ratingRatingentry.kind, 'start'));
    expect(starts).toHaveLength(4);
    // Журнал действий — одна строка на загрузку: кто, файлы, сколько заведено.
    const [log] = await db().select().from(auditEntry).where(and(eq(auditEntry.action, 'rating_list_imported'), eq(auditEntry.actorId, ch.id)));
    expect([log.category, log.details]).toEqual(['rating', [
      { label: 'Файлы', before: null, after: 'men.xlsx, u17.xlsx' },
      { label: 'Заведено спортсменов', before: null, after: '4' },
    ]]);
  });

  it('the Rи column and region fill go through the form', async () => {
    const ch = await chairman();
    await createAthlete(db(), { name: 'Авазов Шохжахон', region: '', sex: 'm', birthDate: '2013-08-29', origin: engine.ORIGIN_LEGACY, legacy: 30 });
    const res = await upload(ch.id, ['oct-regions.xlsx'], { update_regions: '1' });
    expect(res.data.regions).toEqual([{ user_id: expect.any(String), name: 'Авазов Шохжахон', region: 'Ташкент' }]);
    expect((await cards()).find((c) => c.name === 'Авазов Шохжахон')!.p.region).toBe('Ташкент');
  });

  it('a bad sheet is a 400 with the reason, and nothing is written', async () => {
    const ch = await chairman();
    const res = await upload(ch.id, ['men.xlsx', 'oct-bad.xlsx']);
    expect(res.status).toBe(400);
    expect(res.data.detail).toMatch(/Астанаа/);
    expect(await cards()).toHaveLength(0);
  });

  it('no files and a foreign column are refused', async () => {
    const ch = await chairman();
    expect((await upload(ch.id, [], { dry_run: '1' })).data.detail).toMatch(/хотя бы один файл/);
    expect((await upload(ch.id, ['men.xlsx'], { column: 'zz', dry_run: '1' })).status).toBe(400);
  });
});
