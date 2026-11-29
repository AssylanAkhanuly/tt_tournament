import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingprofile, tournamentsTournamentparticipant as parts, usersRole, usersUser } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { enroll, RATING_TABLES, tournament } from '../testing/rating';
import * as r from './roster';

/* Перенос back/tournaments/tests: test_roster, test_referees ✳ (29.11.2026) — состав турнира вручную. */

withTestDatabase(RATING_TABLES);

let world: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const t = await tournament(chair.id, { name: 'Кубок', status: 'open' });
  const player = await makeUser({ name: 'Ахметов Ерлан' });
  const already = await makeUser({ name: 'Ахметова Айгуль' });
  await enroll(t.id, already.id);
  const referee = await makeUser({ name: 'Судьин Сергей', email: 'sudya@fnt.kz' });
  return { chair, t, player, already, referee };
}
beforeEach(async () => { world = await makeWorld(); });

const names = (data: { name: string }[]) => data.map((x) => x.name);
const candidates = (query: string, user = world.chair.id) =>
  callJson(r.candidatesRoute, { user, params: { pk: world.t.id }, url: `http://test/x/?${query}` });
const addPlayer = (userId: string, as = world.chair.id) => callJson(r.participantAddRoute, { user: as, body: { user_id: userId }, params: { pk: world.t.id } });
const addReferee = (userId: string, position: string, tid = world.t.id, as = world.chair.id) =>
  callJson(r.refereeAddRoute, { user: as, body: { user_id: userId, position }, params: { pk: tid } });
const refereeList = async (tid = world.t.id) => (await callJson(r.refereesRoute, { user: world.chair.id, params: { pk: tid } })).data;

describe('roster', () => {
  it('player candidates exclude those already added and follow the search', async () => {
    const res = await candidates(`role=player&q=${encodeURIComponent('Ахмет')}`);
    expect(res.status).toBe(200);
    expect(names(res.data)).toEqual(['Ахметов Ерлан']);
  });

  it('a referee is found by email', async () => {
    expect(names((await candidates('role=referee&q=sudya@')).data)).toEqual(['Судьин Сергей']);
  });

  it('adds a player; a duplicate is refused and they leave the candidates', async () => {
    expect((await addPlayer(world.player.id)).status).toBe(201);
    expect(await db().select().from(parts).where(and(eq(parts.tournamentId, world.t.id), eq(parts.userId, world.player.id)))).toHaveLength(1);
    expect((await addPlayer(world.player.id)).status).toBe(400);
    expect(names((await candidates('role=player')).data)).not.toContain('Ахметов Ерлан');
  });

  it('no player into a finished tournament', async () => {
    const t = await tournament(world.chair.id, { status: 'finished' });
    expect((await callJson(r.participantAddRoute, { user: world.chair.id, body: { user_id: world.player.id }, params: { pk: t.id } })).status).toBe(400);
  });

  it('a table referee appears in the referee list with a tournament-scoped role', async () => {
    expect((await addReferee(world.referee.id, 'referee')).status).toBe(201);
    expect((await refereeList()).map((x: { name: string; position: string; position_label: string }) => [x.name, x.position, x.position_label]))
      .toEqual([['Судьин Сергей', 'referee', 'Судья']]);
    const [role] = await db().select().from(usersRole).where(eq(usersRole.userId, world.referee.id));
    expect([role.kind, role.scope, role.scopeId]).toEqual(['referee', 'tournament', world.t.id]);
  });

  it('one position per person in a tournament', async () => {
    expect((await addReferee(world.referee.id, 'referee')).status).toBe(201);
    expect((await addReferee(world.referee.id, 'chief_secretary')).status).toBe(400);
    expect(names((await candidates('role=referee')).data)).not.toContain('Судьин Сергей');
  });

  it('chief, deputy and secretary — one each; table referees — any number; listed by seniority', async () => {
    const people = await Promise.all([0, 1, 2, 3, 4, 5].map((n) => makeUser({ name: `Судья ${n}` })));
    for (const [position, a, b] of [['chief_referee', 0, 1], ['deputy_chief_referee', 2, 3], ['chief_secretary', 4, 5]] as const) {
      expect((await addReferee(people[a].id, position)).status).toBe(201);
      expect((await addReferee(people[b].id, position)).status).toBe(400);
    }
    for (let n = 0; n < 3; n++) expect((await addReferee((await makeUser({ name: `Стол ${n}` })).id, 'referee')).status).toBe(201);
    expect((await refereeList()).map((x: { position: string }) => x.position)).toEqual(['chief_referee', 'deputy_chief_referee', 'chief_secretary', 'referee', 'referee', 'referee']);
  });

  it('a foreign position is not accepted', async () => {
    expect((await addReferee(world.referee.id, 'gsk_chairman')).status).toBe(400);
  });

  it('without the role the roster is closed', async () => {
    const p = world.player.id;
    expect((await candidates('role=player', p)).status).toBe(403);
    expect((await addPlayer(p, p)).status).toBe(403);
    expect((await addReferee(world.referee.id, 'referee', world.t.id, p)).status).toBe(403);
    expect((await callJson(r.participantsRoute, { user: p, params: { pk: world.t.id } })).status).toBe(403);
  });

  it('the referee card, other tournaments, and changing position', async () => {
    const other = await tournament(world.chair.id, { name: 'Другой кубок', status: 'open' });
    expect((await addReferee(world.referee.id, 'referee')).status).toBe(201);
    expect((await addReferee(world.referee.id, 'chief_secretary', other.id)).status).toBe(201);
    const ctx = { pk: world.t.id, userId: world.referee.id };
    const card = await callJson(r.refereeCardRoute, { user: world.chair.id, params: ctx });
    expect([card.data.name, card.data.email, card.data.position]).toEqual(['Судьин Сергей', 'sudya@fnt.kz', 'referee']);
    expect(card.data.tournaments.map((x: { name: string; position: string }) => [x.name, x.position])).toEqual([['Другой кубок', 'chief_secretary']]);
    expect((await callJson(r.refereePatchRoute, { user: world.chair.id, method: 'PATCH', body: { position: 'chief_referee' }, params: ctx })).status).toBe(200);
    const [role] = await db().select().from(usersRole).where(and(eq(usersRole.userId, world.referee.id), eq(usersRole.scopeId, world.t.id)));
    expect(role.kind).toBe('chief_referee');
  });

  it('changing to a taken position is refused; to the same — ok', async () => {
    const chief = await makeUser({ name: 'Главный' });
    expect((await addReferee(chief.id, 'chief_referee')).status).toBe(201);
    expect((await addReferee(world.referee.id, 'referee')).status).toBe(201);
    const patch = (userId: string, position: string) =>
      callJson(r.refereePatchRoute, { user: world.chair.id, method: 'PATCH', body: { position }, params: { pk: world.t.id, userId } });
    expect((await patch(world.referee.id, 'chief_referee')).status).toBe(400);
    expect((await patch(chief.id, 'chief_referee')).status).toBe(200);
  });

  it('not a referee of the tournament — 404; others cannot read or edit', async () => {
    expect((await callJson(r.refereeCardRoute, { user: world.chair.id, params: { pk: world.t.id, userId: world.player.id } })).status).toBe(404);
    expect((await addReferee(world.referee.id, 'referee')).status).toBe(201);
    const ctx = { pk: world.t.id, userId: world.referee.id };
    expect((await callJson(r.refereeCardRoute, { user: world.player.id, params: ctx })).status).toBe(403);
    expect((await callJson(r.refereePatchRoute, { user: world.player.id, method: 'PATCH', body: { position: 'chief_referee' }, params: ctx })).status).toBe(403);
    expect((await callJson(r.refereeRemoveRoute, { user: world.player.id, method: 'DELETE', params: ctx })).status).toBe(403);
  });

  it('removing a referee from the tournament keeps their other tournaments', async () => {
    const other = await tournament(world.chair.id, { name: 'Другой', status: 'open' });
    expect((await addReferee(world.referee.id, 'chief_referee')).status).toBe(201);
    expect((await addReferee(world.referee.id, 'referee', other.id)).status).toBe(201);
    expect((await callJson(r.refereeRemoveRoute, { user: world.chair.id, method: 'DELETE', params: { pk: world.t.id, userId: world.referee.id } })).status).toBe(204);
    expect(await refereeList()).toEqual([]);
    expect(await db().select().from(usersRole).where(and(eq(usersRole.userId, world.referee.id), eq(usersRole.scopeId, other.id)))).toHaveLength(1);
    expect((await addReferee((await makeUser({ name: 'Новый главный' })).id, 'chief_referee')).status).toBe(201);
  });

  it('participants carry the rating card region, sex and year', async () => {
    await db().insert(ratingRatingprofile).values({
      userId: world.already.id, value: '61.25', origin: 'new', startValue: '1.00', matchesPlayed: 0, wins: 0, losses: 0, noShows: 0,
      status: 'no_matches', sex: 'f', birthYear: 2004, region: 'Алматы', updatedAt: new Date().toISOString(), ittfPosition: null, lastMatchAt: null, birthDate: null, removedAt: null,
    });
    const first = (await callJson(r.participantsRoute, { user: world.chair.id, params: { pk: world.t.id } })).data[0];
    expect(first.profile).toEqual({ region: 'Алматы', sex: 'f', birth_year: 2004 });
    expect(first.user.rating).toBe('61.25');
    await enroll(world.t.id, world.player.id);
    const rows = (await callJson(r.participantsRoute, { user: world.chair.id, params: { pk: world.t.id } })).data;
    expect(rows.find((p: { user: { name: string } }) => p.user.name === 'Ахметов Ерлан').profile).toBeNull();
  });
});

describe('tournament referees', () => {
  it('only referees of this tournament with a referee role', async () => {
    const author = world.chair;
    const t = await tournament(author.id, { status: 'open' });
    const other = await tournament(author.id, { status: 'open' });
    const mine = await makeUser({ name: 'Судья Турнира' });
    const theirs = await makeUser({ name: 'Судья Чужого' });
    const noScope = await makeUser({ name: 'Судья Вообще', roles: ['referee'] });
    const player = await makeUser({ name: 'Игрок Турнира' });
    await grant(mine.id, 'referee', 'tournament', t.id);
    await grant(theirs.id, 'referee', 'tournament', other.id);
    await grant(player.id, 'player', 'tournament', t.id);
    void noScope;
    expect(names(await refereeList(t.id))).toEqual(['Судья Турнира']);
    expect((await callJson(r.refereesRoute, { params: { pk: t.id } })).status).toBe(401);
  });

  it('the chief referee of the tournament sees the roster (brigade reads)', async () => {
    const chief = await makeUser();
    await grant(chief.id, 'chief_referee', 'tournament', world.t.id);
    expect((await callJson(r.participantsRoute, { user: chief.id, params: { pk: world.t.id } })).status).toBe(200);
    expect((await callJson(r.refereesRoute, { user: chief.id, params: { pk: world.t.id } })).status).toBe(200);
  });

  it('a referee profile: positions by tournament, for the federation and the referee', async () => {
    expect((await addReferee(world.referee.id, 'chief_referee')).status).toBe(201);
    const own = await callJson(r.refereeProfileRoute, { user: world.referee.id, params: { userId: world.referee.id } });
    expect(own.status).toBe(200);
    expect([own.data.tournaments, own.data.as_chief, own.data.is_referee]).toEqual([1, 1, true]);
    expect((await callJson(r.refereeProfileRoute, { user: world.player.id, params: { userId: world.referee.id } })).status).toBe(403);
    void usersUser;
  });
});
