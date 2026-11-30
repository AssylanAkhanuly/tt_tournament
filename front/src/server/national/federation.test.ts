import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { usersRole } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { as, athlete, dayFrom as D, NATIONAL_TABLES } from '../testing/national';
import * as r from './routes';

/* Рапорты в федерации ✳ (30.11.2026, NATIONAL.md «Рапорт в федерацию»): согласованный главным тренером
   рапорт виден администратору федерации; он принимает его или возвращает автору с комментарием; сводный
   рапорт по мероприятию собирается из рапортов, которые сейчас в федерации. */

withTestDatabase(NATIONAL_TABLES);

async function role(name: string, kind: string, region = '') {
  const u = await makeUser({ name });
  await grant(u.id, kind, region ? 'region' : 'system');
  if (region) await db().update(usersRole).set({ region }).where(eq(usersRole.userId, u.id));
  return u;
}

let w: Awaited<ReturnType<typeof world>>;
async function world() {
  const head = as((await role('Главный', 'national_head_coach')).id);
  const admin = as((await role('Администратор', 'federation_admin')).id);
  const regional = as((await role('Старший тренер Астаны', 'regional_head_coach', 'Астана')).id);
  const other = as((await role('Старший тренер Алматы', 'regional_head_coach', 'Алматы')).id);
  const a1 = await athlete('Ахметов Астана', '600.00', { birthYear: 2008 });
  const a2 = await athlete('Борисов Астана', '550.00', { birthYear: 2009 });
  const a3 = await athlete('Валиев Алматы', '500.00', { birthYear: 2007, region: 'Алматы' });
  const camp = (await head.post(r.eventCreateRoute, { kind: 'camp', title: 'УТС, Щучинск', city: 'Щучинск', starts_on: D(10), ends_on: D(20) })).data.id as string;
  const past = (await head.post(r.eventCreateRoute, { kind: 'start', title: 'Кубок, Алматы', city: 'Алматы', starts_on: D(-20), ends_on: D(-15) })).data.id as string;
  return { head, admin, regional, other, a1, a2, a3, camp, past };
}
beforeEach(async () => { w = await world(); });

/** Рапорт старшего тренера, согласованный главным тренером, — он уходит в федерацию. */
async function approvedReport(by: ReturnType<typeof as>, event: string, ageGroup: string, ids: string[]) {
  const rep = await by.post(r.reportCreateRoute, { event_id: event, age_group: ageGroup, text: 'Прошу командировать', athlete_ids: ids });
  expect(rep.status, JSON.stringify(rep.data)).toBe(201);
  expect((await w.head.post(r.reportDecideRoute, { decision: 'approve' }, { pk: rep.data.id })).data.status).toBe('approved');
  return rep.data.id as string;
}

const ids = (list: { id: string }[]) => list.map((x) => x.id);

describe('federation inbox', () => {
  it('sees only reports approved by the head coach; others are refused', async () => {
    const pending = (await w.regional.post(r.reportCreateRoute, { event_id: w.camp, age_group: 'junior', text: 'Ждёт главного', athlete_ids: [w.a1.id] })).data.id;
    const sent = await approvedReport(w.regional, w.camp, 'junior', [w.a2.id]);
    const list = await w.admin.get(r.federationReportsRoute);
    expect([list.status, ids(list.data)]).toEqual([200, [sent]]);
    expect(list.data[0]).toMatchObject({ status: 'approved', can_receive: true, can_decide: false });
    // Общий список рапортов администратору — тоже только дошедшие; чужой рапорт не открыть.
    expect(ids((await w.admin.get(r.reportsRoute)).data)).toEqual([sent]);
    expect((await w.admin.get(r.reportRoute, { pk: pending })).status).toBe(404);
    expect((await w.head.get(r.federationReportsRoute)).status).toBe(403);
    expect((await w.regional.get(r.federationReportsRoute)).status).toBe(403);
    expect((await w.regional.get(r.federationSummaryRoute)).status).toBe(403);
  });

  it('receives a report once; the author sees it in the history', async () => {
    const id = await approvedReport(w.regional, w.camp, 'junior', [w.a1.id]);
    expect((await w.head.post(r.federationDecideRoute, { decision: 'receive' }, { pk: id })).status).toBe(403);
    expect((await w.regional.post(r.federationDecideRoute, { decision: 'receive' }, { pk: id })).status).toBe(403);
    expect((await w.admin.post(r.federationDecideRoute, { decision: 'approve' }, { pk: id })).status).toBe(400);
    const got = await w.admin.post(r.federationDecideRoute, { decision: 'receive' }, { pk: id });
    expect([got.status, got.data.status, got.data.can_receive]).toEqual([200, 'received', false]);
    expect((await w.admin.post(r.federationDecideRoute, { decision: 'receive' }, { pk: id })).status).toBe(400);
    const seen = (await w.regional.get(r.reportRoute, { pk: id })).data;
    expect(seen.history.map((h: { action: string; by: string }) => [h.action, h.by])).toEqual([
      ['submitted', 'Старший тренер Астаны'], ['approved', 'Главный'], ['received', 'Администратор'],
    ]);
    // Главный тренер по принятому больше не решает.
    expect((await w.head.post(r.reportDecideRoute, { decision: 'approve' }, { pk: id })).status).toBe(400);
  });

  it('returns to the author only with a comment; reworked and approved again comes back', async () => {
    const id = await approvedReport(w.regional, w.camp, 'junior', [w.a1.id]);
    expect((await w.admin.post(r.federationDecideRoute, { decision: 'return', comment: '  ' }, { pk: id })).status).toBe(400);
    const back = (await w.admin.post(r.federationDecideRoute, { decision: 'return', comment: 'Нет приказа региона' }, { pk: id })).data;
    expect([back.status, back.can_receive, back.history.at(-1)]).toMatchObject(['returned', false, { action: 'fed_returned', comment: 'Нет приказа региона' }]);
    const mine = (await w.regional.get(r.reportRoute, { pk: id })).data;
    expect([mine.status, mine.can_resubmit]).toEqual(['returned', true]);
    // Пока автор дорабатывает, рапорт остаётся в списке федерации — с тем, где он сейчас.
    expect((await w.admin.get(r.federationReportsRoute)).data.map((x: { status: string }) => x.status)).toEqual(['returned']);
    expect((await w.regional.patch(r.reportPatchRoute, { text: 'Приказ приложен' }, { pk: id })).data.status).toBe('submitted');
    expect((await w.admin.post(r.federationDecideRoute, { decision: 'receive' }, { pk: id })).status).toBe(400);
    expect((await w.head.post(r.reportDecideRoute, { decision: 'approve' }, { pk: id })).data.status).toBe('approved');
    const done = (await w.admin.post(r.federationDecideRoute, { decision: 'receive' }, { pk: id })).data;
    expect(done.history.map((h: { action: string }) => h.action)).toEqual(['submitted', 'approved', 'fed_returned', 'resubmitted', 'approved', 'received']);
  });

  it('a received report still counts in the training history', async () => {
    const member = (await w.head.post(r.memberAddRoute, { user_id: w.a1.id, age_group: 'junior' })).data.id;
    const id = await approvedReport(w.regional, w.camp, 'junior', [w.a1.id]);
    await w.admin.post(r.federationDecideRoute, { decision: 'receive' }, { pk: id });
    const hist = (await w.head.get(r.historyRoute, { pk: member })).data;
    expect(hist.map((h: { kind: string; title: string }) => [h.kind, h.title])).toEqual([['camp', 'УТС, Щучинск']]);
  });

  it('the file of a report in the federation is served to the administrator', async () => {
    const id = await approvedReport(w.regional, w.camp, 'junior', [w.a1.id]);
    // Файла нет — 404 «Файла у рапорта нет», а не отказ в праве: рапорт администратору виден.
    const file = await w.admin.get(r.reportFileRoute, { pk: id });
    expect([file.status, file.data.detail]).toEqual([404, 'Файла у рапорта нет.']);
  });
});

describe('summary report', () => {
  it('groups reports in the federation by event, one line per athlete', async () => {
    const junior = await approvedReport(w.regional, w.camp, 'junior', [w.a2.id, w.a1.id]);
    // Тот же спортсмен во втором рапорте на то же мероприятие — в сводном один раз.
    const adult = await approvedReport(w.other, w.camp, 'adult', [w.a3.id]);
    await approvedReport(w.head, w.camp, 'adult', [w.a1.id]);
    await w.admin.post(r.federationDecideRoute, { decision: 'receive' }, { pk: adult });
    // Не в федерации — в сводный не идут: ждёт главного тренера; возвращён федерацией.
    await w.regional.post(r.reportCreateRoute, { event_id: w.camp, age_group: 'cadet', text: 'Ждёт', athlete_ids: [w.a1.id] });
    const returned = await approvedReport(w.regional, w.past, 'junior', [w.a1.id]);
    await w.admin.post(r.federationDecideRoute, { decision: 'return', comment: 'Поздно' }, { pk: returned });

    const s = (await w.admin.get(r.federationSummaryRoute)).data;
    expect(s.period).toBe('upcoming');
    expect(s.events.map((e: { event: { title: string } }) => e.event.title)).toEqual(['УТС, Щучинск']);
    const [camp] = s.events;
    expect(camp.reports.map((x: { id: string; age_group: string; status: string }) => [x.age_group, x.status])).toEqual([
      ['adult', 'received'], ['adult', 'approved'], ['junior', 'approved'],
    ]);
    expect(camp.reports.find((x: { id: string }) => x.id === junior).author).toBe('Старший тренер Астаны');
    expect(camp.athletes.map((a: { name: string; age_group: string; coach: string }) => [a.name, a.age_group, a.coach])).toEqual([
      ['Валиев Алматы', 'adult', 'Старший тренер Алматы'],
      ['Ахметов Астана', 'adult', 'Главный'],
      ['Борисов Астана', 'junior', 'Старший тренер Астаны'],
    ]);
  });

  it('past and all periods', async () => {
    await approvedReport(w.regional, w.camp, 'junior', [w.a1.id]);
    await approvedReport(w.regional, w.past, 'junior', [w.a2.id]);
    const titles = async (period: string) =>
      (await w.admin.get(r.federationSummaryRoute, {}, `http://test/api/national/federation/summary/?period=${period}`)).data.events.map((e: { event: { title: string } }) => e.event.title);
    expect(await titles('past')).toEqual(['Кубок, Алматы']);
    expect(await titles('all')).toEqual(['Кубок, Алматы', 'УТС, Щучинск']);
    expect(await titles('nonsense')).toEqual(['УТС, Щучинск']);
  });
});
