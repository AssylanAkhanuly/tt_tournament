import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingentry as entries, ratingRatingprofile as profiles, tournamentsMatch } from '../db/schema';
import { localToday } from '../http/drf';
import { withTestDatabase } from '../testing/db';
import { card, enroll, knownParams, play, player, RATING_TABLES, tournament, x } from '../testing/rating';
import { toCents } from './decimal';
import * as s from './services';

/* Перенос back/rating/tests/test_services.py ✳ (29.11.2026): конкретные числа и инварианты — значение
   карточки равно сумме журнала, повторный пересчёт не задваивает, откат возвращает ровно то, что было. */

withTestDatabase(RATING_TABLES);
beforeEach(knownParams);

const entriesOf = async (userId: string) => {
  const p = await card(userId);
  return db().select().from(entries).where(eq(entries.profileId, p.id));
};

async function pair(level = 'republic', extra: Record<string, unknown> = {}) {
  const a = await player('А');
  const b = await player('Б');
  for (const u of [a, b]) expect((await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy: 20 })).value).toBe('20.00');
  const t = await tournament(a.id, { level, ...extra });
  return { a, b, t };
}

describe('profile (п. 6, 19)', () => {
  it('a new card starts at 1.00 with a start row', async () => {
    const u = await player();
    const p = await s.getOrCreateProfile(x(), u.id);
    expect(p.value).toBe('1.00');
    expect(p.origin).toBe('new');
    const start = (await entriesOf(u.id)).find((e) => e.kind === 'start')!;
    expect(start.delta).toBe('1.00');
  });
  it('a legacy rating carries over one to one', async () => {
    expect((await s.getOrCreateProfile(x(), (await player()).id, { origin: 'legacy', legacy: 50 })).value).toBe('50.00');
  });
  it('an ITTF start from the position (п. 17.12 example)', async () => {
    expect((await s.getOrCreateProfile(x(), (await player()).id, { origin: 'ittf', ittfPosition: 100 })).value).toBe('43.95');
  });
  it('a second call does not create a second card', async () => {
    const u = await player();
    expect((await s.getOrCreateProfile(x(), u.id)).id).toBe((await s.getOrCreateProfile(x(), u.id)).id);
    expect(await db().select().from(profiles).where(eq(profiles.userId, u.id))).toHaveLength(1);
  });
});

describe('recalculation by protocol (п. 8, 9, 13)', () => {
  it('counts a match with the level coefficient', async () => {
    const { a, b, t } = await pair('top');
    await enroll(t.id, a.id);
    await enroll(t.id, b.id);
    await play(t.id, a.id, b.id);
    expect(await s.applyTournament(x(), t)).toBe(2);
    // Равные: E 0,50, K 0,60, C 1,20 → 0,36
    expect((await card(a.id)).value).toBe('20.36');
    expect((await card(b.id)).value).toBe('19.64');
  });

  it('an amateur tournament is worth less than a republic one', async () => {
    const run = async (level: string) => {
      const { a, b, t } = await pair(level);
      await enroll(t.id, a.id);
      await enroll(t.id, b.id);
      await play(t.id, a.id, b.id);
      await s.applyTournament(x(), t);
      return (toCents((await card(a.id)).value) - 2000) / 100;
    };
    expect(await run('republic')).toBe(0.3);
    expect(await run('amateur')).toBe(0.18);
  });

  it('the place coefficient applies to the winner', async () => {
    const { a, b, t } = await pair('top');
    await enroll(t.id, a.id, 1);
    await enroll(t.id, b.id, 2);
    await play(t.id, a.id, b.id);
    await s.applyTournament(x(), t);
    expect((await card(a.id)).value).toBe('20.43'); // 0,36 × 1,20 = 0,432
  });

  it('the card value equals the sum of the journal', async () => {
    const { a, b, t } = await pair();
    await enroll(t.id, a.id);
    await enroll(t.id, b.id);
    await play(t.id, a.id, b.id, 3, 1, 1);
    await play(t.id, b.id, a.id, 3, 1, 2);
    await s.applyTournament(x(), t);
    for (const u of [a, b]) {
      const live = (await entriesOf(u.id)).filter((e) => !e.isReverted);
      expect(toCents((await card(u.id)).value)).toBe(live.reduce((sum, e) => sum + toCents(e.delta), 0));
    }
  });

  it('each history row keeps its own coefficients', async () => {
    const { a, b, t } = await pair('top');
    await enroll(t.id, a.id);
    await enroll(t.id, b.id);
    await play(t.id, a.id, b.id);
    await s.applyTournament(x(), t);
    const row = (await entriesOf(a.id)).find((e) => e.kind === 'match')!;
    expect([row.d, row.k, row.c, row.p, row.score, row.won]).toEqual(['15.00', '0.600', '1.20', '1.00', '3:1', true]);
    expect(toCents(row.before) + toCents(row.delta)).toBe(toCents(row.after));
  });

  it('a repeated recalculation does not double', async () => {
    const { a, b, t } = await pair();
    await enroll(t.id, a.id);
    await enroll(t.id, b.id);
    await play(t.id, a.id, b.id);
    await s.applyTournament(x(), t);
    const value = (await card(a.id)).value;
    expect(await s.applyTournament(x(), t)).toBe(0);
    expect((await card(a.id)).value).toBe(value);
  });

  it('a non-rating tournament is not counted', async () => {
    const { a, b, t } = await pair('republic', { isRating: false });
    await enroll(t.id, a.id);
    await enroll(t.id, b.id);
    await play(t.id, a.id, b.id);
    expect(await s.applyTournament(x(), t)).toBe(0);
    expect((await card(a.id)).value).toBe('20.00');
  });

  it('a walkover in the bracket does not go into the rating', async () => {
    const { a, b, t } = await pair();
    await enroll(t.id, a.id);
    await enroll(t.id, b.id);
    const m = await play(t.id, a.id, b.id);
    await db().update(tournamentsMatch).set({ isWalkover: true }).where(eq(tournamentsMatch.id, m.id));
    expect(await s.applyTournament(x(), t)).toBe(0);
    expect((await card(a.id)).value).toBe('20.00');
  });

  it('a newcomer’s transition period uses the higher K', async () => {
    const rookie = await player('Новичок');
    const master = await player('Мастер');
    await s.getOrCreateProfile(x(), rookie.id);
    await s.getOrCreateProfile(x(), master.id, { origin: 'legacy', legacy: 40 });
    const t = await tournament(master.id);
    await enroll(t.id, rookie.id);
    await enroll(t.id, master.id);
    await play(t.id, rookie.id, master.id);
    await s.applyTournament(x(), t);
    const row = (await entriesOf(rookie.id)).find((e) => e.kind === 'match')!;
    expect(row.transition).toBe(true);
    expect(row.k).toBe('3.000');
    expect((await card(rookie.id)).matchesPlayed).toBe(1);
  });
});

describe('rollback (п. 21.6)', () => {
  it('returns the rating and keeps the rows', async () => {
    const { a, b, t } = await pair();
    await enroll(t.id, a.id);
    await enroll(t.id, b.id);
    await play(t.id, a.id, b.id);
    await s.applyTournament(x(), t);
    expect((await card(a.id)).value).toBe('20.30');
    expect(await s.revertTournament(x(), t)).toBe(2);
    const p = await card(a.id);
    expect(p.value).toBe('20.00');
    expect(p.matchesPlayed).toBe(0);
    expect((await entriesOf(a.id)).filter((e) => e.kind === 'match' && e.isReverted)).toHaveLength(1);
  });

  it('after a rollback the tournament can be counted again', async () => {
    const { a, b, t } = await pair();
    await enroll(t.id, a.id);
    await enroll(t.id, b.id);
    const m = await play(t.id, a.id, b.id);
    await s.applyTournament(x(), t);
    await s.revertTournament(x(), t);
    await db().update(tournamentsMatch).set({ score1: 1, score2: 3, winnerId: b.id }).where(eq(tournamentsMatch.id, m.id));
    expect(await s.applyTournament(x(), t)).toBe(2);
    expect((await card(a.id)).value).toBe('19.70');
  });
});

describe('no-show (п. 15)', () => {
  it('penalties grow', async () => {
    const u = await player();
    await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy: 20 });
    for (const expected of ['19.80', '19.50', '19.00']) {
      await s.registerNoShow(x(), u.id, { reason: 'неявка' });
      expect((await card(u.id)).value).toBe(expected);
    }
  });
  it('never goes negative', async () => {
    const u = await player();
    await s.getOrCreateProfile(x(), u.id);
    for (let i = 0; i < 6; i++) await s.registerNoShow(x(), u.id);
    expect((await card(u.id)).value).toBe('0.00');
  });
  it('is recorded with its reason', async () => {
    const u = await player();
    await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy: 20 });
    const e = await s.registerNoShow(x(), u.id, { reason: 'уведомление не направлено' });
    expect([e.kind, e.reason, e.delta]).toEqual(['no_show', 'уведомление не направлено', '-0.20']);
  });
});

describe('inactivity (п. 18)', () => {
  const ago = (months: number) => {
    const d = new Date(localToday() + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() - Math.trunc(months * 30.5));
    return d.toISOString().slice(0, 10);
  };

  it('statuses by period; void after 60 months is a journal row', async () => {
    const fresh = await player('Свежий');
    const old = await player('Давний');
    const lost = await player('Забытый');
    for (const [u, m] of [[fresh, 1], [old, 30], [lost, 70]] as const) {
      const p = await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy: 30 });
      await db().update(profiles).set({ lastMatchAt: ago(m) }).where(eq(profiles.id, p.id));
    }
    await s.refreshActivity(x());
    expect((await card(fresh.id)).status).toBe('active');
    expect((await card(old.id)).status).toBe('inactive');
    const gone = await card(lost.id);
    expect([gone.status, gone.value]).toEqual(['void', '0.00']);
    expect((await entriesOf(lost.id)).some((e) => e.kind === 'void')).toBe(true);
  });

  it('an inactive athlete keeps the rating (п. 18.2)', async () => {
    const u = await player();
    const p = await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy: 42 });
    await db().update(profiles).set({ lastMatchAt: ago(30) }).where(eq(profiles.id, p.id));
    await s.refreshActivity(x());
    const after = await card(u.id);
    expect([after.status, after.value]).toEqual(['inactive', '42.00']);
  });
});

