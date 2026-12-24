import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { nationalNationalteammember as members, ratingRatingprofile as profiles, usersRole } from '../db/schema';
import { getOrCreateProfile } from '../rating/services';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { enroll, player, RATING_TABLES, tournament } from '../testing/rating';
import { ageOn, nationalTeams } from './teams';

/* Сборные на сайте ✳ (03.12.2026, teams.ts; SITE.md): по возрастным группам, пол и рейтинг из карточки,
   достижения — призовые места опубликованных завершённых турниров, тренерский состав без врачей и психологов. */

withTestDatabase([...RATING_TABLES, 'tournaments_publication', 'national_nationalteammember']);

const TODAY = '2026-12-10';

async function athlete(name: string, sex: string, value: string, group: string, squad = 'main', extra: Partial<typeof profiles.$inferInsert> = {}) {
  const u = await player(name);
  await getOrCreateProfile(db(), u.id, { sex, region: extra.region ?? 'Астана', birthYear: extra.birthYear ?? 2005 });
  await db().update(profiles).set({ value, status: 'active', ...extra }).where(eq(profiles.userId, u.id));
  await db().insert(members).values({ id: randomUUID(), userId: u.id, squad, ageGroup: group, addedAt: new Date().toISOString(), avatar: '', figure: '', personalCoachId: null, addedById: null });
  return u;
}

describe('national teams on the site', () => {
  it('age: full years by birth date, else by year', () => {
    expect(ageOn(TODAY, '2008-12-11', 2008)).toBe(17);
    expect(ageOn(TODAY, '2008-12-10', 2008)).toBe(18);
    expect(ageOn(TODAY, null, 2010)).toBe(16);
    expect(ageOn(TODAY, null, null)).toBeNull();
  });

  it('groups by age group and sex, main squad first, by rating; list place within own sex', async () => {
    await athlete('Ахметов Ерлан', 'm', '40.00', 'adult', 'extended');
    await athlete('Иванов Пётр', 'm', '30.00', 'adult');
    await athlete('Сериккызы Айгерим', 'f', '35.00', 'adult', 'main', { region: 'Шымкент', birthDate: '2000-05-01', birthYear: 2000 });
    await athlete('Ким Юный', 'm', '20.00', 'cadet', 'main', { birthYear: 2012 });
    // Не член сборной, но выше в листе — сдвигает место Иванова.
    const u = await player('Лидеров Лидер');
    await getOrCreateProfile(db(), u.id, { sex: 'm', region: 'Алматы', birthYear: 1999 });
    await db().update(profiles).set({ value: '50.00', status: 'active' }).where(eq(profiles.userId, u.id));

    const teams = await nationalTeams(db(), 'main', TODAY);
    expect(teams.map((t) => t.key)).toEqual(['adult', 'junior', 'cadet']);
    const [adult, junior, cadet] = teams;
    expect(adult.men.map((a) => [a.name, a.squad, a.rating, a.listPlace])).toEqual([
      ['ИВАНОВ Пётр', 'main', 30, 3],
      ['АХМЕТОВ Ерлан', 'extended', 40, 2],
    ]);
    expect(adult.women).toHaveLength(1);
    expect(adult.women[0]).toMatchObject({ name: 'СЕРИККЫЗЫ Айгерим', age: 26, region: 'Шымкент', listPlace: 1 });
    expect(junior.men.concat(junior.women)).toEqual([]);
    expect(cadet.men.map((a) => [a.name, a.age])).toEqual([['КИМ Юный', 14]]);
  });

  it('achievements: podiums of finished published tournaments only, latest first', async () => {
    const a = await athlete('Иванов Пётр', 'm', '30.00', 'adult');
    const owner = await player('Организатор');
    const t1 = await tournament(owner.id, { name: 'Кубок РК', status: 'finished', startsAt: '2026-10-01T05:00:00Z' });
    const t2 = await tournament(owner.id, { name: 'Чемпионат РК', status: 'finished', startsAt: '2026-11-01T05:00:00Z' });
    const t3 = await tournament(owner.id, { name: 'Пятое место', status: 'finished', startsAt: '2026-11-05T05:00:00Z' });
    const t4 = await tournament(owner.id, { name: 'Черновик', status: 'finished', startsAt: '2026-11-10T05:00:00Z' }, { draft: true });
    await enroll(t1.id, a.id, 2);
    await enroll(t2.id, a.id, 1);
    await enroll(t3.id, a.id, 5);
    await enroll(t4.id, a.id, 1);
    const [adult] = await nationalTeams(db(), 'main', TODAY);
    expect(adult.men[0].achievements.map((x) => [x.place, x.tournament, x.year])).toEqual([[1, 'Чемпионат РК', 2026], [2, 'Кубок РК', 2026]]);
  });

  it('coaching staff: head coach and consultant everywhere, team coach in their group; doctors are not published', async () => {
    await makeUser({ name: 'Главный Тренер', roles: ['national_head_coach'] });
    await makeUser({ name: 'Врач Сборной', roles: ['national_doctor'] });
    const coach = await makeUser({ name: 'Тренер Юниоров' });
    await grant(coach.id, 'national_team_coach');
    await db().update(usersRole).set({ ageGroup: 'junior' }).where(eq(usersRole.userId, coach.id));
    const teams = await nationalTeams(db(), 'main', TODAY);
    expect(teams.map((t) => t.coaches.map((c) => [c.name, c.role]))).toEqual([
      [['Главный Тренер', 'Главный тренер']],
      [['Главный Тренер', 'Главный тренер'], ['Тренер Юниоров', 'Тренер сборной']],
      [['Главный Тренер', 'Главный тренер']],
    ]);
  });
});
