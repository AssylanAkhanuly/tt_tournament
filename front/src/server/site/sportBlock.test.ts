import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { nationalNationalteammember as members, ratingRatingprofile as profiles, siteEvent, tournamentsTournament as tournaments } from '../db/schema';
import { getOrCreateProfile } from '../rating/services';
import { withTestDatabase } from '../testing/db';
import { RATING_TABLES, player, tournament } from '../testing/rating';
import { sportBlock } from './sportBlock';

/* Главная сайта: что попадает в «Ближайшие», «Завершённые», лидеров рейтинга и цифры (SITE.md). */

withTestDatabase([...RATING_TABLES, 'tournaments_publication', 'site_event', 'site_tournament_category', 'national_nationalteammember']);

const TODAY = '2026-12-10';

async function athlete(name: string, sex: string, value: string, extra: Partial<typeof profiles.$inferInsert> = {}) {
  const u = await player(name);
  await getOrCreateProfile(db(), u.id, { sex, region: extra.region ?? 'Астана', birthYear: 2000 });
  await db().update(profiles).set({ value, status: 'active', ...extra }).where(eq(profiles.userId, u.id));
  return u;
}

describe('landing sport block', () => {
  it('upcoming: not finished and not over yet, soonest first; recent: finished, latest first', async () => {
    const owner = await player('Организатор');
    await tournament(owner.id, { name: 'Прошлый открытый', status: 'open', startsAt: '2026-12-01T05:00:00Z', endsAt: '2026-12-02' });
    await tournament(owner.id, { name: 'Идёт сейчас', status: 'in_progress', startsAt: '2026-12-09T05:00:00Z', endsAt: '2026-12-11' });
    await tournament(owner.id, { name: 'Кубок', status: 'open', startsAt: '2026-12-20T05:00:00Z', endsAt: null });
    await tournament(owner.id, { name: 'Чемпионат', status: 'open', startsAt: '2026-12-15T05:00:00Z', endsAt: '2026-12-17' });
    await tournament(owner.id, { name: 'Осенний', status: 'finished', startsAt: '2026-10-01T05:00:00Z' });
    await tournament(owner.id, { name: 'Ноябрьский', status: 'finished', startsAt: '2026-11-01T05:00:00Z' });
    const d = await sportBlock(TODAY);
    expect(d.upcoming.map((t) => t.name)).toEqual(['Идёт сейчас', 'Чемпионат', 'Кубок']);
    expect(d.upcoming[1]).toMatchObject({ startsOn: '2026-12-15', endsOn: '2026-12-17' });
    expect(d.recent.map((t) => t.name)).toEqual(['Ноябрьский', 'Осенний']);
    // Без сыгранных встреч победителя нет — карточка «Последние результаты» показывает только название.
    expect(d.recent.map((t) => t.champion)).toEqual([null, null]);
  });

  it('drafts are not shown; an unpublished edit is not shown either', async () => {
    const owner = await player('Организатор');
    await tournament(owner.id, { name: 'Черновик', status: 'open', startsAt: '2026-12-15T05:00:00Z' }, { draft: true });
    const t = await tournament(owner.id, { name: 'Кубок', status: 'open', startsAt: '2026-12-20T05:00:00Z' });
    await db().update(tournaments).set({ name: 'Кубок (правка)' }).where(eq(tournaments.id, t.id));
    const d = await sportBlock(TODAY);
    expect(d.upcoming.map((x) => x.name)).toEqual(['Кубок']);
  });

  it('leaders: by sex, highest first, without removed or inactive; names as on the list', async () => {
    await athlete('Ахметов Ерлан Серикович', 'm', '30.50', { region: 'Алматы' });
    await athlete('Иванов Пётр', 'm', '41.25');
    await athlete('Удалённый Игрок', 'm', '99.00', { removedAt: new Date().toISOString() });
    await athlete('Неактивный Игрок', 'm', '98.00', { status: 'inactive' });
    await athlete('Сериккызы Айгерим', 'f', '25.00', { region: 'Шымкент' });
    const d = await sportBlock(TODAY);
    expect(d.leaders.men.map((l) => [l.name, l.value])).toEqual([['ИВАНОВ Пётр', 41.25], ['АХМЕТОВ Ерлан Серикович', 30.5]]);
    expect(d.leaders.women.map((l) => l.name)).toEqual(['СЕРИККЫЗЫ Айгерим']);
  });

  it('sport events: nearest calendar rows of both kinds; international: upcoming site events; squads: main adult squad', async () => {
    const owner = await player('Организатор');
    await tournament(owner.id, { name: 'Кубок РК', status: 'open', startsAt: '2026-12-15T05:00:00Z' });
    await tournament(owner.id, { name: 'Прошедший', status: 'finished', startsAt: '2026-11-15T05:00:00Z' });
    const ev = (title: string, startsOn: string, category = 'international', isPublished = true) =>
      db().insert(siteEvent).values({ id: randomUUID(), title, startsOn, category, isPublished });
    await ev('WTT Doha', '2026-12-20');
    await ev('УТС', '2026-12-12', 'camp');
    await ev('Черновик WTT', '2026-12-13', 'international', false);
    const m = await athlete('Иванов Пётр', 'm', '41.25');
    const f = await athlete('Сериккызы Айгерим', 'f', '25.00');
    await db().insert(members).values([
      { id: randomUUID(), userId: m.id, squad: 'main', ageGroup: 'adult', addedAt: new Date().toISOString(), avatar: '', figure: 'national/figures/m.webp', personalCoachId: null, addedById: null },
      { id: randomUUID(), userId: f.id, squad: 'extended', ageGroup: 'adult', addedAt: new Date().toISOString(), avatar: '', figure: '', personalCoachId: null, addedById: null },
    ]);
    const d = await sportBlock(TODAY);
    expect(d.events.map((e) => e.title)).toEqual(['УТС', 'Кубок РК', 'WTT Doha']);
    expect(d.international.map((e) => e.title)).toEqual(['WTT Doha']);
    expect(d.upcoming[0].siteCategory).toBe('cup');
    expect(d.squads).toEqual({ men: { count: 1, cover: { name: 'ИВАНОВ Пётр', photo: '/media/national/figures/m.webp', cutout: true } }, women: { count: 0, cover: null }, year: 2026 });
  });
});
