import { randomUUID } from 'node:crypto';

import { eq, gt, isNull, and, count } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { nationalNationalteammember as members, nationalPlanitem as items, nationalTrainingevent as events, nationalTrainingplan as plans, ratingRatingprofile } from '../db/schema';
import { localDateOf } from '../http/drf';
import { withTestDatabase } from '../testing/db';
import { as, athlete, NATIONAL_TABLES, person } from '../testing/national';
import * as board from './board';
import * as r from './routes';
import { viewerOf } from './services';

/* Перенос back/national/tests/test_board.py ✳ (29.11.2026) — доска планов: состояние пункта считает сервер,
   сбор лежит на датах мероприятия, пункт вне окна не приходит, врач доски не видит, личный тренер — своих. */

withTestDatabase(NATIONAL_TABLES);

const TODAY = '2026-12-10';
const D = (n: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const now = () => new Date().toISOString();

let t: Awaited<ReturnType<typeof makeTeam>>;
async function makeTeam() {
  const head = await person('Главный тренер', 'national_head_coach');
  const personal = await person('Личный тренер', 'personal_coach');
  const doctor = await person('Врач', 'national_doctor');
  const a = await athlete('Спортсмен А');
  const b = await athlete('Спортсмен Б');
  const member = (userId: string, coach: string | null) => db().insert(members).values({
    id: randomUUID(), userId, squad: 'main', ageGroup: 'adult', personalCoachId: coach, addedById: null, addedAt: now(), avatar: '', figure: '',
  }).returning().then((rows) => rows[0]);
  const ma = await member(a.id, personal.id);
  const mb = await member(b.id, null);
  const [plan] = await db().insert(plans).values({
    id: randomUUID(), memberId: ma.id, startsOn: D(-20), endsOn: D(40), goal: '', status: 'approved', reviewComment: '', reviewedById: null, reviewedAt: null,
    createdById: null, createdAt: now(), updatedAt: now(),
  }).returning();
  const [camp] = await db().insert(events).values({
    id: randomUUID(), kind: 'camp', title: 'УТС Алматы', city: 'Алматы', startsOn: D(-1), endsOn: D(3), ageGroup: '', tournamentId: null, createdById: null, createdAt: now(),
  }).returning();
  const item = (fields: Partial<typeof items.$inferInsert>) => db().insert(items).values({
    id: randomUUID(), planId: plan.id, kind: 'work', title: '', due: null, startsOn: null, eventId: null, done: false, doneAt: null, createdAt: now(), ...fields,
  }).returning().then((rows) => rows[0]);
  const list = {
    done: await item({ title: 'Тест ОФП', due: D(-5), done: true }),
    overdue: await item({ title: 'Видеоразбор', due: D(-2) }),
    planned: await item({ title: 'Подача', due: D(4) }),
    live: await item({ kind: 'camp', title: 'Сбор', eventId: camp.id }),
    far: await item({ title: 'Вне окна', due: D(30) }),
  };
  return { head, personal, doctor, ma, mb, items: list, plan };
}
beforeEach(async () => { t = await makeTeam(); });

const rowsFor = async (userId: string, from = D(-7), to = D(7)) => {
  const { usersUser } = await import('../db/schema');
  const [u] = await db().select().from(usersUser).where(eq(usersUser.id, userId));
  return board.planBoard(db(), await viewerOf(db(), u), from, to, TODAY);
};
const range = `http://test/x/?from=${D(-7)}&to=${D(7)}`;

describe('plans board', () => {
  it('the item state is decided by the server', async () => {
    const row = (await rowsFor(t.head.id)).find((x) => x.member.id === t.ma.id)!;
    const got = Object.fromEntries(row.items.map((i) => [i.title, [i.state, i.startsOn, i.endsOn]]));
    expect(got['Тест ОФП']).toEqual(['done', D(-5), D(-5)]);
    expect(got['Видеоразбор']).toEqual(['overdue', D(-2), D(-2)]);
    expect(got['Подача']).toEqual(['planned', D(4), D(4)]);
    expect(got['Сбор']).toEqual(['live', D(-1), D(3)]);
    expect('Вне окна' in got).toBe(false);
    expect(row.plan!.id).toBe(t.plan.id);
  });

  it('a member without a plan in the window has none', async () => {
    const row = (await rowsFor(t.head.id)).find((x) => x.member.id === t.mb.id)!;
    expect([row.plan, row.items]).toEqual([null, []]);
  });

  it('who sees the board', async () => {
    expect((await as(t.doctor.id).get(r.boardRoute)).status).toBe(403);
    const res = await as(t.personal.id).get(r.boardRoute, {}, range);
    expect(res.status).toBe(200);
    const rows = res.data.rows;
    expect(rows.map((x: { member: { person: { name: string } } }) => x.member.person.name)).toEqual(['Спортсмен А']);
    expect([rows[0].can_add, rows[0].can_create_plan]).toEqual([false, true]);
    const head = (await as(t.head.id).get(r.boardRoute, {}, range)).data.rows;
    const by = Object.fromEntries(head.map((x: { member: { person: { name: string } } }) => [x.member.person.name, x]));
    expect([by['Спортсмен А'].can_add, by['Спортсмен Б'].can_add]).toEqual([true, false]);
    // Личный тренер в строке — для отбора на доске ✳ (30.11.2026).
    expect([by['Спортсмен А'].member.personal_coach, by['Спортсмен Б'].member.personal_coach]).toEqual([{ id: t.personal.id, name: 'Личный тренер' }, null]);
  });

  it('the window is limited', async () => {
    expect((await as(t.head.id).get(r.boardRoute, {}, 'http://test/x/?from=2026-01-01&to=2026-12-31')).status).toBe(400);
  });
});

describe('moving items', () => {
  const patch = (userId: string, id: string, body: Record<string, unknown>) => as(userId).patch(r.planItemPatchRoute, body, { pk: id });

  it('a stretched work spans its days; start equal to due is not stored', async () => {
    const res = await patch(t.head.id, t.items.planned.id, { starts_on: D(2), due: D(5) });
    expect([res.status, res.data.starts_on]).toEqual([200, D(2)]);
    const got = Object.fromEntries((await rowsFor(t.head.id))[0].items.map((i) => [i.title, [i.startsOn, i.endsOn]]));
    expect(got['Подача']).toEqual([D(2), D(5)]);
    await patch(t.head.id, t.items.planned.id, { starts_on: D(5), due: D(5) });
    const [item] = await db().select().from(items).where(eq(items.id, t.items.planned.id));
    expect([item.startsOn, item.due]).toEqual([null, D(5)]);
  });

  it('move rules', async () => {
    expect((await patch(t.head.id, t.items.planned.id, { starts_on: D(6), due: D(5) })).status).toBe(400);
    expect((await patch(t.head.id, t.items.live.id, { due: TODAY })).status).toBe(400);
    expect((await patch(t.personal.id, t.items.planned.id, { due: TODAY })).status).toBe(403);
    expect((await db().select().from(items).where(eq(items.id, t.items.planned.id)))[0].due).toBe(D(4));
  });

  it('the can_move flag', async () => {
    const head = (await as(t.head.id).get(r.boardRoute, {}, range)).data.rows;
    const mine = Object.fromEntries(head.find((x: { member: { person: { name: string } } }) => x.member.person.name === 'Спортсмен А').items.map((i: { title: string; can_move: boolean }) => [i.title, i.can_move]));
    expect([mine['Подача'], mine['Сбор']]).toEqual([true, false]);
    const personal = (await as(t.personal.id).get(r.boardRoute, {}, range)).data.rows;
    expect(personal[0].items.some((i: { can_move: boolean }) => i.can_move)).toBe(false);
  });

  it('an item created with a range', async () => {
    const res = await as(t.head.id).post(r.planItemAddRoute, { kind: 'work', title: 'Многоволан', starts_on: D(1), due: D(3) }, { pk: t.plan.id });
    expect([res.status, res.data.starts_on]).toEqual([201, D(1)]);
  });
});

describe('member profile', () => {
  it('profile, place and item state', async () => {
    const head = as(t.head.id);
    const card = (await head.get(r.memberRoute, { pk: t.ma.id })).data;
    expect(card.profile.joined).toBe(localDateOf(t.ma.addedAt));
    expect(card.profile.phone).toMatch(/^\+?\d/);
    const row = (await head.get(r.membersRoute)).data.find((x: { id: string }) => x.id === t.ma.id);
    expect([row.avatar, row.person.sex]).toEqual([null, 'm']);
    const [prof] = await db().select().from(ratingRatingprofile).where(eq(ratingRatingprofile.userId, t.ma.userId));
    const [{ n }] = await db().select({ n: count() }).from(ratingRatingprofile).where(and(gt(ratingRatingprofile.value, prof.value), isNull(ratingRatingprofile.removedAt)));
    expect(row.place).toBe(n + 1);
    const plansList = (await head.get(r.plansRoute, { pk: t.ma.id })).data;
    const byTitle = Object.fromEntries(plansList[0].items.map((i: { title: string }) => [i.title, i]));
    expect(byTitle['Тест ОФП'].state).toBe('done');
    expect([byTitle['Сбор'].city, byTitle['Сбор'].period]).toEqual(['Алматы', { from: D(-1), to: D(3) }]);
  });
});
