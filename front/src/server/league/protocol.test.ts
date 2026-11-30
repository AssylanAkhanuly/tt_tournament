import { and, asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import {
  auditEntry, leagueLeaguetour as tours, leagueTeammatch as teamMatches, leagueTeammember as members, ratingRatingentry as entries,
  ratingRatingprofile as profiles,
} from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { as, club, LEAGUE_TABLES } from '../testing/league';
import * as protocol from './protocol';
import * as r from './routes';

/* Протокол тура Лиги ✳ (30.11.2026, LEAGUE.md «Протокол тура»; TZ §4.10 «Судейство и протокол»): главный
   судья тура назначается федерацией, вносит счёт, закрывает протокол, когда сыграно всё; сутки правит только
   он; потом тур завершён и личные встречи идут в личный рейтинг (C = 1,00, ЕЛНТ — Положение п. 13). */

withTestDatabase([...LEAGUE_TABLES, 'audit_entry', 'rating_ratingentry', 'rating_ratingparams']);

const HOUR = 3600_000;

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const chairman = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const chief = await makeUser({ name: 'Главный судья', roles: ['referee'] });
  const otherReferee = await makeUser({ name: 'Другой судья', roles: ['referee'] });
  const own = await club('Клуб');
  const api = as(chairman.id);
  const season = (await api.post(r.seasonCreateRoute, { year: 2026, name: 'Сезон 2026' })).data.id as string;
  const division = (await api.post(r.divisionCreateRoute, { season_id: season, gender: 'm', name: 'Суперлига', level: 1 })).data.id as string;
  const teams: string[] = [];
  const players: string[] = [];
  for (const name of ['А', 'Б']) {
    const team = (await api.post(r.divisionTeamsRoute, { club_id: own.id, name }, division)).data.id as string;
    teams.push(team);
    for (let i = 1; i <= 3; i++) {
      const p = await makeUser({ name: `Игрок ${name}${i}` });
      players.push(p.id);
      expect((await api.post(r.teamMembersRoute, { user_id: p.id }, team)).status).toBe(201);
    }
  }
  const tour = (await api.post(r.divisionToursRoute, { number: 1, city: 'Астана', starts_on: '2026-12-05' }, division)).data.id as string;
  const [match] = await db().select().from(teamMatches).where(eq(teamMatches.tourId, tour));
  return { api, chairman, chief, otherReferee, chiefApi: as(chief.id), season, division, teams, players, tour, match: String(match.id) };
}
beforeEach(async () => { w = await makeWorld(); });

const lineup = async (team: string) => (await db().select().from(members).where(eq(members.teamId, team)).orderBy(asc(members.id))).map((m) => m.userId);
const result = async (api: ReturnType<typeof as>, rubbers: [number, number][] = [[3, 1], [1, 3], [3, 0], [3, 2]]) =>
  api.post(r.matchResultRoute, { lineup_a: await lineup(w.teams[0]), lineup_b: await lineup(w.teams[1]), rubbers }, w.match);
const tourRow = async () => (await db().select().from(tours).where(eq(tours.id, w.tour)))[0];
const assign = (userId: string | null, api = w.api) => api.post(r.tourChiefRoute, { user_id: userId }, w.tour);

describe('chief referee of a tour', () => {
  it('the federation assigns a referee who does not play in the season', async () => {
    const player = w.players[0];
    expect((await assign(player)).status).toBe(400);
    const notReferee = await makeUser({ name: 'Не судья' });
    expect((await assign(notReferee.id)).status).toBe(400);
    expect((await assign(w.chief.id, w.chiefApi)).status).toBe(403);
    const res = await assign(w.chief.id);
    expect([res.status, res.data.chief?.name]).toEqual([200, 'Главный судья']);
    const log = await db().select().from(auditEntry).where(eq(auditEntry.action, 'league_tour_chief_set'));
    expect(log.map((e) => e.subjectId)).toEqual([w.chief.id]);
    const candidates = (await w.api.get(r.tourChiefCandidatesRoute, w.tour)).data.map((u: { name: string }) => u.name);
    expect(candidates).toEqual(['Главный судья', 'Другой судья']);
  });

  it('the chief of the tour enters scores; another referee cannot', async () => {
    await assign(w.chief.id);
    expect((await result(as(w.otherReferee.id))).status).toBe(403);
    const res = await result(w.chiefApi);
    expect([res.status, res.data.rubbers_a, res.data.rubbers_b, res.data.status]).toEqual([200, 3, 1, 'finished']);
  });
});

describe('tour protocol', () => {
  it('only the chief closes, and only a played tour', async () => {
    await assign(w.chief.id);
    const early = await w.chiefApi.post(r.tourProtocolCloseRoute, {}, w.tour);
    expect([early.status, early.data.detail]).toEqual([400, 'Не все встречи тура сыграны.']);
    await result(w.api);
    expect((await w.api.post(r.tourProtocolCloseRoute, {}, w.tour)).status).toBe(403);
    const closed = await w.chiefApi.post(r.tourProtocolCloseRoute, {}, w.tour);
    expect([closed.status, closed.data.state, closed.data.closed_by]).toEqual([200, 'closed', 'Главный судья']);
    expect((await db().select().from(auditEntry).where(eq(auditEntry.action, 'league_tour_protocol_closed'))).length).toBe(1);
  });

  it('after closing only the chief corrects, and nobody reassigns the chief', async () => {
    await assign(w.chief.id);
    await result(w.api);
    await w.chiefApi.post(r.tourProtocolCloseRoute, {}, w.tour);
    const staff = await result(w.api, [[3, 0], [3, 0], [3, 0]]);
    expect([staff.status, staff.data.detail]).toEqual([403, 'Протокол тура закрыт — счёт правит главный судья тура.']);
    expect((await result(w.chiefApi, [[3, 0], [3, 0], [3, 0]])).status).toBe(200);
    expect((await assign(w.otherReferee.id)).status).toBe(400);
  });

  it('a day after closing the tour is final and its rubbers go to the personal rating', async () => {
    await assign(w.chief.id);
    await result(w.api);
    await w.chiefApi.post(r.tourProtocolCloseRoute, {}, w.tour);
    const closedAt = Date.parse((await tourRow()).protocolClosedAt!);
    expect(await db().transaction((tx) => protocol.settle(tx, w.tour, new Date(closedAt + 23 * HOUR)))).toBe(false);
    expect(await db().transaction((tx) => protocol.settle(tx, w.tour, new Date(closedAt + 25 * HOUR)))).toBe(true);
    expect(await db().transaction((tx) => protocol.settle(tx, w.tour, new Date(closedAt + 26 * HOUR)))).toBe(false);
    expect(Date.parse((await tourRow()).finalizedAt!)).toBe(closedAt + 24 * HOUR);

    // Четыре личные встречи — восемь строк журнала: A1–X1, B2–Y2, C3–Z3, A1–Y2.
    const rows = await db().select().from(entries).where(eq(entries.kind, 'match')).orderBy(asc(entries.id));
    expect(rows).toHaveLength(8);
    expect(rows.every((e) => e.reason === 'Евразийская лига · Суперлига · Тур 1' && e.occurredAt === '2026-12-05' && e.c === '1.00' && e.p === '1.00')).toBe(true);
    const [a1, , , x1, y2] = w.players;
    const [card] = await db().select().from(profiles).where(eq(profiles.userId, a1));
    expect(rows.filter((e) => e.profileId === card.id).map((e) => [e.opponentId, e.score, e.won])).toEqual([[x1, '3:1', true], [y2, '3:2', true]]);
    expect([card.matchesPlayed, card.wins, card.losses]).toEqual([2, 2, 0]);
    // Карточки не было — заведена со стартом 1,00 (п. 11), две победы его подняли.
    expect(Number(card.value)).toBeGreaterThan(1);

    // Тур завершён — счёт не меняет никто.
    const late = await result(w.chiefApi, [[3, 0], [3, 0], [3, 0]]);
    expect([late.status, late.data.detail]).toEqual([400, 'Тур завершён — счёт не меняется.']);
  });

  it('a no-show gives no rating matches; settle_protocols finishes due tours', async () => {
    await assign(w.chief.id);
    expect((await w.chiefApi.post(r.matchNoShowRoute, { absent: 'b' }, w.match)).status).toBe(200);
    await w.chiefApi.post(r.tourProtocolCloseRoute, {}, w.tour);
    const closedAt = Date.parse((await tourRow()).protocolClosedAt!);
    expect(await db().transaction((tx) => protocol.settleDue(tx, new Date(closedAt + HOUR)))).toBe(0);
    expect(await db().transaction((tx) => protocol.settleDue(tx, new Date(closedAt + 25 * HOUR)))).toBe(1);
    expect(await db().select().from(entries).where(and(eq(entries.kind, 'match')))).toEqual([]);
  });

  it('the tour view tells who may score and close', async () => {
    await assign(w.chief.id);
    const asChief = (await w.chiefApi.get(r.tourRoute, w.tour)).data.protocol;
    expect([asChief.state, asChief.can_score, asChief.can_close, asChief.can_assign]).toEqual(['playing', true, false, false]);
    await result(w.api);
    expect((await w.chiefApi.get(r.tourRoute, w.tour)).data.protocol.can_close).toBe(true);
    const asStaff = (await w.api.get(r.tourRoute, w.tour)).data.protocol;
    expect([asStaff.state, asStaff.can_score, asStaff.can_close, asStaff.can_assign, asStaff.chief.name]).toEqual(['played', true, false, true, 'Главный судья']);
    const chiefTours = (await w.chiefApi.get(r.myRoute)).data.chief_tours;
    expect(chiefTours.map((t: { id: string; state: string }) => [t.id, t.state])).toEqual([[w.tour, 'played']]);
  });
});
