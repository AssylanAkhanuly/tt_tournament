import { beforeEach, describe, expect, it } from 'vitest';

import { withTestDatabase } from '../testing/db';
import { as, athlete, dayFrom, NATIONAL_TABLES, person } from '../testing/national';
import * as r from './routes';

/* Перенос back/national/tests/test_api.py ✳ (29.11.2026) — состав ведёт главный тренер; врач видит состав,
   но не меняет и не видит планов; медкарту ведёт врач, тренеру — допуск и ограничения без диагнозов;
   прогресс плана — «N из M». */

withTestDatabase(NATIONAL_TABLES);

const TODAY = dayFrom(0);

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const coach = as((await person('Главный тренер', 'national_head_coach')).id);
  const doctor = as((await person('Врач сборной', 'national_doctor')).id);
  const outsider = as((await person('Председатель', 'gsk_chairman')).id);
  const players = [];
  for (let i = 0; i < 3; i++) players.push(await athlete(`Спортсмен ${String(i).padStart(2, '0')}`, `${600 - i}.00`));
  const res = await coach.post(r.memberAddRoute, { user_id: players[0].id, squad: 'main', age_group: 'junior' });
  expect(res.status).toBe(201);
  return { coach, doctor, outsider, players, member: res.data.id as string };
}
beforeEach(async () => { w = await makeWorld(); });

const pk = () => ({ pk: w.member });

describe('roster', () => {
  it('the roster is kept by the head coach only', async () => {
    const p = w.players[1];
    expect((await w.doctor.post(r.memberAddRoute, { user_id: p.id })).status).toBe(403);
    expect((await w.outsider.get(r.membersRoute)).status).toBe(403);
    const res = await w.coach.post(r.memberAddRoute, { user_id: p.id, squad: 'extended' });
    expect([res.status, res.data.squad, res.data.age_group]).toEqual([201, 'extended', 'adult']);
    const again = await w.coach.post(r.memberAddRoute, { user_id: p.id });
    expect(again.status).toBe(400);
    expect(again.data.detail).toContain('уже в сборной');
    expect((await w.doctor.get(r.membersRoute)).data.map((m: { person: { name: string } }) => m.person.name)).toEqual(['Спортсмен 00', 'Спортсмен 01']);
  });

  it('a member without a rating card is refused', async () => {
    const plain = await person('Без карточки');
    expect((await w.coach.post(r.memberAddRoute, { user_id: plain.id })).status).toBe(400);
  });

  it('candidates exclude members and go by rating', async () => {
    expect((await w.coach.get(r.candidatesRoute, {}, `http://test/x/?q=${encodeURIComponent('Спортсмен')}`)).data.map((c: { name: string }) => c.name)).toEqual(['Спортсмен 01', 'Спортсмен 02']);
    expect((await w.doctor.get(r.candidatesRoute)).status).toBe(403);
  });

  it('squad change and removal', async () => {
    expect((await w.coach.patch(r.memberPatchRoute, { squad: 'extended' }, pk())).data.squad).toBe('extended');
    expect((await w.coach.patch(r.memberPatchRoute, { squad: 'reserve' }, pk())).status).toBe(400);
    expect((await w.doctor.delete(r.memberDeleteRoute, pk())).status).toBe(403);
    expect((await w.coach.delete(r.memberDeleteRoute, pk())).status).toBe(204);
    expect((await w.coach.get(r.membersRoute)).data).toEqual([]);
  });

  it('members carry the place in the rating list', async () => {
    expect((await w.coach.get(r.membersRoute)).data[0].place).toBe(1);
  });
});

describe('medical card', () => {
  it('kept by the doctor; the coach sees only clearance and limits', async () => {
    const injury = { kind: 'injury', date: TODAY, title: 'Растяжение связок голеностопа', load_limit: 'Без прыжковой работы', until: dayFrom(14) };
    expect((await w.coach.post(r.medicalAddRoute, injury, pk())).status).toBe(403);
    expect((await w.doctor.post(r.medicalAddRoute, injury, pk())).status).toBe(201);
    expect((await w.doctor.post(r.medicalAddRoute, { kind: 'clearance', date: TODAY, until: dayFrom(180) }, pk())).status).toBe(201);
    const full = (await w.doctor.get(r.medicalRoute, pk())).data;
    expect([full.full, full.clearance.status]).toEqual([true, 'ok']);
    expect(new Set(full.records.map((x: { kind: string }) => x.kind))).toEqual(new Set(['injury', 'clearance']));
    const summary = (await w.coach.get(r.medicalRoute, pk())).data;
    expect([summary.full, 'records' in summary]).toEqual([false, false]);
    expect(summary.limits).toEqual([{ load_limit: 'Без прыжковой работы', until: injury.until }]);
    expect(JSON.stringify(summary)).not.toContain('Растяжение');
    expect((await w.outsider.get(r.medicalRoute, pk())).status).toBe(403);
    const row = (await w.coach.get(r.membersRoute)).data[0];
    expect([row.clearance.status, row.limits]).toEqual(['ok', 1]);
  });

  it('clearance needs a term; an expired one shows expired', async () => {
    expect((await w.doctor.post(r.medicalAddRoute, { kind: 'clearance', date: TODAY }, pk())).status).toBe(400);
    expect((await w.doctor.post(r.medicalAddRoute, { kind: 'illness', date: TODAY, until: dayFrom(-1) }, pk())).status).toBe(400);
    expect((await w.doctor.post(r.medicalAddRoute, { kind: 'clearance', date: dayFrom(-400), until: dayFrom(-35) }, pk())).status).toBe(201);
    expect((await w.doctor.get(r.medicalRoute, pk())).data.clearance.status).toBe('expired');
    expect((await w.coach.get(r.medicalRoute, pk())).data.limits).toEqual([]);
  });

  it('the doctor deletes a record', async () => {
    const rec = (await w.doctor.post(r.medicalAddRoute, { kind: 'umo', date: TODAY, title: 'Годен' }, pk())).data;
    expect((await w.coach.delete(r.medicalDeleteRoute, { pk: rec.id })).status).toBe(403);
    expect((await w.doctor.delete(r.medicalDeleteRoute, { pk: rec.id })).status).toBe(204);
    expect((await w.doctor.get(r.medicalRoute, pk())).data.records).toEqual([]);
  });
});

describe('training plan', () => {
  it('by the coach, with progress', async () => {
    const period = { starts_on: dayFrom(-10), ends_on: dayFrom(80), goal: 'Отбор на чемпионат Азии' };
    expect((await w.doctor.post(r.planCreateRoute, period, pk())).status).toBe(403);
    expect((await w.doctor.get(r.plansRoute, pk())).status).toBe(403);
    expect((await w.coach.post(r.planCreateRoute, { ...period, ends_on: dayFrom(-20) }, pk())).status).toBe(400);
    const plan = (await w.coach.post(r.planCreateRoute, period, pk())).data;
    const camp = await w.coach.post(r.eventCreateRoute, { kind: 'camp', title: 'УТС, Алматы', city: 'Алматы', starts_on: TODAY, ends_on: dayFrom(10) });
    expect(camp.status).toBe(201);
    const items = { pk: plan.id };
    expect((await w.coach.post(r.planItemAddRoute, { kind: 'camp', title: 'УТС' }, items)).status).toBe(400);
    const ids = [];
    for (const d of [{ kind: 'work', title: 'Подача: короткая под правую' }, { kind: 'camp', event_id: camp.data.id }, { kind: 'work', title: 'Кубок РК' }]) {
      ids.push((await w.coach.post(r.planItemAddRoute, d, items)).data.id);
    }
    expect((await w.coach.post(r.planItemAddRoute, { title: '  ' }, items)).status).toBe(400);
    expect((await w.coach.patch(r.planItemPatchRoute, { done: true }, { pk: ids[0] })).data.done).toBe(true);
    const plans = (await w.coach.get(r.plansRoute, pk())).data;
    expect([plans[0].done, plans[0].total]).toEqual([1, 3]);
    expect((await w.coach.get(r.membersRoute)).data[0].plan).toEqual({ plan_id: plan.id, done: 1, total: 3, status: 'draft' });
    const campItem = plans[0].items.find((i: { kind: string }) => i.kind === 'camp');
    expect([campItem.title, campItem.due]).toEqual(['УТС, Алматы', TODAY]);
    expect('plan' in (await w.doctor.get(r.membersRoute)).data[0]).toBe(false);
    expect((await w.coach.delete(r.planItemDeleteRoute, { pk: ids[2] })).status).toBe(204);
    expect((await w.coach.get(r.plansRoute, pk())).data[0].total).toBe(2);
  });
});
