import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingentry as entries, ratingRatingprofile as profiles } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { enroll, knownParams, play, RATING_TABLES, tournament } from '../testing/rating';
import { analyticsRoute, analyze, bandOf, diffFromExpected, type AnalyticsRow } from './analytics';
import { applyTournament, getOrCreateProfile } from './services';

/* Аналитика спортсмена ✳ (30.11.2026, flows/14 Э14.6; RATING.md «Аналитика спортсмена»): сводки из
   рейтинговой истории считает сервер, и числа во всех блоках сходятся. */

withTestDatabase(RATING_TABLES);

const row = (o: Partial<AnalyticsRow> & Pick<AnalyticsRow, 'occurredAt'>): AnalyticsRow => ({
  kind: 'match', tournamentId: 't1', tournamentName: 'Кубок', won: true, before: '20.00', delta: '0.50', after: '20.50',
  opponentBefore: '20.00', expected: '0.5000', d: '15.00', ...o,
});

describe('bands', () => {
  it.each([
    [15, 'much_stronger'], [10, 'much_stronger'], [9.99, 'stronger'], [3, 'stronger'], [2.99, 'equal'], [0, 'equal'],
    [-2.99, 'equal'], [-3, 'weaker'], [-9.99, 'weaker'], [-10, 'much_weaker'], [null, 'unknown'],
  ] as const)('difference %s → %s', (diff, band) => {
    expect(bandOf(diff)).toBe(band);
  });

  it('the difference is recovered from the expected share (п. 9.3)', () => {
    // E = 1 / (1 + 10^(5/15)) — соперник сильнее на 5.
    const e = 1 / (1 + Math.pow(10, 5 / 15));
    expect(diffFromExpected(e, 15)).toBeCloseTo(5, 6);
    expect(diffFromExpected(0.5, 15)).toBeCloseTo(0, 9);
    expect(diffFromExpected(1, 15)).toBeNull();
  });
});

describe('analyze', () => {
  const history: AnalyticsRow[] = [
    row({ occurredAt: '2025-12-10', tournamentId: 'a', tournamentName: 'Декабрь', won: true, delta: '0.40', after: '20.40', opponentBefore: '32.00' }),
    row({ occurredAt: '2025-12-10', tournamentId: 'a', tournamentName: 'Декабрь', won: false, delta: '-0.20', after: '20.20', opponentBefore: '21.00' }),
    row({ occurredAt: '2026-03-05', tournamentId: 'b', tournamentName: 'Март', won: false, delta: '-0.30', after: '19.90', opponentBefore: '24.00' }),
    row({ occurredAt: '2026-03-05', tournamentId: 'b', tournamentName: 'Март', won: true, delta: '0.10', after: '20.00', opponentBefore: '10.00' }),
    row({ occurredAt: '2026-03-05', tournamentId: 'b', tournamentName: 'Март', kind: 'prize', won: null, delta: '0.05', after: '20.05', opponentBefore: null }),
    // Соперник без своей строки — сила по ожидаемой доле: E 0,8 → разница −9,03, «слабее на 3–10».
    row({ occurredAt: '2026-05-20', tournamentId: 'c', tournamentName: 'Май', won: true, delta: '0.12', after: '20.17', opponentBefore: null, expected: '0.8000' }),
    row({ occurredAt: '2026-05-21', tournamentId: 'c', tournamentName: 'Май', won: true, delta: '0.15', after: '20.32', opponentBefore: null, expected: null }),
  ];

  it('all history: totals, months, bands and tournaments agree', () => {
    const a = analyze(history, null);
    expect(a.seasons).toEqual([2026, 2025]);
    expect(a.totals).toEqual({ matches: 6, wins: 4, losses: 2, tournaments: 3, delta: '0.32' });
    expect(a.months).toEqual([
      { month: '2025-12', wins: 1, losses: 1 }, { month: '2026-03', wins: 1, losses: 1 }, { month: '2026-05', wins: 2, losses: 0 },
    ]);
    const bands = Object.fromEntries(a.bands.map((b) => [b.key, [b.wins, b.losses]]));
    expect(bands).toEqual({ much_stronger: [1, 0], stronger: [0, 1], equal: [0, 1], weaker: [1, 0], much_weaker: [1, 0], unknown: [1, 0] });
    expect(a.tournaments.map((t) => [t.name, t.wins, t.losses, t.delta, t.after])).toEqual([
      ['Май', 2, 0, '0.27', '20.32'], ['Март', 1, 1, '-0.15', '20.05'], ['Декабрь', 1, 1, '0.20', '20.20'],
    ]);
    // Сходятся: сумма по месяцам, по силе и по турнирам — те же победы и поражения, что в итоге.
    for (const parts of [a.months, a.bands, a.tournaments]) {
      expect(parts.reduce((s, p) => s + p.wins, 0)).toBe(a.totals.wins);
      expect(parts.reduce((s, p) => s + p.losses, 0)).toBe(a.totals.losses);
    }
  });

  it('form: the last ten in order and the current streak', () => {
    const a = analyze(history, null);
    expect(a.form).toEqual({ last: ['W', 'L', 'L', 'W', 'W', 'W'], streak: { kind: 'W', length: 3 } });
    const long = Array.from({ length: 12 }, (_, i) => row({ occurredAt: `2026-01-${String(i + 1).padStart(2, '0')}`, won: i < 10 ? i % 2 === 0 : false }));
    const f = analyze(long, null).form;
    expect(f.last).toHaveLength(10);
    expect(f.streak).toEqual({ kind: 'L', length: 3 });
  });

  it('a season is a calendar year; the «unknown» band is hidden when empty', () => {
    const a = analyze(history, 2025);
    expect(a.totals).toEqual({ matches: 2, wins: 1, losses: 1, tournaments: 1, delta: '0.20' });
    expect(a.bands.map((b) => b.key)).not.toContain('unknown');
    expect(a.seasons).toEqual([2026, 2025]);
    expect(analyze([], null)).toMatchObject({ seasons: [], totals: { matches: 0, wins: 0, losses: 0, tournaments: 0, delta: '0.00' }, form: { last: [], streak: null } });
  });
});

describe('analytics route', () => {
  beforeEach(async () => { await knownParams(); });

  it('the opponent rating comes from his row of the same match: a much stronger opponent beaten', async () => {
    const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
    const me = await makeUser({ name: 'Я' });
    const strong = await makeUser({ name: 'Сильный' });
    const equal = await makeUser({ name: 'Равный' });
    await getOrCreateProfile(db(), me.id, { origin: 'legacy', legacy: 20 });
    await getOrCreateProfile(db(), strong.id, { origin: 'legacy', legacy: 40 });
    await getOrCreateProfile(db(), equal.id, { origin: 'legacy', legacy: 21 });
    const t = await tournament(admin.id, { name: 'Кубок РК', status: 'finished', isRating: true, startsAt: '2026-06-10T10:00:00+05:00' });
    for (const u of [me, strong, equal]) await enroll(t.id, u.id);
    await play(t.id, me.id, strong.id, 3, 2, 1);
    await play(t.id, equal.id, me.id, 3, 1, 2);
    await applyTournament(db(), t);
    // Без ожидаемой доли запасного пути нет: полосы обязаны прийти из строк соперников.
    const [mine] = await db().select().from(profiles).where(eq(profiles.userId, me.id));
    await db().update(entries).set({ expected: null }).where(eq(entries.profileId, mine.id));

    const res = await callJson(analyticsRoute, { user: me.id, params: { userId: me.id } });
    expect(res.status).toBe(200);
    const bands = Object.fromEntries(res.data.bands.map((b: { key: string; wins: number; losses: number }) => [b.key, [b.wins, b.losses]]));
    expect(bands.much_stronger).toEqual([1, 0]);
    expect(bands.equal).toEqual([0, 1]);
    expect(bands.unknown).toBeUndefined();
    expect(res.data.totals).toMatchObject({ matches: 2, wins: 1, losses: 1, tournaments: 1 });
    expect(res.data.tournaments[0]).toMatchObject({ id: t.id, name: 'Кубок РК', wins: 1, losses: 1 });
    const [card] = await db().select().from(profiles).where(eq(profiles.userId, me.id));
    expect(res.data.rating).toBe(card.value);
    expect(res.data.tournaments[0].after).toBe(card.value);
  });

  it('no card — 404; a removed card — only the chairman', async () => {
    const u = await makeUser({ name: 'Без карточки' });
    expect((await callJson(analyticsRoute, { user: u.id, params: { userId: u.id } })).status).toBe(404);
    await getOrCreateProfile(db(), u.id);
    await db().update(profiles).set({ removedAt: new Date().toISOString() }).where(eq(profiles.userId, u.id));
    expect((await callJson(analyticsRoute, { user: u.id, params: { userId: u.id } })).status).toBe(404);
    const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
    expect((await callJson(analyticsRoute, { user: chair.id, params: { userId: u.id } })).status).toBe(200);
  });
});
