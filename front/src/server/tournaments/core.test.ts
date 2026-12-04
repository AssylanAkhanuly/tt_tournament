import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsMatch, tournamentsTournament, tournamentsTournamentparticipant, usersRole } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { enroll, play, reload, RATING_TABLES, tournament } from '../testing/rating';
import * as core from './core';
import { cleanPlace, directory, OBLAST_CITIES } from './places';
import { REGIONS } from '../rating/regions';

/* Перенос back/tournaments/tests: test_tournament_create, test_tournament_info, test_places ✳ (29.11.2026). */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable', 'clubs_club', 'clubs_clubtable', 'tournaments_tournamenttemplate']);

const START = '2026-11-20T07:00:00Z';

describe('creating a tournament', () => {
  const create = async (body: Record<string, unknown>, user?: string) =>
    callJson(core.createRoute, { user: user ?? (await makeUser({ isStaff: true })).id, body });

  it('double elimination is a format of its own ✳ 04.12.2026', async () => {
    const r = await create({ name: 'До двух поражений', starts_at: START, format: 'double_elimination' });
    expect(r.status).toBe(201);
    expect((await reload(r.data.id)).format).toBe('double_elimination');
    expect((await create({ name: 'Швейцарка', starts_at: START, format: 'swiss' })).status).toBe(400);
  });

  it('with an end date; without one too', async () => {
    const r = await create({ name: 'Кубок', starts_at: START, ends_at: '2026-11-22', format: 'single_elimination' });
    expect(r.status).toBe(201);
    expect(r.data.ends_at).toBe('2026-11-22');
    expect((await reload(r.data.id)).endsAt).toBe('2026-11-22');
    const one = await create({ name: 'Однодневный', starts_at: START, format: 'single_elimination' });
    expect(one.status).toBe(201);
    expect((await reload(one.data.id)).endsAt).toBeNull();
  });

  it('an end before the start is refused', async () => {
    const r = await create({ name: 'Назад', starts_at: START, ends_at: '2026-11-19', format: 'single_elimination' });
    expect(r.status).toBe(400);
    expect(r.data).toHaveProperty('ends_at');
    expect(await db().select().from(tournamentsTournament).where(eq(tournamentsTournament.name, 'Назад'))).toHaveLength(0);
  });

  it('the ГСК chairman creates; an athlete does not', async () => {
    const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
    const r = await create({ name: 'Кубок ГСК', starts_at: START, format: 'single_elimination' }, chair.id);
    expect(r.status).toBe(201);
    expect((await reload(r.data.id)).createdById).toBe(chair.id);
    expect(r.data.created_by.id).toBe(chair.id);
    const athlete = await makeUser({ roles: ['player'] });
    expect((await create({ name: 'Нельзя', starts_at: START, format: 'single_elimination' }, athlete.id)).status).toBe(403);
    expect((await callJson(core.createRoute, { body: { name: 'Гость' } })).status).toBe(401);
  });
});

describe('tournament info', () => {
  async function world() {
    const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
    const t = await tournament(chair.id, { name: 'Кубок', status: 'open', startsAt: '2026-11-20T05:00:00Z' });
    const edit = (data: unknown, who = chair.id) => callJson(core.updateRoute, { user: who, method: 'PATCH', body: data, params: { pk: t.id } });
    return { chair, t, edit };
  }

  it('the chairman edits the info and it is returned', async () => {
    const { chair, t, edit } = await world();
    const r = await edit({ ends_at: '2026-11-23', city: 'Астана', venue: 'Дворец спорта «Казахстан»', age_min: 12, age_max: 18, format: 'group_playoff', group_size: 5, games_to_win: 4, level: 'top', is_rating: false, description: 'Отбор на чемпионат Азии' });
    expect(r.status).toBe(200);
    // Правящий видит правку сразу; гость — после публикации (publication.ts).
    const d = (await callJson(core.detailRoute, { user: chair.id, params: { pk: t.id } })).data;
    expect([d.ends_at, d.city, d.region, d.venue]).toEqual(['2026-11-23', 'Астана', 'Астана', 'Дворец спорта «Казахстан»']);
    expect((await callJson(core.detailRoute, { params: { pk: t.id } })).data.city).not.toBe('Астана');
    expect([d.age_min, d.age_max]).toEqual([12, 18]);
    expect([d.format, d.group_size, d.games_to_win, d.level, d.is_rating]).toEqual(['group_playoff', 5, 4, 'top', false]);
    expect(d.description).toBe('Отбор на чемпионат Азии');
  });

  it('age without bounds and with one bound', async () => {
    const { t, edit } = await world();
    expect((await edit({ age_min: null, age_max: null })).status).toBe(200);
    expect((await edit({ age_min: 40, age_max: null })).status).toBe(200);
    const row = await reload(t.id);
    expect([row.ageMin, row.ageMax]).toEqual([40, null]);
  });

  it('an end before the start is refused, also against a new start in the same request', async () => {
    const { t, edit } = await world();
    expect((await edit({ ends_at: '2026-11-19' })).status).toBe(400);
    expect((await reload(t.id)).endsAt).toBeNull();
    expect((await edit({ ends_at: '2026-11-20' })).status).toBe(200);
    expect((await edit({ starts_at: '2026-11-25T10:00:00+05:00', ends_at: '2026-11-23' })).status).toBe(400);
  });

  it('age from > to, out-of-range age and games to win are refused', async () => {
    const { t, edit } = await world();
    expect((await edit({ age_min: 18, age_max: 12 })).status).toBe(400);
    const row = await reload(t.id);
    expect([row.ageMin, row.ageMax]).toEqual([null, null]);
    expect((await edit({ age_min: 0 })).status).toBe(400);
    expect((await edit({ age_max: 120 })).status).toBe(400);
    expect((await edit({ games_to_win: 1 })).status).toBe(400);
    expect((await edit({ games_to_win: 6 })).status).toBe(400);
    expect((await edit({ games_to_win: 5 })).status).toBe(200);
  });

  it('the format does not change after the start', async () => {
    const { t, edit } = await world();
    await db().update(tournamentsTournament).set({ status: 'in_progress' }).where(eq(tournamentsTournament.id, t.id));
    await play(t.id, t.createdById, t.createdById);
    expect((await edit({ format: 'group_playoff' })).status).toBe(400);
    expect((await reload(t.id)).format).toBe('single_elimination');
    expect((await edit({ city: 'Алматы' })).status).toBe(200);
  });

  it('a referee and an athlete cannot edit; the chief referee of this tournament can', async () => {
    const { t, edit } = await world();
    for (const kind of ['referee', 'player']) {
      const who = await makeUser({ roles: [kind] });
      expect((await edit({ city: 'Алматы' }, who.id)).status).toBe(403);
    }
    expect((await reload(t.id)).city).toBe('');
    const chief = await makeUser();
    await grant(chief.id, 'chief_referee', 'tournament', t.id);
    expect((await edit({ city: 'Алматы' }, chief.id)).status).toBe(200);
  });
});

describe('places', () => {
  it('the directory covers every region in order; a city appears once', () => {
    expect(directory().map((p) => p.region)).toEqual(REGIONS);
    const all = Object.values(OBLAST_CITIES).flat();
    expect(new Set(all).size).toBe(all.length);
  });

  it.each([
    ['Павлодарская область', 'Экибастуз', ['Павлодарская область', 'Экибастуз']],
    ['', 'Экибастуз', ['Павлодарская область', 'Экибастуз']],
    ['Астана', '', ['Астана', 'Астана']],
    ['', 'Астана', ['Астана', 'Астана']],
    ['Павлодарская область', '', ['Павлодарская область', '']],
    ['', '', ['', '']],
  ])('a valid pair %s / %s', (region, city, expected) => expect(cleanPlace(region, city)).toEqual(expected));

  it.each([['Павлодарская область', 'Караганда'], ['', 'Москва'], ['Нет такой', '']])('an invalid pair %s / %s', (region, city) =>
    expect(cleanPlace(region, city)).toBeNull());

  it('editing keeps region and city; a city of another region is refused; an old string does not block other edits', async () => {
    const chair = await makeUser({ roles: ['gsk_chairman'] });
    const t = await tournament(chair.id, { status: 'open', city: 'Старая строка', region: '' });
    const edit = (data: unknown) => callJson(core.updateRoute, { user: chair.id, method: 'PATCH', body: data, params: { pk: t.id } });
    expect((await edit({ venue: 'Зал' })).status).toBe(200);
    expect((await edit({ region: 'Павлодарская область', city: 'Караганда' })).status).toBe(400);
    expect((await edit({ city: 'Экибастуз' })).data.region).toBe('Павлодарская область');
    expect((await edit({ region: '', city: '' })).data.city).toBe('');
    const open = await callJson(core.placesRoute as never);
    expect(open.status).toBe(200);
    expect(open.data[0]).toEqual({ region: 'Астана', cities: [] });
  });
});

describe('deleting a tournament', () => {
  it('takes its participants, matches and tournament roles with it (Django on_delete rules in the database)', async () => {
    const owner = await makeUser({ isStaff: true });
    const a = await makeUser();
    const b = await makeUser();
    const t = await tournament(owner.id);
    await enroll(t.id, a.id);
    await enroll(t.id, b.id);
    await play(t.id, a.id, b.id);
    await grant(a.id, 'referee', 'tournament', t.id);
    const r = await callJson(core.deleteRoute, { user: owner.id, method: 'DELETE', params: { pk: t.id } });
    expect(r.status).toBe(204);
    expect(await db().select().from(tournamentsTournamentparticipant).where(eq(tournamentsTournamentparticipant.tournamentId, t.id))).toHaveLength(0);
    expect(await db().select().from(tournamentsMatch).where(eq(tournamentsMatch.tournamentId, t.id))).toHaveLength(0);
    expect(await db().select().from(usersRole).where(eq(usersRole.scopeId, t.id))).toHaveLength(0);
    const other = await makeUser();
    const t2 = await tournament(owner.id);
    expect((await callJson(core.deleteRoute, { user: other.id, method: 'DELETE', params: { pk: t2.id } })).status).toBe(403);
  });
});
