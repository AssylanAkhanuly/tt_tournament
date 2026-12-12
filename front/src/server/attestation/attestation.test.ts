import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { attestationAttempt, attestationSettings, usersRole } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { tournament } from '../testing/rating';
import * as roster from '../tournaments/roster';
import * as ratingRoutes from '../referees/routes';
import * as r from './routes';

/* Аттестация судей через ручки ✳ (08.12.2026; REFEREES.md «Аттестация»): администратор ведёт базу и настройки;
   судья сдаёт тест — верные ответы до завершения не видны, балл считает сервер; вернулся к брошенному тесту —
   попытка сгорела; попытки кончились — администратор добавляет; просроченный допуск закрывает заявку на
   судейство; несданный тест — −1 в S3 рейтинга. */

withTestDatabase([
  'users_user', 'users_role', 'attestation_topic', 'attestation_question', 'attestation_attempt', 'attestation_grant', 'audit_entry',
  'notifications_notification', 'tournaments_tournament', 'tournaments_refereeapplication', 'referee_document', 'clubs_clubadmin',
]);

const U = (path: string) => 'http://test/api/attestation/' + path;

async function referee(name: string) {
  const u = await makeUser({ name, roles: [] });
  await db().insert(usersRole).values({ id: randomUUID(), userId: u.id, kind: 'referee', scope: 'system', scopeId: null, region: 'Алматы', ageGroup: '', grantedById: null, createdAt: new Date().toISOString() });
  return u;
}

/** База: тема «Правила» (квота 2) и «Жесты» (квота 1); верный вариант — всегда первый (0). */
async function bank(adminId: string) {
  await db().insert(attestationSettings).values({ id: 1, passScore: 2, attempts: 2, minutes: 40, validityMonths: 12, remindDays: 30 })
    .onConflictDoUpdate({ target: attestationSettings.id, set: { passScore: 2, attempts: 2 } });
  for (const [title, quota, count] of [['Правила', 2, 3], ['Жесты', 1, 1]] as const) {
    const t = await callJson(r.topicCreateRoute, { user: adminId, method: 'POST', url: U('topics/'), body: { title, quota } });
    expect(t.status).toBe(201);
    for (let i = 0; i < count; i++) {
      const q = await callJson(r.questionsRoute.POST, {
        user: adminId, method: 'POST', url: U('questions/'),
        body: { topicId: t.data.id, text: `${title} ${i + 1}?`, options: ['верно', 'нет', 'нет', 'нет'], correct: 0, explanation: 'Правила ITTF' },
      });
      expect(q.status).toBe(201);
    }
  }
}

describe('referee attestation', () => {
  it('admin builds the bank; the referee passes; the right answers stay hidden until the end', async () => {
    const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
    const ref = await referee('Судья');
    expect((await callJson(r.topicCreateRoute, { user: ref.id, method: 'POST', url: U('topics/'), body: { title: 'X' } })).status).toBe(403);
    await bank(admin.id);

    const before = await callJson(r.meRoute, { user: ref.id, url: U('me/') });
    expect(before.data).toMatchObject({ total: 3, attemptsLeft: 2, clearance: { state: 'none' }, canApply: true });
    expect(before.data.topics).toEqual([{ title: 'Правила', quota: 2, questions: 3 }, { title: 'Жесты', quota: 1, questions: 1 }]);

    const started = await callJson(r.startRoute, { user: ref.id, method: 'POST', url: U('me/start/') });
    expect(started.status).toBe(201);
    expect(started.data.questions).toHaveLength(3);
    expect(JSON.stringify(started.data.questions)).not.toContain('correct');
    // Тема — подписью над вопросом («Вопрос 1 из 3 · Правила»).
    expect(started.data.questions.map((q: { topic: string }) => q.topic).sort()).toEqual(['Жесты', 'Правила', 'Правила']);

    // Два верных из трёх — порог 2: сдано.
    const ids: string[] = started.data.questions.map((q: { id: string }) => q.id);
    const done = await callJson(r.finishRoute, { user: ref.id, method: 'POST', url: U('me/finish/'), body: { attempt: started.data.attempt.id, answers: { [ids[0]]: 0, [ids[1]]: 0, [ids[2]]: 2 } } });
    expect(done.status).toBe(200);
    expect(done.data).toMatchObject({ status: 'passed', score: 2, total: 3, passScore: 2 });
    expect(done.data.review[2]).toMatchObject({ correct: 0, answer: 2, explanation: 'Правила ITTF' });
    expect(done.data.review[2].topic).toBe(started.data.questions[2].topic);

    const after = await callJson(r.meRoute, { user: ref.id, url: U('me/') });
    expect(after.data.clearance.state).toBe('valid');
    expect(after.data.attemptsLeft).toBe(2);
  });

  it('coming back to an unfinished test loses the attempt; out of attempts — the admin adds one', async () => {
    const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
    const ref = await referee('Судья');
    await bank(admin.id);

    await callJson(r.startRoute, { user: ref.id, method: 'POST', url: U('me/start/') });
    // Перезагрузка страницы — браузер тест потерял: попытка сгорела.
    const back = await callJson(r.meRoute, { user: ref.id, url: U('me/') });
    expect(back.data.history[0]).toMatchObject({ status: 'lost', score: 0 });
    expect(back.data.attemptsLeft).toBe(1);

    const second = await callJson(r.startRoute, { user: ref.id, method: 'POST', url: U('me/start/') });
    const failed = await callJson(r.finishRoute, { user: ref.id, method: 'POST', url: U('me/finish/'), body: { attempt: second.data.attempt.id, answers: {} } });
    expect(failed.data).toMatchObject({ status: 'failed', score: 0 });

    // Сгоревшая и несданная — по −1 в S3 рейтинга судей (Таблица 3 Положения).
    const card = await callJson(ratingRoutes.refereeRatingRoute, { user: admin.id, url: `http://test/api/referees/${ref.id}/rating/`, params: { pk: ref.id } });
    expect(card.data.s3).toBe(-2);
    expect(card.data.lines.filter((l: { title: string }) => l.title === 'Тест аттестации не сдан')).toHaveLength(2);

    const refused = await callJson(r.startRoute, { user: ref.id, method: 'POST', url: U('me/start/') });
    expect([refused.status, refused.data.detail]).toEqual([400, 'Попытки закончились — новую добавляет администратор федерации.']);

    expect((await callJson(r.grantRoute, { user: ref.id, method: 'POST', url: U(`results/${ref.id}/grant/`), params: { pk: ref.id } })).status).toBe(403);
    const granted = await callJson(r.grantRoute, { user: admin.id, method: 'POST', url: U(`results/${ref.id}/grant/`), params: { pk: ref.id }, body: { note: 'Обрыв связи' } });
    expect(granted.data).toMatchObject({ attemptsLeft: 1, attempts: 2 });
    expect((await callJson(r.startRoute, { user: ref.id, method: 'POST', url: U('me/start/') })).status).toBe(201);
  });

  it('an expired clearance closes the referee application', async () => {
    const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
    const ref = await referee('Судья');
    const t = await tournament(admin.id, { name: 'Кубок', status: 'open', format: 'groups', groupSize: 4, refereeRecruitmentOpen: true });
    // Сдал два года назад — допуск на год истёк.
    await db().insert(attestationAttempt).values({
      id: randomUUID(), userId: ref.id, status: 'passed', startedAt: '2024-11-01T10:00:00+05:00', deadline: '2024-11-01T10:40:00+05:00',
      finishedAt: '2024-11-01T10:30:00+05:00', questionIds: [], answers: {}, score: 20, total: 20, passScore: 17,
    });
    const apply = await callJson(roster.myApplicationPostRoute, { user: ref.id, body: { positions: ['referee'] }, params: { pk: t.id } });
    expect([apply.status, apply.data.detail]).toEqual([400, 'Аттестация просрочена — пройдите тест.']);

    // Свежая сдача снимает запрет.
    await db().update(attestationAttempt).set({ finishedAt: new Date().toISOString() }).where(eq(attestationAttempt.userId, ref.id));
    expect((await callJson(roster.myApplicationPostRoute, { user: ref.id, body: { positions: ['referee'] }, params: { pk: t.id } })).status).toBe(201);
  });
});
