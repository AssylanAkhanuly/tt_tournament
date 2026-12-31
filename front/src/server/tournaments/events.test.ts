import { randomUUID } from 'node:crypto';

import { eq, inArray } from 'drizzle-orm';
import { expect, it } from 'vitest';

import { db } from '@/server/db/client';
import { ratingRatingprofile as profiles, tournamentsMatch as matches, tournamentsTournament as tournaments, usersRole } from '@/server/db/schema';
import { withTestDatabase } from '@/server/testing/db';
import { makeUser } from '@/server/testing/factories';
import { callJson } from '@/server/testing/http';
import { RATING_TABLES } from '@/server/testing/rating';

import * as core from './core';
import { copyRoute, targetsRoute } from './copySettings';
import { entryPostRoute } from './eventEntry';
import { sidePlayers } from './sides';
import { refereeAddRoute, refereesRoute } from './roster';
import { representativePutRoute } from './representative';
import { build } from './schedule';
import { tournamentRow } from './wire';

/* Несколько разрядов в одном турнире (ENGINE.md, ADMISSION.md): одна строка в списке, одна публикация, одна коллегия, одна заявка,
   и никто не играет в двух разрядах сразу. */

withTestDatabase([...RATING_TABLES, 'tournaments_sidemember']);

const DAYS = [{ date: '2027-03-06', start: '09:00', end: '21:00' }, { date: '2027-03-07', start: '09:00', end: '21:00' }];

async function championship() {
  const admin = await makeUser({ isStaff: true, roles: ['federation_admin'] });
  const created = await callJson(core.createRoute, {
    user: admin.id, method: 'POST',
    body: { name: 'ЧРК', format: 'single_elimination', starts_at: '2027-03-06T09:00:00+05:00', ends_at: '2027-03-07', events: [{ discipline: 'doubles', sex: '' }, { discipline: 'singles', sex: 'm' }] },
  });
  expect(created.status).toBe(201);
  const [singles, doubles] = created.data.events as { id: string }[];
  // Пары по умолчанию заявляет тренер ✳ (30.12.2026); здесь — и сам спортсмен.
  expect((await callJson(core.updateRoute, { user: admin.id, method: 'PATCH', params: { pk: doubles.id }, body: { applicant_kinds: ['self', 'regional_head_coach', 'region_representative'] } })).status).toBe(200);
  return { admin, singles: singles.id, doubles: doubles.id };
}

const people = async (n: number, sex = 'm') => {
  const list = [];
  for (let i = 0; i < n; i++) {
    const u = await makeUser({ name: `Игрок ${i}` });
    await db().insert(profiles).values({
      userId: u.id, value: '1.00', origin: 'new', startValue: '1.00', matchesPlayed: 0, wins: 0, losses: 0, noShows: 0, status: 'no_matches', sex, region: 'Астана', updatedAt: new Date().toISOString(),
    });
    list.push(u);
  }
  return list;
};

it('заводится одним турниром: порядок разрядов, одна строка списка, общие сведения и публикация', async () => {
  const { admin, singles, doubles } = await championship();
  const list = (await callJson(core.listRoute, { user: admin.id })).data as { id: string }[];
  expect(list.filter((t) => [singles, doubles].includes(t.id)).map((t) => t.id)).toEqual([singles]);
  expect((await callJson(core.updateRoute, { user: admin.id, method: 'PATCH', params: { pk: doubles }, body: { venue: 'Дворец спорта', games_to_win: 2 } })).status).toBe(200);
  const [s, d] = [(await tournamentRow(db(), singles))!, (await tournamentRow(db(), doubles))!];
  expect([s.venue, s.gamesToWin, d.venue, d.gamesToWin, d.isRating]).toEqual(['Дворец спорта', 3, 'Дворец спорта', 2, false]);
  expect((await callJson(core.calendarPublishRoute, { user: admin.id, method: 'POST', body: { ids: [singles] } })).data.published).toBe(1);
  expect((await callJson(core.detailRoute, { params: { pk: doubles } })).data.events.length).toBe(2);
});

it('коллегия одна на все разряды', async () => {
  const { admin, singles, doubles } = await championship();
  const judge = await makeUser();
  expect((await callJson(refereeAddRoute, { user: admin.id, method: 'POST', params: { pk: doubles }, body: { user_id: judge.id, position: 'chief_referee' } })).status).toBe(201);
  expect((await callJson(refereesRoute, { user: admin.id, params: { pk: singles } })).data.map((r: { id: string }) => r.id)).toEqual([judge.id]);
  expect((await db().select().from(usersRole).where(eq(usersRole.userId, judge.id))).map((r) => r.scopeId)).toEqual([singles]);
});

it('одна заявка: все разряды или ни одного', async () => {
  const { admin, singles, doubles } = await championship();
  await callJson(core.calendarPublishRoute, { user: admin.id, method: 'POST', body: { ids: [singles] } });
  const [me, mate, woman] = [...(await people(2)), ...(await people(1, 'f'))];
  const send = (user: string, sides: string[]) => callJson(entryPostRoute, {
    user, method: 'POST', params: { pk: singles }, body: { as: 'self', entries: [{ id: doubles, sides: [{ athlete_ids: sides }] }, { id: singles, sides: [{ athlete_ids: [user] }] }] },
  });
  const refused = await send(woman.id, [woman.id, mate.id]);
  expect([refused.status, refused.data.event]).toEqual([400, singles]);
  expect((await sidePlayers(db(), doubles, [woman.id])).get(woman.id)).toEqual([woman.id]);
  expect((await send(me.id, [me.id, mate.id])).status).toBe(201);
  expect((await sidePlayers(db(), doubles, [me.id])).get(me.id)).toEqual([me.id, mate.id]);
});

it('никто не играет в двух разрядах сразу, и стол — у одного матча', async () => {
  const { admin, singles, doubles } = await championship();
  await callJson(core.calendarPublishRoute, { user: admin.id, method: 'POST', body: { ids: [singles] } });
  const list = await people(8);
  for (let i = 0; i < 8; i += 2) {
    const r = await callJson(entryPostRoute, { user: list[i].id, method: 'POST', params: { pk: singles }, body: { as: 'self', entries: [{ id: doubles, sides: [{ athlete_ids: [list[i].id, list[i + 1].id] }] }, { id: singles, sides: [{ athlete_ids: [list[i].id] }] }] } });
    expect(r.status).toBe(201);
  }
  const x = db();
  await build(x, (await tournamentRow(x, singles))!, { tables: 3, matchMinutes: 30, days: DAYS, noTableReferees: true });
  await build(x, (await tournamentRow(x, doubles))!, { tables: 3, matchMinutes: 45, days: DAYS, noTableReferees: true });
  const length = new Map((await x.select().from(tournaments).where(inArray(tournaments.id, [singles, doubles]))).map((t) => [t.id, t.scheduleMatchMinutes]));
  const rows = (await x.select().from(matches).where(inArray(matches.tournamentId, [singles, doubles]))).filter((m) => m.scheduledAt);
  const at: { t: string; table: number | null; from: number; to: number; who: string[] }[] = [];
  for (const m of rows) at.push({ t: m.tournamentId, table: m.tableNumber, from: Date.parse(m.scheduledAt!), to: Date.parse(m.scheduledAt!) + length.get(m.tournamentId)! * 60_000, who: [...(await sidePlayers(x, m.tournamentId, [m.player1Id, m.player2Id])).values()].flat() });
  expect(new Set(at.map((m) => m.t)).size).toBe(2);
  const clash = at.flatMap((a, i) => at.slice(i + 1).filter((b) => a.t !== b.t && a.from < b.to && b.from < a.to && (a.table === b.table || a.who.some((u) => b.who.includes(u)))));
  expect(clash).toHaveLength(0);
});

it('список разрядов правится: пустой убирается, с заявками — нет, главная строка остаётся', async () => {
  const { admin, singles, doubles } = await championship();
  const put = async (events: unknown[]) => callJson(core.eventsRoute, { user: admin.id, method: 'PUT', params: { pk: doubles }, body: { events } });
  const kinds = async () => ((await callJson(core.detailRoute, { user: admin.id, params: { pk: singles } })).data.events as { discipline: string; sex: string }[]).map((e) => e.discipline + e.sex);
  const [men, women, pairs, team] = [{ discipline: 'singles', sex: 'm' }, { discipline: 'singles', sex: 'f' }, { discipline: 'doubles', sex: '' }, { discipline: 'team', sex: '' }];
  expect((await put([pairs, women, team])).status).toBe(200);
  expect(await kinds()).toEqual(['singlesf', 'doubles', 'team']);
  expect((await put([men, pairs])).status).toBe(200);
  expect(await kinds()).toEqual(['singlesm', 'doubles']);
  await callJson(core.calendarPublishRoute, { user: admin.id, method: 'POST', body: { ids: [singles] } });
  const [me] = await people(1);
  expect((await callJson(entryPostRoute, { user: me.id, method: 'POST', params: { pk: singles }, body: { as: 'self', entries: [{ id: singles, sides: [{ athlete_ids: [me.id] }] }] } })).status).toBe(201);
  expect((await put([pairs])).status).toBe(400);
  expect(await kinds()).toEqual(['singlesm', 'doubles']);
});

it('тренер-представитель: назначает старший тренер, пара — свой с чужим; оба чужие и чужой назначающий — отказ', async () => {
  const { admin, singles, doubles } = await championship();
  await callJson(core.calendarPublishRoute, { user: admin.id, method: 'POST', body: { ids: [singles] } });
  const role = (userId: string, kind: string, region = '') => db().insert(usersRole).values({
    id: randomUUID(), userId, kind, scope: region ? 'region' : 'system', scopeId: null, region, ageGroup: '', grantedById: null, createdAt: new Date().toISOString(),
  });
  const [head, coach] = [await makeUser(), await makeUser()];
  await role(head.id, 'regional_head_coach', 'Астана');
  await role(coach.id, 'personal_coach');
  const appoint = (by: string, id: string | null) => callJson(representativePutRoute, { user: by, method: 'PUT', params: { pk: doubles }, body: { user_id: id } });
  expect((await appoint(coach.id, coach.id)).status).toBe(403);
  const list = await people(3);
  await db().update(profiles).set({ region: 'Алматы' }).where(inArray(profiles.userId, [list[1].id, list[2].id]));
  const enter = (ids: string[]) => callJson(entryPostRoute, {
    user: coach.id, method: 'POST', params: { pk: singles }, body: { as: 'region_representative', entries: [{ id: doubles, sides: [{ athlete_ids: ids }] }] },
  });
  expect((await enter([list[0].id, list[1].id])).status).toBe(403);
  expect((await appoint(head.id, coach.id)).data.representative.id).toBe(coach.id);
  expect((await enter([list[1].id, list[2].id])).status).toBe(400);
  expect((await enter([list[0].id, list[1].id])).status).toBe(201);
});

it('настройки копируются в выбранные разряды: пол и вид свои, команде — не больше трёх побед, закрытый разряд не меняет никого', async () => {
  const { admin, singles, doubles } = await championship();
  const put = await callJson(core.eventsRoute, { user: admin.id, method: 'PUT', params: { pk: singles }, body: { events: [{ discipline: 'singles', sex: 'm' }, { discipline: 'doubles', sex: '' }, { discipline: 'team', sex: 'f' }] } });
  const team = (put.data.events as { id: string; discipline: string }[]).find((e) => e.discipline === 'team')!.id;
  const set = { format: 'groups', group_size: 6, games_to_win: 4, schedule_tables: 12, participant_limit: 64, region_quota: 5 };
  expect((await callJson(core.updateRoute, { user: admin.id, method: 'PATCH', params: { pk: singles }, body: set })).status).toBe(200);
  const copy = (to: string[], parts: string[], user = admin.id) => callJson(copyRoute, { user, method: 'POST', params: { pk: singles }, body: { to, parts } });
  const look = async (id: string) => { const t = (await tournamentRow(db(), id))!; return [t.discipline, t.sex, t.format, t.groupSize, t.gamesToWin, t.scheduleTables, t.participantLimit, t.regionQuota]; };

  expect((await copy([doubles], ['schedule'], (await makeUser()).id)).status).toBe(403);
  expect((await copy([doubles, team], ['schedule'])).status).toBe(200);
  expect(await look(doubles)).toEqual(['doubles', '', 'groups', 6, 4, 12, null, null]);
  expect(await look(team)).toEqual(['team', 'f', 'groups', 6, 3, 12, null, null]);

  await db().update(tournaments).set({ scheduleStatus: 'draft' }).where(eq(tournaments.id, team));
  await callJson(core.updateRoute, { user: admin.id, method: 'PATCH', params: { pk: singles }, body: { group_size: 8 } });
  expect((await copy([doubles, team], ['schedule'])).status).toBe(400);
  expect((await look(doubles))[3]).toBe(6);
  expect((await copy([team], ['players'])).status).toBe(200);
  expect((await look(team)).slice(6)).toEqual([64, 5]);
  const { targets } = (await callJson(targetsRoute, { user: admin.id, params: { pk: singles } })).data as { targets: { id: string; schedule: string | null; players: string | null }[] };
  expect(targets.find((t) => t.id === team)).toMatchObject({ schedule: 'Расписание сформировано', players: null });
  expect(targets.find((t) => t.id === doubles)).toMatchObject({ schedule: null, players: null });
});
