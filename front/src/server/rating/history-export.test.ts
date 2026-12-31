import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingentry as entries, ratingRatingprofile as profiles } from '../db/schema';
import { localToday } from '../http/drf';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { call } from '../testing/http';
import { enroll, knownParams, play, RATING_TABLES, tournament, x } from '../testing/rating';
import { attachmentName, readSheet } from '../testing/xlsx';
import * as r from './routes';
import * as s from './services';

/* Выгрузка в Excel истории карточки и изменений рейтинга по турниру ✳ (30.11.2026) — тем же сервером, что
   и лист (`export/`): файл открывается и сверяется по ячейкам. */

withTestDatabase(RATING_TABLES);
beforeEach(knownParams);

async function athlete(name: string, legacy: number, over: Partial<typeof profiles.$inferInsert> = {}) {
  const u = await makeUser({ name });
  const p = await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy });
  if (Object.keys(over).length) await db().update(profiles).set(over).where(eq(profiles.id, p.id));
  return u;
}
const chairman = () => makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
const round2 = (v: number) => Math.round(v * 100) / 100;
/** Excel-день (от 30.12.1899) из `ГГГГ-ММ-ДД`. */
const serial = (d: string) => Math.round((Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86_400_000);

/** Два спортсмена, один турнир с матчем 3:1, исправление второму. */
async function scene() {
  const ch = await chairman();
  const a = await athlete('Абдиров Ерлан', 40, { birthYear: 1999, region: 'Шымкент' });
  const b = await athlete('Ким Виктор', 30, { birthYear: 2005, region: 'Астана' });
  const t = await tournament(ch.id, { name: 'Кубок РК', startsAt: '2026-10-05T07:00:00Z' });
  await enroll(t.id, a.id);
  await enroll(t.id, b.id);
  await play(t.id, a.id, b.id, 3, 1);
  await s.applyTournament(x(), t, ch.id);
  await s.registerCorrection(x(), b.id, 31, 'Опечатка в протоколе', ch.id);
  return { ch, a, b, t };
}

describe('GET <user_id>/export/ — history of the card', () => {
  it('the card table columns, newest first, numbers as numbers, the date as a date', async () => {
    const { a, b } = await scene();
    expect((await call(r.cardExportRoute, { params: { userId: b.id }, url: 'http://test/' })).status).toBe(401); // гость профиль игрока не смотрит
    const res = await call(r.cardExportRoute, { user: a.id, params: { userId: b.id }, url: `http://test/api/rating/${b.id}/export/` });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const name = attachmentName(res.headers.get('Content-Disposition'));
    expect(name.ascii).toBe(`rating-history-${localToday()}.xlsx`);
    expect(name.utf8).toBe(`КИМ Виктор — история рейтинга ${localToday()}.xlsx`);
    const rows = readSheet(Buffer.from(await res.arrayBuffer()));
    expect(rows[0]).toEqual(['Дата', 'Турнир или основание', 'Соперник', 'Счёт', 'До', 'Изменение', 'После', 'E', 'K', 'C', 'P', 'Основание']);
    const live = await db().select().from(entries).where(eq(entries.profileId, (await s.getOrCreateProfile(x(), b.id)).id));
    const match = live.find((e) => e.kind === 'match')!;
    // Порядок — как на карточке: по дате записи, новые первыми (старт датирован днём заведения).
    expect(rows.slice(1)).toEqual([
      [serial(localToday()), 'Исправление', null, null, Number(match.after), round2(31 - Number(match.after)), 31, null, null, null, null, 'Опечатка в протоколе'],
      [serial(localToday()), 'Стартовое значение', null, null, 0, 30, 30, null, null, null, null, null],
      [serial('2026-10-05'), 'Кубок РК', 'Абдиров Ерлан', match.score, 30, Number(match.delta), Number(match.after), Number(match.expected), Number(match.k), Number(match.c), Number(match.p), null],
    ]);
    expect(match.score).toBe('1:3');
    expect(Number(match.delta)).toBeLessThan(0);
  });

  it('reverted rows are not in the file', async () => {
    const { a, t, ch } = await scene();
    await s.revertTournament(x(), t, ch.id);
    const res = await call(r.cardExportRoute, { user: a.id, params: { userId: a.id }, url: `http://test/api/rating/${a.id}/export/` });
    const rows = readSheet(Buffer.from(await res.arrayBuffer()));
    expect(rows.slice(1).map((row) => row[1])).toEqual(['Стартовое значение']);
  });

  it('a removed card is exported only to the chairman, like the card itself', async () => {
    const { a, b, ch } = await scene();
    await s.removeProfile(x(), a.id, '', ch.id);
    expect((await call(r.cardExportRoute, { user: b.id, params: { userId: a.id }, url: 'http://test/' })).status).toBe(404);
    expect((await call(r.cardExportRoute, { user: ch.id, params: { userId: a.id }, url: 'http://test/' })).status).toBe(200);
    expect((await call(r.cardExportRoute, { user: b.id, params: { userId: 'nope' }, url: 'http://test/' })).status).toBe(404);
  });
});

describe('GET protocols/<id>/export/ — rating changes of a tournament', () => {
  it('participants with before, change and after; only for the chairman', async () => {
    const { ch, a, b, t } = await scene();
    expect((await call(r.protocolExportRoute, { params: { pk: t.id }, url: 'http://test/' })).status).toBe(401);
    const res = await call(r.protocolExportRoute, { user: ch.id, params: { pk: t.id }, url: `http://test/api/rating/protocols/${t.id}/export/` });
    expect(res.status).toBe(200);
    expect(attachmentName(res.headers.get('Content-Disposition')).utf8).toBe(`Кубок РК — изменения рейтинга ${localToday()}.xlsx`);
    const rows = readSheet(Buffer.from(await res.arrayBuffer()));
    expect(rows[0]).toEqual(['№', 'Фамилия Имя Отчество', 'Год рождения', 'Регион', 'Матчей', 'До', 'Изменение', 'После']);
    const delta = async (id: string) => Number((await db().select().from(entries).where(eq(entries.opponentId, id)))[0].delta);
    const da = await delta(b.id);
    const db_ = await delta(a.id);
    expect(da).toBeGreaterThan(0);
    // Порядок — по изменению, сильнейший прирост сверху.
    expect(rows.slice(1)).toEqual([
      [1, 'АБДИРОВ Ерлан', 1999, 'Шымкент', 1, 40, da, round2(40 + da)],
      [2, 'КИМ Виктор', 2005, 'Астана', 1, 30, db_, round2(30 + db_)],
    ]);
  });

  it('a tournament not counted yet — participants with empty rating cells', async () => {
    const ch = await chairman();
    const a = await athlete('Абдиров Ерлан', 40);
    const t = await tournament(ch.id, { name: 'Черновик', status: 'open' });
    await enroll(t.id, a.id);
    const res = await call(r.protocolExportRoute, { user: ch.id, params: { pk: t.id }, url: 'http://test/' });
    expect(readSheet(Buffer.from(await res.arrayBuffer())).slice(1)).toEqual([[1, 'АБДИРОВ Ерлан', null, null, 0, null, null, null]]);
  });
});
