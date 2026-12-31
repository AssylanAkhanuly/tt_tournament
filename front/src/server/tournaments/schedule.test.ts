import { and, asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsGroupmatch as groupMatches, tournamentsTournamentgroup as groups, usersRole, usersUser } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { enroll, RATING_TABLES, reload, tournament } from '../testing/rating';
import { updateRoute } from './core';
import { participantAddRoute, participantsRoute } from './roster';
import { authorityPostRoute } from './authority';
import * as routes from './scheduleRoutes';
import { recomputeGroupStandings } from './standings';

/* Перенос back/tournaments/tests/test_schedule.py ✳ (29.11.2026) — расписание «группы + плей-офф»:
   права, черновик, правка с отбоем занятых, отправка запирает расписание и состав. */

withTestDatabase(RATING_TABLES);

type Person = { id: string; name: string; avatar: string | null };
type SMatch = { id: number; group: number; table: number; scheduled_at: string; referee: Person; player1: Person; player2: Person; score1: number | null; score2: number | null; winner: string | null; is_walkover: boolean };
type SGroup = { id: number; name: string; players: (Person & { standing: { place: number; points: number; wins: number; losses: number; diff: number } })[] };

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const t = await tournament(admin.id, { name: 'Кубок', status: 'open', format: 'group_playoff', groupSize: 4, startsAt: '2026-11-14T12:00:00+05:00' });
  const chief = await makeUser({ name: 'Главный', roles: ['referee'] });
  await grant(chief.id, 'chief_referee', 'tournament', t.id);
  const refs = [];
  for (let i = 0; i < 3; i++) {
    const r = await makeUser({ name: `Судья ${i}`, roles: ['referee'] });
    await grant(r.id, 'referee', 'tournament', t.id);
    refs.push(r);
  }
  const players = [];
  for (let i = 0; i < 8; i++) {
    const p = await makeUser({ name: `Игрок ${String(i).padStart(2, '0')}`, roles: ['player'] });
    await enroll(t.id, p.id);
    players.push(p);
  }
  return { t, admin, chair, chief, refs, players };
}
beforeEach(async () => { w = await makeWorld(); });

const DAY = { date: '2026-11-14', start: '10:00', end: '18:00' };
const PARAMS = { tables: 2, days: [DAY], match_minutes: 30 };
const build = (over: Record<string, unknown> = {}, user = w.chief.id) =>
  callJson(routes.scheduleActionRoute('build'), { user, body: { ...PARAMS, ...over }, params: { pk: w.t.id } });
const get = (user: string) => callJson(routes.scheduleRoute, { user, params: { pk: w.t.id } });
const patch = (matchId: number, body: Record<string, unknown>, user = w.chief.id) =>
  callJson(routes.scheduleMatchRoute, { user, method: 'PATCH', body, params: { pk: w.t.id, matchId: String(matchId) } });
const post = (action: 'move' | 'finalize' | 'submit' | 'return' | 'reset', body: Record<string, unknown> = {}, user = w.chief.id) =>
  callJson(routes.scheduleActionRoute(action), { user, body, params: { pk: w.t.id } });
/** Согласование ✳ (01.12.2026): главный судья отправляет, председатель ГСК утверждает. */
const approve = async () => {
  await post('submit');
  return post('finalize', {}, w.chair.id);
};
/** Местное время Алматы (+05:00) метки из ответа. */
const local = (iso: string) => new Date(Date.parse(iso) + 5 * 3600000).toISOString().slice(0, 16);

describe('schedule', () => {
  it('the chief referee builds a draft', async () => {
    const r = await build();
    expect(r.status).toBe(200);
    const t = await reload(w.t.id);
    expect([t.scheduleStatus, t.status]).toEqual(['draft', 'open']);
    expect(r.data.groups.map((g: SGroup) => g.name)).toEqual(['A', 'B']);
    expect(r.data.groups.map((g: SGroup) => g.players.length).sort()).toEqual([4, 4]);
    expect(r.data.matches).toHaveLength(12);
    for (const m of r.data.matches as SMatch[]) {
      expect(m.referee).not.toBeNull();
      expect([1, 2]).toContain(m.table);
      expect(m.scheduled_at).toMatch(/\+00:00$/);
      expect(m.player1.avatar).toBeNull();
    }
    expect((r.data.matches as SMatch[]).map((m) => local(m.scheduled_at)).sort()[0]).toBe('2026-11-14T10:00');
  });

  it('matches are refereed only by table referees', async () => {
    const r = await build();
    const table = new Set(w.refs.map((s) => s.id));
    expect((r.data.matches as SMatch[]).every((m) => table.has(m.referee.id))).toBe(true);
  });

  it('the federation admin does not build', async () => {
    expect((await build({}, w.admin.id)).status).toBe(403);
    expect(await db().select().from(groups).where(eq(groups.tournamentId, w.t.id))).toHaveLength(0);
  });

  it('the GSK chairman builds, edits and approves without sending it to himself', async () => {
    const d = (await build({}, w.chair.id)).data;
    expect([d.can_edit, d.can_submit, d.can_approve]).toEqual([true, false, true]);
    const first = d.matches[0] as SMatch; // второй стол в этот час занят — правка принимается со своим
    expect((await patch(first.id, { table: first.table }, w.chair.id)).status).toBe(200);
    expect((await post('finalize', {}, w.chair.id)).status).toBe(200);
    expect((await reload(w.t.id)).scheduleStatus).toBe('final');
  });

  it('the admin sees the schedule but does not edit; the chairman edits', async () => {
    await build();
    const r = await get(w.admin.id);
    expect([r.status, r.data.can_edit]).toEqual([200, false]);
    expect((await get(w.chair.id)).data.can_edit).toBe(true);
    expect((await get(w.chief.id)).data.can_edit).toBe(true);
    expect((await get(w.players[0].id)).status).toBe(403);
    expect((await get(w.refs[0].id)).status).toBe(403);
  });

  it('only for formats with a schedule and with table referees', async () => {
    const { tournamentsTournament: tt } = await import('../db/schema');
    // «До одного поражения» (лист 32-1) с 07.12.2026 строит расписание; без сетки — протокол вручную — нет.
    await db().update(tt).set({ format: 'manual' }).where(eq(tt.id, w.t.id));
    expect((await build()).status).toBe(400);
    await db().update(tt).set({ format: 'group_playoff' }).where(eq(tt.id, w.t.id));
    await db().delete(usersRole).where(and(eq(usersRole.kind, 'referee'), eq(usersRole.scopeId, w.t.id)));
    const r = await build();
    expect(r.status).toBe(400);
    expect(r.data.detail).toContain('судей стола');
  });

  it('parameters are checked', async () => {
    expect((await build({ tables: 0 })).status).toBe(400);
    expect((await build({ match_minutes: 0 })).status).toBe(400);
    expect((await build({ days: [{ ...DAY, start: '18:00', end: '10:00' }] })).status).toBe(400);
    expect((await build({ days: [{ ...DAY, date: '14.11' }] })).status).toBe(400);
  });

  it('play days with their own hours, stored in date order', async () => {
    const days = [{ date: '2026-11-15', start: '15:00', end: '19:00' }, { date: '2026-11-14', start: '10:00', end: '12:00' }];
    const r = await build({ tables: 1, days });
    expect(r.status).toBe(200);
    expect(r.data.settings.days).toEqual([days[1], days[0]]);
    const hours = (r.data.matches as SMatch[]).map((m) => local(m.scheduled_at)).sort();
    expect(hours.slice(0, 5)).toEqual(['2026-11-14T10:00', '2026-11-14T10:30', '2026-11-14T11:00', '2026-11-14T11:30', '2026-11-15T15:00']);
    expect(hours.at(-1)).toBe('2026-11-15T18:30');
  });

  it('without days the tournament dates are taken', async () => {
    const { tournamentsTournament: tt } = await import('../db/schema');
    await db().update(tt).set({ endsAt: '2026-11-15' }).where(eq(tt.id, w.t.id));
    const r = await callJson(routes.scheduleActionRoute('build'), { user: w.chief.id, body: { tables: 2, match_minutes: 30 }, params: { pk: w.t.id } });
    expect(r.status).toBe(200);
    expect(r.data.settings.days).toEqual([{ date: '2026-11-14', start: '10:00', end: '18:00' }, { date: '2026-11-15', start: '10:00', end: '18:00' }]);
  });

  it('matches not fitting the days — refused and nothing half-written', async () => {
    const r = await build({ tables: 1, days: [{ ...DAY, end: '11:00' }] });
    expect(r.status).toBe(400);
    expect(r.data.detail).toContain('не помещаются');
    expect(await db().select().from(groups).where(eq(groups.tournamentId, w.t.id))).toHaveLength(0);
  });

  it('rebuilding replaces the previous draft', async () => {
    await build();
    const r = await build({ tables: 1 });
    expect(r.status).toBe(200);
    expect(new Set((r.data.matches as SMatch[]).map((m) => m.table))).toEqual(new Set([1]));
    expect(await db().select().from(groupMatches)).toHaveLength(12);
  });

  it('moving a player to another group recomputes pairs', async () => {
    const d = (await build()).data;
    const [a, b] = d.groups as SGroup[];
    const who = a.players[0].id;
    const r = await post('move', { user_id: who, group_id: b.id });
    expect(r.status).toBe(200);
    const byName = Object.fromEntries((r.data.groups as SGroup[]).map((g) => [g.name, g.players.map((p) => p.id)]));
    expect(byName.B).toContain(who);
    expect(byName.A).not.toContain(who);
    expect([byName.A.length, byName.B.length]).toEqual([3, 5]);
    expect(r.data.matches).toHaveLength(13);
    const mine = (r.data.matches as SMatch[]).filter((m) => [m.player1.id, m.player2.id].includes(who));
    expect(mine).toHaveLength(4);
    expect(mine.every((m) => m.group === b.id)).toBe(true);
  });

  it('changing table referee: a free one — saved, a busy one — 400', async () => {
    const d = (await build()).data;
    const ms = d.matches as SMatch[];
    const m = ms[0];
    const busy = new Set(ms.filter((x) => x.scheduled_at === m.scheduled_at && x.id !== m.id).map((x) => x.referee.id));
    const free = w.refs.find((s) => !busy.has(s.id) && s.id !== m.referee.id)!;
    const r = await patch(m.id, { referee_id: free.id });
    expect(r.status).toBe(200);
    expect((await db().select().from(groupMatches).where(eq(groupMatches.id, m.id)))[0].refereeId).toBe(free.id);
    const taken = ms.find((x) => x.scheduled_at === m.scheduled_at && x.id !== m.id)!;
    expect((await patch(m.id, { referee_id: taken.referee.id })).status).toBe(400);
  });

  it('editing refuses a busy table and a busy player', async () => {
    const ms = (await build()).data.matches as SMatch[];
    const m = ms[0];
    const neighbour = ms.find((x) => x.scheduled_at === m.scheduled_at && x.id !== m.id)!;
    expect((await patch(m.id, { table: neighbour.table })).status).toBe(400);
    const p = m.player1.id;
    const own = ms.find((x) => x.id !== m.id && [x.player1.id, x.player2.id].includes(p))!;
    const r = await patch(own.id, { scheduled_at: m.scheduled_at, table: m.table === 1 ? 2 : 1 });
    expect(r.status).toBe(400);
  });

  it('finalize locks the schedule and the roster and starts the tournament', async () => {
    const d = (await build()).data;
    const r = await approve();
    expect(r.status).toBe(200);
    const t = await reload(w.t.id);
    expect([t.scheduleStatus, t.status]).toEqual(['final', 'in_progress']);
    expect(r.data.can_edit).toBe(false);
    const m = d.matches[0] as SMatch;
    expect((await patch(m.id, { table: 1 })).status).toBe(400);
    expect((await build()).status).toBe(400);
    expect((await post('move', { user_id: m.player1.id, group_id: d.groups[1].id })).status).toBe(400);
    expect((await post('finalize', {}, w.chair.id)).status).toBe(400);
    const late = await makeUser({ name: 'Опоздавший', roles: ['player'] });
    expect((await callJson(participantAddRoute, { user: w.admin.id, body: { user_id: late.id }, params: { pk: w.t.id } })).status).toBe(400);
  });

  it('no approval without a draft; the chief does not approve', async () => {
    expect((await post('finalize', {}, w.chair.id)).status).toBe(400);
    await build();
    await post('submit');
    expect((await post('finalize')).status).toBe(403);
  });

  it('the GSK chairman returns the schedule with a note; the chief sends it again', async () => {
    await build();
    // ГСК может утвердить и не присланное ✳ 21.12.2026; здесь главный судья всё же присылает.
    expect((await get(w.chair.id)).data.can_approve).toBe(true);
    const sent = await post('submit');
    expect([sent.status, sent.data.can_submit, sent.data.can_approve]).toEqual([200, false, false]);
    expect((await get(w.chair.id)).data.can_approve).toBe(true);
    expect((await post('return', { note: ' ' }, w.chair.id)).status).toBe(400);
    expect((await post('return', { note: 'x' })).status).toBe(403);
    const back = await post('return', { note: 'Финал позже, после обеда' }, w.chair.id);
    expect(back.status).toBe(200);
    const d = (await get(w.chief.id)).data;
    expect([d.submitted_at, d.return_note, d.can_submit]).toEqual([null, 'Финал позже, после обеда', true]);
    expect((await approve()).status).toBe(200);
    expect((await reload(w.t.id)).scheduleStatus).toBe('final');
  });

  it('the secretary builds once the chief hands over the powers (Судьи → Доступ к правке) and sends to the GSK; an edit recalls it', async () => {
    const secretary = await makeUser({ name: 'Секретарь' });
    await grant(secretary.id, 'chief_secretary', 'tournament', w.t.id);
    expect((await build({}, secretary.id)).status).toBe(403);
    const handed = await callJson(authorityPostRoute, { user: w.chief.id, body: { action: 'transfer', user_id: secretary.id }, params: { pk: w.t.id } });
    expect(handed.status).toBe(200);
    const d = (await build({}, secretary.id)).data;
    expect(d.can_submit).toBe(true);
    expect((await callJson(routes.scheduleActionRoute('finalize'), { user: secretary.id, params: { pk: w.t.id }, body: {} })).status).toBe(403);
    const sent = await callJson(routes.scheduleActionRoute('submit'), { user: secretary.id, params: { pk: w.t.id }, body: {} });
    expect(sent.status).toBe(200);
    expect(sent.data.submitted_at).not.toBeNull();
    const m = d.matches[0] as SMatch;
    const free = w.refs.find((s) => s.id !== m.referee.id && !(d.matches as SMatch[]).some((x) => x.scheduled_at === m.scheduled_at && x.referee.id === s.id));
    if (free) {
      expect((await patch(m.id, { referee_id: free.id })).status).toBe(200);
      expect((await reload(w.t.id)).scheduleSubmittedAt).toBeNull();
    }
  });

  it('the chief referee sees the roster but does not add athletes (map Э6.2); edits info of their own tournament only', async () => {
    expect((await callJson(participantsRoute, { user: w.chief.id, params: { pk: w.t.id } })).status).toBe(200);
    const newbie = await makeUser({ name: 'Новичок', roles: ['player'] });
    expect((await callJson(participantAddRoute, { user: w.chief.id, body: { user_id: newbie.id }, params: { pk: w.t.id } })).status).toBe(403);
    expect((await callJson(participantAddRoute, { user: w.admin.id, body: { user_id: newbie.id }, params: { pk: w.t.id } })).status).toBe(201);
    expect((await callJson(updateRoute, { user: w.chief.id, method: 'PATCH', body: { city: 'Шымкент' }, params: { pk: w.t.id } })).status).toBe(200);
    const foreign = await tournament(w.admin.id, { name: 'Чужой', status: 'open' });
    expect((await callJson(participantsRoute, { user: w.chief.id, params: { pk: foreign.id } })).status).toBe(403);
    expect((await callJson(updateRoute, { user: w.chief.id, method: 'PATCH', body: { city: 'Шымкент' }, params: { pk: foreign.id } })).status).toBe(403);
  });

  it('the schedule returns match scores and the group table', async () => {
    await build();
    await approve();
    const [group] = await db().select().from(groups).where(eq(groups.tournamentId, w.t.id)).orderBy(asc(groups.order));
    const [m1, m2] = await db().select().from(groupMatches).where(eq(groupMatches.groupId, group.id)).orderBy(asc(groupMatches.matchNumber)).limit(2);
    await db().update(groupMatches).set({ score1: 3, score2: 1, winnerId: m1.player1Id, status: 'finished' }).where(eq(groupMatches.id, m1.id));
    await db().update(groupMatches).set({ score1: 0, score2: 3, winnerId: m2.player2Id, status: 'finished', isWalkover: true }).where(eq(groupMatches.id, m2.id));
    await recomputeGroupStandings(db(), group.id);

    const d = (await get(w.admin.id)).data;
    const byId = new Map((d.matches as SMatch[]).map((m) => [m.id, m]));
    expect([byId.get(m1.id)!.score1, byId.get(m1.id)!.score2, byId.get(m1.id)!.winner]).toEqual([3, 1, m1.player1Id]);
    expect([byId.get(m2.id)!.is_walkover, byId.get(m2.id)!.winner]).toEqual([true, m2.player2Id]);
    const g = (d.groups as SGroup[]).find((x) => x.id === group.id)!;
    const st = Object.fromEntries(g.players.map((p) => [p.id, p.standing]));
    expect([st[m1.player1Id].wins, st[m1.player1Id].points]).toEqual([1, 2]);
    expect([st[m1.player2Id].losses, st[m1.player2Id].points]).toEqual([1, 1]);
    expect(st[m2.player1Id].points).toBe(0);
    expect(Object.values(st).map((s) => s.place).sort()).toEqual([1, 2, 3, 4]);
  });

  it('the playoff map: labels before results, players after a group is fully played', async () => {
    const d = (await build()).data;
    let po = d.playoff;
    expect([po.advance, po.rounds, po.matches.length]).toEqual([2, 2, 3]);
    type PM = { round: number; a: { label: string; player: Person | null } | null; b: { label: string; player: Person | null } | null };
    const first = (p: { matches: PM[] }) => p.matches.filter((m) => m.round === 0);
    expect(first(po).map((m) => [m.a!.label, m.b!.label])).toEqual([['A1', 'B2'], ['B1', 'A2']]);
    expect(first(po).every((m) => m.a!.player === null && m.b!.player === null)).toBe(true);
    const final = po.matches.find((m: PM) => m.round === 1);
    expect([final.a, final.b]).toEqual([null, null]);

    const groupA = (d.groups as SGroup[]).find((g) => g.name === 'A')!;
    const order = groupA.players.map((p) => p.id);
    for (const m of (d.matches as SMatch[]).filter((x) => x.group === groupA.id)) {
      const firstStronger = order.indexOf(m.player1.id) < order.indexOf(m.player2.id);
      await db().update(groupMatches).set({
        score1: firstStronger ? 3 : 0, score2: firstStronger ? 0 : 3, winnerId: firstStronger ? m.player1.id : m.player2.id, status: 'finished',
      }).where(eq(groupMatches.id, m.id));
    }
    await recomputeGroupStandings(db(), groupA.id);
    po = (await get(w.chief.id)).data.playoff;
    expect(first(po)[0].a!.player!.id).toBe(order[0]);
    expect(first(po)[1].b!.player!.id).toBe(order[1]);
    expect([first(po)[0].b!.player, first(po)[0].b!.label]).toEqual([null, 'B2']);
    void usersUser;
  });

  it('a player marked absent before finalize loses their matches by walkover', async () => {
    const { tournamentsTournamentparticipant: parts } = await import('../db/schema');
    await build();
    const absent = w.players[0].id;
    await db().update(parts).set({ isAbsent: true }).where(and(eq(parts.tournamentId, w.t.id), eq(parts.userId, absent)));
    expect((await approve()).status).toBe(200);
    const d = (await get(w.chief.id)).data;
    const mine = (d.matches as SMatch[]).filter((m) => [m.player1.id, m.player2.id].includes(absent));
    expect(mine).toHaveLength(3);
    for (const m of mine) {
      expect([m.is_walkover, m.score1, m.score2]).toEqual([true, 0, 0]);
      expect(m.winner).not.toBe(absent);
    }
    const st = (d.groups as SGroup[]).flatMap((g) => g.players).find((p) => p.id === absent)!.standing;
    expect([st.losses, st.points, st.place]).toEqual([3, 0, 4]);
  });

  /* Замечания федерации 22.12.2026: добавленные после сборки, «не могу уйти назад», судей в резерве нет. */
  it('players added after the build are listed as missing and enter on rebuild', async () => {
    expect((await build()).data.left_out).toEqual({ missing: [], waiting: [] });
    const late = await makeUser({ name: 'Опоздавший', roles: ['player'] });
    await enroll(w.t.id, late.id);
    expect((await get(w.chief.id)).data.left_out.missing.map((p: Person) => p.id)).toEqual([late.id]);
    const d = (await build()).data;
    expect(d.left_out.missing).toEqual([]);
    expect((d.groups as SGroup[]).flatMap((g) => g.players.map((p) => p.id))).toContain(late.id);
  });

  it('with a doctor, the not admitted wait instead of being silently dropped', async () => {
    await build();
    const doctor = await makeUser({ name: 'Врач' });
    await grant(doctor.id, 'competition_doctor', 'tournament', w.t.id);
    const late = await makeUser({ name: 'Без допуска', roles: ['player'] });
    await enroll(w.t.id, late.id);
    const { left_out } = (await get(w.chief.id)).data;
    expect([left_out.missing, left_out.waiting.map((p: Person) => p.id)]).toEqual([[], [late.id]]);
  });

  it('reset drops the draft and returns to the choice; a sent schedule stays', async () => {
    await build();
    expect((await post('reset', {}, w.admin.id)).status).toBe(403);
    const d = (await post('reset')).data;
    expect([d.status, d.can_build, d.groups, d.matches, d.settings.tables]).toEqual(['none', true, [], [], 2]);
    await build();
    await approve();
    expect((await post('reset')).status).toBe(400);
  });

  it('without table referees the draft is built from the schedule itself', async () => {
    await db().delete(usersRole).where(and(eq(usersRole.kind, 'referee'), eq(usersRole.scopeId, w.t.id)));
    expect((await build()).data.detail).toBe('В коллегии нет судей стола — матчи некому судить.');
    const r = await build({ no_table_referees: true });
    expect([r.status, r.data.no_table_referees, r.data.matches.length]).toEqual([200, true, 12]);
    expect((r.data.matches as SMatch[]).every((m) => m.referee === null)).toBe(true);
  });
});
