import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { refereeDocument, usersRole } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { tournament } from '../testing/rating';
import * as r from './routes';

/* Рейтинг судей из базы ✳ (07.12.2026; TZ.md §7.2, REFEREES.md «Рейтинг судей»): наряд в завершённом турнире даёт
   S1, принятое удостоверение — S2, принятые документы — S3 и S4; рейтинг видят судьи реестра и комиссия. */

withTestDatabase(['users_user', 'users_role', 'referee_document', 'tournaments_tournament', 'clubs_clubadmin']);

async function referee(name: string, region: string) {
  const u = await makeUser({ name, roles: [] });
  await db().insert(usersRole).values({ id: randomUUID(), userId: u.id, kind: 'referee', scope: 'system', scopeId: null, region, ageGroup: '', grantedById: null, createdAt: new Date().toISOString() });
  return u;
}

async function accepted(userId: string, kind: string, title: string, points: number, eventDate: string | null, category: string | null = null) {
  await db().insert(refereeDocument).values({
    id: randomUUID(), userId, kind, title, eventDate, category, file: 'referees/documents/x.pdf', status: 'accepted',
    points: String(points), decidedAt: '2026-06-01T10:00:00+05:00', submittedAt: '2026-05-30T10:00:00+05:00',
  });
}

describe('referee rating from the database', () => {
  it('S1 from finished tournaments, S2 from the certificate, S3/S4 from documents; places; who may read', async () => {
    const chair = await makeUser({ roles: ['gsk_chairman'] });
    const a = await referee('Ахметов Арман', 'Алматы');
    const b = await referee('Борисова Белла', 'Астана');

    const cup = await tournament(chair.id, { name: 'Кубок РК', level: 'top', region: 'Астана', status: 'finished', finishedAt: '2026-05-10T12:00:00+05:00' });
    const local = await tournament(chair.id, { name: 'Первенство области', level: 'region', region: 'Алматы', status: 'finished', finishedAt: '2026-09-01T12:00:00+05:00' });
    const running = await tournament(chair.id, { name: 'Идёт', level: 'republic', region: 'Алматы', status: 'in_progress', finishedAt: null });
    await grant(a.id, 'chief_referee', 'tournament', cup.id);
    await grant(a.id, 'referee', 'tournament', cup.id); // вторая должность в том же турнире — наряд один, балл по старшей
    await grant(a.id, 'referee', 'tournament', local.id);
    await grant(a.id, 'referee', 'tournament', running.id); // не завершён — не в счёт
    await grant(a.id, 'competition_doctor', 'tournament', local.id);
    await grant(b.id, 'referee', 'tournament', cup.id);
    // Завершён без даты завершения (засев, ранние пути) — в год по окончанию, затем по началу.
    const old = await tournament(chair.id, { name: 'Старый финал', level: 'region', region: 'Астана', status: 'finished', finishedAt: null, endsAt: '2026-03-02', startsAt: '2026-03-01T05:00:00Z' });
    await grant(b.id, 'referee', 'tournament', old.id);

    await accepted(a.id, 'category', 'Удостоверение', 4, null, 'national');
    await accepted(a.id, 'seminar_offline', 'Семинар ГСК', 3, '2026-02-11');
    await accepted(a.id, 'award', 'Грамота 2025', 1, '2025-11-30');
    await accepted(b.id, 'category', 'Удостоверение', 2, null, 'first');

    const list = await callJson(r.ratingRoute, { user: b.id, url: 'http://test/api/referees/rating/?year=2026' });
    expect(list.status).toBe(200);
    expect(list.data.year).toBe(2026);
    type Row = { id: string; s1: number; s2: number; s3: number; s4: number; total: number; counted: boolean; place: number | null };
    const rowOf = (id: string) => (list.data.rows as Row[]).find((x) => x.id === id)!;
    // Кубок РК главным судьёй из Алматы в Астану: 3 × 1,5 × 1,5 = 6,75; первенство области — 1.
    expect(rowOf(a.id)).toMatchObject({ s1: 7.75, s2: 4, s3: 3, s4: 0, total: 14.75, counted: true, place: 1 });
    // Только S1 и S2 — двух категорий мало: не в зачёте, без места.
    expect(rowOf(b.id)).toMatchObject({ s1: 4, s2: 2, total: 6, counted: false, place: null });

    const card = await callJson(r.refereeRatingRoute, { user: chair.id, url: `http://test/api/referees/${a.id}/rating/?year=2026`, params: { pk: a.id } });
    expect(card.status).toBe(200);
    expect(card.data.lines.map((l: { component: string; title: string; points: number; basis: string }) => [l.component, l.title, l.points])).toEqual([
      ['S1', 'Первенство области', 1],
      ['S1', 'Кубок РК', 6.75],
      ['S3', 'Семинар ГСК', 3],
      ['S2', 'Судья национальной категории', 4],
    ]);

    // Прошлый год: только грамота и категория.
    const last = await callJson(r.refereeRatingRoute, { user: a.id, url: `http://test/api/referees/${a.id}/rating/?year=2025`, params: { pk: a.id } });
    expect([last.data.s1, last.data.s2, last.data.s4]).toEqual([0, 4, 1]);

    const outsider = await makeUser({ name: 'Спортсмен', roles: ['player'] });
    expect((await callJson(r.ratingRoute, { user: outsider.id, url: 'http://test/api/referees/rating/' })).status).toBe(403);
  });
});
