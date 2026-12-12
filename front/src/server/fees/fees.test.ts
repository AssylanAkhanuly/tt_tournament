import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import {
  auditEntry, clubsClub, leagueLeaguedivision, leagueLeagueseason, leagueTeam, leagueTeammember, notificationsNotification,
  ratingRatingprofile as profiles, tournamentsTournamenttemplate as templates, usersRole,
} from '../db/schema';
import { db } from '../db/client';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { RATING_TABLES } from '../testing/rating';
import * as core from '../tournaments/core';
import * as roster from '../tournaments/roster';
import * as r from './routes';
import * as svc from './service';

/* Годовой взнос спортсмена через ручки ✳ (08.12.2026; роль 2 по карте ролей, FEES.md). Платёж один — годовой взнос
   спортсмена: экономист задаёт сумму с основанием; незаданный взнос ничего не блокирует; заданный блокирует заявку на
   турнир с флагом взноса («не оплачен регистрационный взнос»), а не регистрацию; квитанция спортсмена — на проверку;
   три действия карты — подтвердить, подтвердить с пометкой, отказать с причиной — и вручную, без квитанции. */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttemplate', 'fee_kind', 'fee_payment', 'audit_entry', 'notifications_notification', 'clubs_club',
  'league_leagueseason', 'league_leaguedivision', 'league_team', 'league_teammember']);

const U = (path: string) => 'http://test/api/fees/' + path;
const YEAR = new Date().getFullYear();
const COACH = 'regional_head_coach';
const terms = { amount: '5000', basisTitle: 'Приказ о размере взноса', basisNumber: '12', validFrom: null };

async function athlete(name: string) {
  const u = await makeUser({ name });
  await db().insert(profiles).values({
    userId: u.id, value: '1.00', origin: 'new', startValue: '1.00', matchesPlayed: 0, wins: 0, losses: 0, noShows: 0, status: 'no_matches',
    sex: '', birthYear: 2010, birthDate: '2010-01-01', region: 'Алматы', updatedAt: new Date().toISOString(), ittfPosition: null, lastMatchAt: null, removedAt: null,
  });
  return u;
}

async function world() {
  const economist = await makeUser({ name: 'Экономистова Эльвира', roles: ['economist'] });
  const chairman = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const coach = await makeUser({ name: 'Тренеров Тимур' });
  await db().insert(usersRole).values({ id: randomUUID(), userId: coach.id, kind: COACH, scope: 'region', scopeId: null, region: 'Алматы', ageGroup: '', grantedById: null, createdAt: new Date().toISOString() });
  await db().insert(templates).values({ code: 'main_start', name: 'Главный республиканский старт', category: 'main', isTeam: false, applicantKinds: [COACH], participantLimit: null, regionQuota: null, order: 1, annualFeeRequired: true });
  const res = await callJson(core.createRoute, { user: chairman.id, body: { name: 'Чемпионат РК', template: 'main_start' } });
  expect(res.data.annual_fee_required).toBe(true);
  expect((await callJson(core.publishRoute, { user: chairman.id, method: 'POST', body: {}, params: { pk: res.data.id } })).status).toBe(201);
  return { economist, chairman, coach, tid: res.data.id as string, a: await athlete('Платилов Пётр'), b: await athlete('Неплатилов Нурлан') };
}

type Fee = { id: string; year: number; amount: string; configured: boolean; basisNumber: string };
const feeOf = async (user: string) => (await callJson(r.yearRoute, { user, url: U(`year/?year=${YEAR}`) })).data as Fee;
async function configure(user: string, body: Record<string, unknown> = terms) {
  const fee = await feeOf(user);
  const res = await callJson(r.termsRoute, { user, method: 'PATCH', url: U(`year/${fee.id}/`), body, params: { pk: fee.id } });
  expect(res.status, JSON.stringify(res.data)).toBe(200);
  return res.data as Fee;
}
const act = (user: string, body: Record<string, unknown>) => callJson(r.actRoute, { user, method: 'POST', url: U('act/'), body });
const receipt = (a: { id: string }, feeId: string, file = 'fees/receipts/x.pdf') =>
  db().transaction((tx) => svc.act(tx, a as never, feeId, a.id, { do: 'receipt' }, { receiptFile: file }));
const athletes = (user: string) => callJson(r.athletesRoute, { user, url: U(`athletes/?year=${YEAR}`) });

describe('annual athlete fee', () => {
  it('one fee per year; the economist sets the sum with a basis; others are refused', async () => {
    const w = await world();
    expect((await callJson(r.yearRoute, { user: w.coach.id, url: U(`year/?year=${YEAR}`) })).status).toBe(403);
    const fee = await feeOf(w.economist.id);
    expect(fee).toMatchObject({ year: YEAR, amount: '0.00', configured: false });
    // Повторное чтение строку не плодит.
    expect((await feeOf(w.economist.id)).id).toBe(fee.id);
    const noBasis = await callJson(r.termsRoute, { user: w.economist.id, method: 'PATCH', url: U(`year/${fee.id}/`), body: { ...terms, basisTitle: '' }, params: { pk: fee.id } });
    expect([noBasis.status, noBasis.data.basisTitle]).toEqual([400, ['Укажите документ-основание.']]);
    expect(await configure(w.economist.id)).toMatchObject({ amount: '5000.00', basisNumber: '12', configured: true });
  });

  it('an unset fee blocks nothing', async () => {
    const w = await world();
    const sent = await callJson(roster.applicationsRoute, { user: w.coach.id, body: { as: COACH, athlete_ids: [w.a.id] }, params: { pk: w.tid } });
    expect(sent.status).toBe(201);
  });

  // Заявка у тренера одна (ADMISSION.md, 09.12.2026), поэтому каждый случай — со своей первой заявкой.
  it('a set and unpaid fee blocks the application; a confirmed receipt unblocks it', async () => {
    const w = await world();
    const apply = (ids: string[]) => callJson(roster.applicationsRoute, { user: w.coach.id, body: { as: COACH, athlete_ids: ids }, params: { pk: w.tid } });
    const fee = await configure(w.economist.id);
    const refused = await apply([w.b.id]);
    expect(refused.status).toBe(400);
    expect(JSON.stringify(refused.data)).toContain(`Не оплачен регистрационный взнос за ${YEAR} год.`);

    await receipt(w.b, fee.id);
    expect((await apply([w.b.id])).status).toBe(400);
    const ok = await act(w.economist.id, { kind: fee.id, payer: w.b.id, do: 'confirm' });
    expect(ok.data.payment).toMatchObject({ status: 'paid', method: 'receipt', decidedBy: 'Экономистова Эльвира', note: '' });
    expect(ok.data.payment.paidOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((await apply([w.b.id])).status).toBe(201);
  });

  it('a tournament without the annual-fee flag does not check the fee (TZ §9.2)', async () => {
    const w = await world();
    await configure(w.economist.id);
    const t = await callJson(core.updateRoute, { user: w.chairman.id, method: 'PATCH', body: { annual_fee_required: false }, params: { pk: w.tid } });
    expect([t.status, t.data.annual_fee_required]).toEqual([200, false]);
    expect((await callJson(core.publishRoute, { user: w.chairman.id, method: 'POST', body: {}, params: { pk: w.tid } })).status).toBe(201);
    expect((await callJson(roster.applicationsRoute, { user: w.coach.id, body: { as: COACH, athlete_ids: [w.b.id] }, params: { pk: w.tid } })).status).toBe(201);
  });

  it('manually, without a receipt; receipt → reject with reason → receipt again → confirm with a note; journal and notifications', async () => {
    const w = await world();
    const fee = await configure(w.economist.id);
    // Вручную: «Подтвердить» → оплачен вручную; «Отказать с причиной» снимает; у «не оплачен» — не в чем.
    const manual = await act(w.economist.id, { kind: fee.id, payer: w.b.id, do: 'confirm', amount: '4 500' });
    expect(manual.data.payment).toMatchObject({ status: 'paid', method: 'manual', methodLabel: 'Отмечено вручную', amount: '4500.00' });
    expect(manual.data.history[0].action).toBe('Отметил оплату вручную');
    expect((await act(w.economist.id, { kind: fee.id, payer: w.b.id, do: 'reject', reason: 'Ошибочная отметка' })).data.payment.status).toBe('unpaid');
    expect((await act(w.economist.id, { kind: fee.id, payer: w.b.id, do: 'reject', reason: 'x' })).data.detail).toBe('Отказывать не в чем.');

    await receipt(w.a, fee.id);
    let list = await athletes(w.economist.id);
    expect(list.data.totals).toEqual({ paid: 0, review: 1, unpaid: 1 });
    expect(list.data.rows.find((x: { payer: string }) => x.payer === w.a.id).payment).toMatchObject({ status: 'review', hasReceipt: true });

    expect((await act(w.economist.id, { kind: fee.id, payer: w.a.id, do: 'reject', reason: ' ' })).status).toBe(400);
    const rejected = await act(w.economist.id, { kind: fee.id, payer: w.a.id, do: 'reject', reason: 'Сумма не совпадает' });
    expect(rejected.data.payment).toMatchObject({ status: 'unpaid', reason: 'Сумма не совпадает' });
    const notes = await db().select().from(notificationsNotification).where(eq(notificationsNotification.userId, w.a.id));
    expect(notes.map((n) => [n.title, n.body])).toEqual([['Взнос не оплачен', 'Годовой взнос спортсмена: Сумма не совпадает']]);

    await receipt(w.a, fee.id, 'fees/receipts/y.pdf');
    expect((await act(w.economist.id, { kind: fee.id, payer: w.a.id, do: 'confirm_note', note: '' })).data.detail).toBe('Напишите пометку.');
    const confirmed = await act(w.economist.id, { kind: fee.id, payer: w.a.id, do: 'confirm_note', note: 'Сверено с выпиской' });
    expect(confirmed.data.payment).toMatchObject({ status: 'paid', method: 'receipt', note: 'Сверено с выпиской', reason: '' });
    expect(confirmed.data.history.map((h: { action: string }) => h.action)).toEqual(['Подтвердил квитанцию', 'Приложил квитанцию', 'Отказал по оплате', 'Приложил квитанцию']);

    list = await athletes(w.economist.id);
    expect(list.data.totals).toEqual({ paid: 1, review: 0, unpaid: 1 });
    const mine = await callJson(r.myRoute, { user: w.a.id, url: U(`me/?year=${YEAR}`) });
    expect(mine.data.map((f: { payment: { status: string } }) => f.payment.status)).toEqual(['paid']);
    expect((await callJson(r.receiptRoute, { user: w.coach.id, url: U(`receipt/${confirmed.data.payment.id}/`), params: { pk: confirmed.data.payment.id } })).status).toBe(404);
    // Сумма, вручную и снятие, 2 квитанции, отказ, подтверждение — 7 строк раздела «Взносы».
    expect(await db().select({ a: auditEntry.action }).from(auditEntry).where(eq(auditEntry.category, 'fees'))).toHaveLength(7);
    expect((await act(w.economist.id, { kind: fee.id, payer: w.a.id, do: 'mark' })).data.detail).toBe('Неизвестное действие.');
  });

  it('an unset fee: no debt in totals, no receipts; the economist still marks manually', async () => {
    const w = await world();
    const fee = await feeOf(w.economist.id);
    expect((await athletes(w.economist.id)).data.totals).toEqual({ paid: 0, review: 0, unpaid: 0 });
    await expect(receipt(w.a, fee.id)).rejects.toThrow('Сумма и основание этого взноса ещё не заданы.');
    // Без суммы взноса года экономист вводит сумму сам.
    expect((await act(w.economist.id, { kind: fee.id, payer: w.a.id, do: 'confirm' })).data.detail).toBe('Укажите сумму.');
    await act(w.economist.id, { kind: fee.id, payer: w.a.id, do: 'confirm', amount: '3000' });
    expect((await athletes(w.economist.id)).data.totals).toEqual({ paid: 1, review: 0, unpaid: 0 });
  });

  it('the athlete row shows the club of their league team', async () => {
    const w = await world();
    const now = new Date().toISOString();
    const seasonId = randomUUID();
    const division = randomUUID();
    const club = randomUUID();
    const team = randomUUID();
    await db().insert(leagueLeagueseason).values({ id: seasonId, year: YEAR, name: 'Сезон', registrationOpen: false, closed: false, createdAt: now });
    await db().insert(leagueLeaguedivision).values({ id: division, gender: 'm', name: 'Суперлига', level: 1, seasonId });
    await db().insert(clubsClub).values({ id: club, name: 'Алмалы', description: '', createdAt: now });
    await db().insert(leagueTeam).values({ id: team, name: 'Алмалы-1', clubId: club, divisionId: division, status: 'approved', decisionComment: '', createdAt: now });
    await db().insert(leagueTeammember).values({ teamId: team, userId: w.a.id, createdAt: now });
    const list = await athletes(w.economist.id);
    expect(list.data.rows.map((x: { name: string; club: string }) => [x.name, x.club])).toEqual([['Неплатилов Нурлан', ''], ['Платилов Пётр', 'Алмалы']]);
  });
});
