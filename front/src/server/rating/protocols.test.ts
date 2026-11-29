import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingentry as entries, tournamentsTournamentparticipant as parts } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { card, enroll, knownParams, play, RATING_TABLES, reload, tournament, x } from '../testing/rating';
import * as r from './routes';
import * as s from './services';

/* Перенос back/rating/tests/test_protocols.py ✳ (29.11.2026): уровень и места при утверждении, отмена
   прежних строк, отказ при более поздних изменениях, страница протокола и предпросмотр без записи. */

withTestDatabase(RATING_TABLES);
beforeEach(knownParams);

async function athlete(name: string, legacy = 20) {
  const u = await makeUser({ name });
  await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy });
  return u;
}
const chairman = () => makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });

async function withMatch(aId: string, bId: string, level = 'republic', name = 'Кубок') {
  const t = await tournament(aId, { level, name });
  await enroll(t.id, aId);
  await enroll(t.id, bId);
  await play(t.id, aId, bId);
  await s.applyTournament(x(), t);
  return reload(t.id);
}
const value = async (id: string) => (await card(id)).value;
type T = Awaited<ReturnType<typeof reload>>;
const set = (t: T, level: string, places: Record<string, number> = {}, noThirdPlaceMatch = false) =>
  s.setProtocol(x(), t, { level, places, noThirdPlaceMatch });
const placeOf = async (tid: string, uid: string) =>
  (await db().select().from(parts).where(and(eq(parts.tournamentId, tid), eq(parts.userId, uid))))[0].place;

describe('approval: level and places', () => {
  it('a new level changes C and recalculates from the pre-tournament value', async () => {
    const a = await athlete('Победитель');
    const b = await athlete('Соперник');
    const t = await withMatch(a.id, b.id);
    expect(await value(a.id)).toBe('20.30');
    await set(t, 'top');
    expect(await value(a.id)).toBe('20.36');
    expect(await value(b.id)).toBe('19.64');
    expect((await reload(t.id)).level).toBe('top');
  });

  it('a place gives P', async () => {
    const a = await athlete('Победитель');
    const b = await athlete('Соперник');
    const t = await withMatch(a.id, b.id);
    await set(t, 'republic', { [a.id]: 1 });
    expect(await value(a.id)).toBe('20.36');
    expect(await placeOf(t.id, a.id)).toBe(1);
  });

  it('previous rows stay, reverted', async () => {
    const a = await athlete('Победитель');
    const b = await athlete('Соперник');
    const t = await withMatch(a.id, b.id);
    await set(t, 'top');
    const rows = await db().select().from(entries).where(eq(entries.tournamentId, t.id));
    expect(rows.filter((e) => e.isReverted)).toHaveLength(2);
    expect(rows.filter((e) => !e.isReverted)).toHaveLength(2);
  });

  it('refused if the athletes had later changes; nothing changes', async () => {
    const a = await athlete('Победитель');
    const b = await athlete('Соперник');
    const c = await athlete('Третий');
    const first = await withMatch(a.id, b.id, 'republic', 'Первый');
    await withMatch(a.id, c.id, 'republic', 'Второй');
    await expect(set(first, 'top')).rejects.toThrow(/другие/);
    expect((await reload(first.id)).level).toBe('republic');
  });

  it('an unknown level and a place for a non-participant are rejected', async () => {
    const a = await athlete('Победитель');
    const b = await athlete('Соперник');
    const stranger = await athlete('Чужой');
    const t = await withMatch(a.id, b.id);
    await expect(set(t, 'galaxy')).rejects.toThrow(/Уровень/);
    await expect(set(t, 'top', { [stranger.id]: 1 })).rejects.toThrow(/участник/);
  });

  it('no two first places; two thirds only without a bronze match', async () => {
    const a = await athlete('А');
    const b = await athlete('Б');
    const t = await withMatch(a.id, b.id);
    await expect(set(t, 'top', { [a.id]: 1, [b.id]: 1 })).rejects.toThrow(/1 место/);
    const two = { [a.id]: 3, [b.id]: 3 };
    await expect(set(t, 'top', two)).rejects.toThrow(/3 место/);
    await set(t, 'top', two, true);
    expect(await db().select().from(parts).where(and(eq(parts.tournamentId, t.id), eq(parts.place, 3)))).toHaveLength(2);
  });
});

describe('protocols API', () => {
  it('only for the chairman', async () => {
    expect((await callJson(r.protocolsRoute)).status).toBe(401);
    const staff = await makeUser({ isStaff: true });
    expect((await callJson(r.protocolsRoute, { user: staff.id })).status).toBe(403);
  });

  it('list and approval through the API', async () => {
    const a = await athlete('Победитель');
    const b = await athlete('Соперник');
    const t = await withMatch(a.id, b.id, 'republic', 'Кубок области');
    const ch = await chairman();
    const list = await callJson(r.protocolsRoute, { user: ch.id });
    const row = list.data.find((p: { id: string }) => p.id === t.id);
    expect([row.name, row.level, row.applied]).toEqual(['Кубок области', 'republic', true]);
    expect(new Set(row.participants.map((p: { name: string }) => p.name))).toEqual(new Set(['Победитель', 'Соперник']));
    const d = await callJson(r.approveRoute, { user: ch.id, body: { level: 'top', places: { [a.id]: 1 }, no_third_place_match: false }, params: { pk: t.id } });
    expect(d.status).toBe(200);
    expect(d.data.level).toBe('top');
    expect(await value(a.id)).toBe('20.43');
  });

  it('the protocol page shows participants and matches', async () => {
    const a = await athlete('Победитель');
    const b = await athlete('Соперник');
    const t = await withMatch(a.id, b.id);
    const page = await callJson(r.protocolRoute, { user: (await chairman()).id, params: { pk: t.id } });
    expect(page.status).toBe(200);
    expect(page.data.blocked).toBeNull();
    const winner = page.data.participants.find((p: { name: string }) => p.name === 'Победитель');
    expect([winner.before, winner.change, winner.after]).toEqual(['20.00', '0.30', '20.30']);
    const [m] = page.data.matches;
    expect([m.a_name, m.score, m.b_name, m.counted]).toEqual(['Победитель', '3:1', 'Соперник', true]);
    expect([m.a.delta, m.b.delta, m.a.c]).toEqual(['0.30', '-0.30', '1.00']);
  });

  it('the preview shows new numbers and saves nothing', async () => {
    const a = await athlete('Победитель');
    const b = await athlete('Соперник');
    const t = await withMatch(a.id, b.id);
    const pr = await callJson(r.protocolPreviewRoute, { user: (await chairman()).id, body: { level: 'top', places: { [a.id]: 1 }, no_third_place_match: false }, params: { pk: t.id } });
    expect(pr.status).toBe(200);
    expect(pr.data.participants.find((p: { name: string }) => p.name === 'Победитель').change).toBe('0.43');
    expect(pr.data.level).toBe('top');
    expect(await value(a.id)).toBe('20.30');
    expect((await reload(t.id)).level).toBe('republic');
    expect(await placeOf(t.id, a.id)).toBeNull();
  });

  it('the preview names the refusal reason', async () => {
    const a = await athlete('Победитель');
    const b = await athlete('Соперник');
    const c = await athlete('Третий');
    const first = await withMatch(a.id, b.id, 'republic', 'Первый');
    await withMatch(a.id, c.id, 'republic', 'Второй');
    const ch = await chairman();
    expect((await callJson(r.protocolRoute, { user: ch.id, params: { pk: first.id } })).data.blocked).toMatch(/другие/);
    expect((await callJson(r.protocolPreviewRoute, { user: ch.id, body: { level: 'top', places: {} }, params: { pk: first.id } })).data.blocked).toMatch(/другие/);
  });
});
