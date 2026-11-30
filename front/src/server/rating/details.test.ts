import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { auditEntry, ratingRatingentry as entries, ratingRatingprofile as profiles, usersUser } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { card, knownParams, RATING_TABLES, x } from '../testing/rating';
import * as engine from './engine';
import * as r from './routes';
import * as s from './services';

/* Правка личных данных спортсмена председателем ГСК ✳ (30.11.2026): ФИО, пол, дата и год рождения, регион
   из закреплённого списка. Значение рейтинга не трогается; что изменилось — нулевой строкой журнала. */

withTestDatabase(RATING_TABLES);
beforeEach(knownParams);

const chairman = () => makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
const athlete = (over: Partial<s.AthleteInput> = {}) =>
  s.createAthlete(x(), { name: 'Иванов Иван', region: 'Алматы', sex: 'm', birthDate: '2008-03-12', origin: engine.ORIGIN_LEGACY, legacy: 30, ...over });
const patch = (user: string | null, userId: string, body: unknown) =>
  callJson(r.athleteUpdateRoute, { user, method: 'PATCH', body, params: { userId }, url: `http://test/api/rating/${userId}/` });
const detailsRows = async (userId: string) =>
  db().select().from(entries).where(and(eq(entries.profileId, (await card(userId)).id), eq(entries.kind, 'details')));

describe('updateAthlete', () => {
  it('changes name, sex, birth date (year follows) and region; the value stays', async () => {
    const id = await athlete();
    const ch = await chairman();
    await s.updateAthlete(x(), id, { name: 'Иванов Иван Петрович', sex: 'f', birthDate: '2009-05-01', region: 'Шымкент' }, ch.id);
    const p = await card(id);
    expect([p.sex, p.birthDate, p.birthYear, p.region, p.value]).toEqual(['f', '2009-05-01', 2009, 'Шымкент', '30.00']);
    const [u] = await db().select().from(usersUser).where(eq(usersUser.id, id));
    expect(u.name).toBe('Иванов Иван Петрович');
  });

  it('writes one zero journal row naming what changed, with the author', async () => {
    const id = await athlete();
    const ch = await chairman();
    await s.updateAthlete(x(), id, { birthDate: '2009-05-01', region: 'Шымкент' }, ch.id);
    const [row] = await detailsRows(id);
    expect([row.delta, row.before, row.after, row.createdById]).toEqual(['0.00', '30.00', '30.00', ch.id]);
    expect(row.reason).toBe('Дата рождения: 12.03.2008 → 01.05.2009; Регион: Алматы → Шымкент');
  });

  it('nothing changed — no journal row', async () => {
    const id = await athlete();
    await s.updateAthlete(x(), id, { name: 'Иванов Иван', region: 'Алматы', sex: 'm', birthDate: '2008-03-12' });
    expect(await detailsRows(id)).toHaveLength(0);
  });

  it('a year without a date can be entered only when there is no date', async () => {
    const id = await athlete({ birthDate: null, birthYear: 2007 });
    await s.updateAthlete(x(), id, { birthYear: 2006 });
    expect([(await card(id)).birthYear, (await card(id)).birthDate]).toEqual([2006, null]);
    const dated = await athlete({ name: 'Петров Пётр' });
    await expect(s.updateAthlete(x(), dated, { birthYear: 2001 })).rejects.toThrow(/из даты рождения/);
  });

  it('clearing the date keeps the year unless a new one is given', async () => {
    const id = await athlete();
    await s.updateAthlete(x(), id, { birthDate: null });
    expect([(await card(id)).birthDate, (await card(id)).birthYear]).toEqual([null, 2008]);
    await s.updateAthlete(x(), id, { birthDate: null, birthYear: null });
    expect((await card(id)).birthYear).toBe(null);
  });

  it('region: from the list, empty allowed; an old spelling stays if untouched but cannot be set anew', async () => {
    const id = await athlete();
    await db().update(profiles).set({ region: 'БҚО' }).where(eq(profiles.userId, id));
    await s.updateAthlete(x(), id, { region: 'БҚО', name: 'Иванов Иван Сергеевич' });
    expect((await card(id)).region).toBe('БҚО');
    await expect(s.updateAthlete(x(), id, { region: 'Қарағанды обл.' })).rejects.toThrow(/Регион — из списка/);
    await s.updateAthlete(x(), id, { region: 'Западно-Казахстанская область' });
    expect((await card(id)).region).toBe('Западно-Казахстанская область');
    await s.updateAthlete(x(), id, { region: '' });
    expect((await card(id)).region).toBe('');
  });

  it('refuses an empty name, a foreign sex, a date in the future or before 1920', async () => {
    const id = await athlete();
    await expect(s.updateAthlete(x(), id, { name: '  ' })).rejects.toThrow(/обязательны/);
    await expect(s.updateAthlete(x(), id, { sex: 'x' })).rejects.toThrow(/Пол/);
    await expect(s.updateAthlete(x(), id, { birthDate: '2999-01-01' })).rejects.toThrow(/не позже сегодняшней/);
    await expect(s.updateAthlete(x(), id, { birthDate: '1900-01-01' })).rejects.toThrow(/не раньше 1920/);
    await expect(s.updateAthlete(x(), id, { birthDate: '2008-02-30' })).rejects.toThrow(/настоящая дата/);
    const p = await card(id);
    expect([p.birthDate, p.sex]).toEqual(['2008-03-12', 'm']);
  });
});

describe('PATCH <user_id>/', () => {
  it('only the chairman; a guest and a staff flag are refused', async () => {
    const id = await athlete();
    expect((await patch(null, id, { name: 'X' })).status).toBe(401);
    expect((await patch((await makeUser({ isStaff: true })).id, id, { name: 'X' })).status).toBe(403);
  });

  it('answers the updated card in the list format and writes the action log', async () => {
    const id = await athlete();
    const ch = await chairman();
    const res = await patch(ch.id, id, { name: 'Иванов Иван Петрович', birth_date: '2009-05-01', region: 'Шымкент', sex: 'm' });
    expect(res.status).toBe(200);
    expect([res.data.name, res.data.birth_date, res.data.birth_year, res.data.region, res.data.value]).toEqual(['Иванов Иван Петрович', '2009-05-01', 2009, 'Шымкент', '30.00']);
    const [log] = await db().select().from(auditEntry).where(and(eq(auditEntry.action, 'athlete_updated'), eq(auditEntry.objectId, id)));
    expect([log.actorId, log.actorRole, log.category, log.objectLabel, log.subjectId]).toEqual([ch.id, 'gsk_chairman', 'rating', 'Иванов Иван Петрович', id]);
    expect(log.details).toEqual([
      { label: 'ФИО', before: 'Иванов Иван', after: 'Иванов Иван Петрович' },
      { label: 'Дата рождения', before: '12.03.2008', after: '01.05.2009' },
      { label: 'Регион', before: 'Алматы', after: 'Шымкент' },
    ]);
    // Ничего не изменилось — ни строки истории, ни строки журнала действий.
    await patch(ch.id, id, { region: 'Шымкент' });
    expect(await db().select().from(auditEntry).where(and(eq(auditEntry.action, 'athlete_updated'), eq(auditEntry.objectId, id)))).toHaveLength(1);
  });

  it('a bad field is a 400 with the reason; a stranger is a 404', async () => {
    const id = await athlete();
    const ch = await chairman();
    const bad = await patch(ch.id, id, { region: 'Луна' });
    expect([bad.status, bad.data.detail]).toEqual([400, 'Регион — из списка: три города республиканского значения и семнадцать областей']);
    const noCard = await makeUser({ name: 'Без карточки' });
    expect((await patch(ch.id, noCard.id, { name: 'X' })).status).toBe(404);
  });
});
