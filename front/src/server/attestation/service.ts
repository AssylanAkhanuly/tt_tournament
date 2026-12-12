import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, eq, inArray } from 'drizzle-orm';

import { actingRole, audit } from '../audit/log';
import type { User } from '../auth/session';
import { fileUrl } from '../files/storage';
import type { Exec } from '../db/client';
import {
  attestationAttempt as attempts, attestationGrant as grants, attestationQuestion as questions, attestationSettings as settingsT,
  attestationTopic as topics, notificationsNotification as notes, usersUser,
} from '../db/schema';
import { isoPy, nowMicro } from '../http/drf';
import { registry } from '../referees/registry';
import {
  AttestationError, attemptsLeft, canApply, DEFAULT_SETTINGS, drawQuestions, penalties, scoreAnswers, settleAttempt, statusOf,
  type AttemptLike, type AttemptStatus, type Clearance, type PenaltyLine, type Settings,
} from './rules';

/* Аттестация судей — данные и действия ✳ (08.12.2026; REFEREES.md «Аттестация»). Правила — `rules.ts`, здесь база:
   настройки, база вопросов, попытки и добавленные попытки. Верные ответы с сервера уходят только в разборе
   завершённой попытки; в идущем тесте браузер их не видит. */

type AttemptRow = typeof attempts.$inferSelect;

const like = (a: AttemptRow): AttemptLike => ({ status: a.status as AttemptStatus, startedAt: isoPy(a.startedAt)!, deadline: isoPy(a.deadline)!, finishedAt: isoPy(a.finishedAt) });

/** Запас на дорогу ответа: «Завершить» в последнюю секунду не должен сгорать из-за сети. */
const GRACE_MS = 30_000;

export async function loadSettings(x: Exec): Promise<Settings> {
  const [row] = await x.select().from(settingsT).where(eq(settingsT.id, 1));
  return row ? { validityMonths: row.validityMonths, passScore: row.passScore, attempts: row.attempts, minutes: row.minutes, remindDays: row.remindDays } : DEFAULT_SETTINGS;
}

async function topicsWithCounts(x: Exec) {
  const list = await x.select().from(topics).orderBy(asc(topics.sort), asc(topics.createdAt));
  const active = await x.select({ topicId: questions.topicId }).from(questions).where(eq(questions.active, true));
  return list.map((t) => ({ id: t.id, title: t.title, quota: t.quota, sort: t.sort, questions: active.filter((q) => q.topicId === t.id).length }));
}

/** Попытки судьи; брошенные (время вышло или `reentry` — судья вернулся к экрану, браузер тест потерял) сгорают. */
async function settledAttempts(x: Exec, userId: string, reentry: boolean, now = new Date()) {
  const rows = await x.select().from(attempts).where(eq(attempts.userId, userId)).orderBy(asc(attempts.startedAt));
  for (const a of rows) {
    if (a.status !== 'in_progress') continue;
    if (settleAttempt(like(a), now, reentry) === 'lost') {
      const [done] = await x.update(attempts).set({ status: 'lost', finishedAt: nowMicro(), score: 0 }).where(eq(attempts.id, a.id)).returning();
      Object.assign(a, done);
    }
  }
  return rows;
}

const grantsOf = (x: Exec, userId: string) => x.select().from(grants).where(eq(grants.userId, userId)).orderBy(asc(grants.createdAt));

/** Допуск судьи на сегодня (без побочных действий) — для заявки на судейство и рейтинга. */
export async function clearanceOf(x: Exec, userId: string, now = new Date()): Promise<Clearance> {
  const rows = await x.select().from(attempts).where(eq(attempts.userId, userId));
  return statusOf(rows.map(like), await loadSettings(x), now);
}

/** Штрафы рейтинга (S3) судей за год — для `referees/ratingData.ts`. */
export async function penaltiesFor(x: Exec, userIds: string[], year: number): Promise<Map<string, PenaltyLine[]>> {
  const out = new Map<string, PenaltyLine[]>();
  if (!userIds.length) return out;
  const s = await loadSettings(x);
  const rows = await x.select().from(attempts).where(inArray(attempts.userId, userIds));
  for (const id of userIds) out.set(id, penalties(rows.filter((r) => r.userId === id).map(like), s, year));
  return out;
}

/** Название темы по id — подпись «Вопрос N из M · тема» над вопросом. */
async function topicTitles(x: Exec) {
  return new Map((await x.select({ id: topics.id, title: topics.title }).from(topics)).map((t) => [t.id, t.title]));
}

/** Разбор завершённой попытки: вопрос, варианты, верный, свой ответ, пояснение. */
async function review(x: Exec, a: AttemptRow) {
  const ids = a.questionIds;
  const rows = ids.length ? await x.select().from(questions).where(inArray(questions.id, ids)) : [];
  const byId = new Map(rows.map((q) => [q.id, q]));
  const titles = await topicTitles(x);
  return ids.flatMap((id) => {
    const q = byId.get(id);
    return q ? [{ id, topic: titles.get(q.topicId) ?? '', text: q.text, options: q.options, correct: q.correct, answer: a.answers[id] ?? null, explanation: q.explanation, ...imagesWire(q.image, q.optionImages) }] : [];
  });
}

const attemptWire = (a: AttemptRow) => ({
  id: a.id, status: a.status, startedAt: isoPy(a.startedAt), finishedAt: isoPy(a.finishedAt), score: a.score, total: a.total, passScore: a.passScore,
});

/** Картинки вопроса наружу — адресами `/media/…`: у вопроса — `image` (или `null`), у вариантов — `optionImages` по
    номеру (`null` — без картинки); нет ни одной у вариантов — поля нет, и судья видит варианты строками. */
export function imagesWire(image: string, optionImages: string[]) {
  const opts = [0, 1, 2, 3].map((k) => fileUrl(optionImages[k] || null));
  return { image: fileUrl(image || null), ...(opts.some(Boolean) ? { optionImages: opts } : {}) };
}

/** Вопрос базы для администратора: имена файлов (их он отправляет обратно) и адреса для показа. */
export const questionWire = (q: typeof questions.$inferSelect) => ({
  ...q,
  imageUrl: fileUrl(q.image || null),
  optionImageUrls: [0, 1, 2, 3].map((k) => fileUrl(q.optionImages[k] || null)),
});

/** Экран судьи: настройки, темы с квотами, допуск, попытки, последний итог с разбором. */
export async function myState(x: Exec, user: User) {
  const s = await loadSettings(x);
  const rows = await settledAttempts(x, user.id, true);
  const clearance = statusOf(rows.map(like), s, new Date());
  const ts = await topicsWithCounts(x);
  const finished = rows.filter((a) => a.status !== 'in_progress');
  const last = finished.at(-1);
  return {
    settings: s,
    total: ts.reduce((sum, t) => sum + t.quota, 0),
    topics: ts.filter((t) => t.quota > 0).map((t) => ({ title: t.title, quota: t.quota, questions: t.questions })),
    clearance,
    canApply: canApply(clearance),
    attemptsLeft: attemptsLeft(rows.map(like), (await grantsOf(x, user.id)).map((g) => ({ createdAt: isoPy(g.createdAt)! })), s),
    history: finished.slice().reverse().map(attemptWire),
    last: last ? { ...attemptWire(last), review: await review(x, last) } : null,
  };
}

/** «Начать тест»: собрать вопросы по квотам, завести попытку со сроком. Верные ответы не уходят. */
export async function start(x: Exec, user: User, random: () => number = Math.random) {
  const s = await loadSettings(x);
  const rows = await settledAttempts(x, user.id, true);
  const left = attemptsLeft(rows.map(like), (await grantsOf(x, user.id)).map((g) => ({ createdAt: isoPy(g.createdAt)! })), s);
  if (left <= 0) throw new AttestationError('Попытки закончились — новую добавляет администратор федерации.');
  const ts = await x.select().from(topics);
  const bank = await x.select({ id: questions.id, topicId: questions.topicId }).from(questions).where(eq(questions.active, true));
  const ids = drawQuestions(bank, ts.map((t) => ({ id: t.id, quota: t.quota })), random);
  const deadline = new Date(Date.now() + s.minutes * 60_000).toISOString();
  const [a] = await x.insert(attempts).values({
    id: randomUUID(), userId: user.id, status: 'in_progress', startedAt: nowMicro(), deadline, questionIds: ids, answers: {}, total: ids.length, passScore: s.passScore,
  }).returning();
  const qs = await x
    .select({ id: questions.id, topicId: questions.topicId, text: questions.text, options: questions.options, image: questions.image, optionImages: questions.optionImages })
    .from(questions)
    .where(inArray(questions.id, ids));
  const titles = new Map(ts.map((t) => [t.id, t.title]));
  const byId = new Map(qs.map(({ topicId, image, optionImages, ...q }) => [q.id, { ...q, topic: titles.get(topicId) ?? '', ...imagesWire(image, optionImages) }]));
  return { attempt: attemptWire(a), deadline: isoPy(a.deadline), questions: ids.map((id) => byId.get(id)!) };
}

/** «Завершить тест»: балл на сервере; опоздавший ответ — попытка сгорела. */
export async function finish(x: Exec, user: User, attemptId: string, answers: Record<string, number>) {
  const [a] = await x.select().from(attempts).where(and(eq(attempts.id, attemptId), eq(attempts.userId, user.id)));
  if (!a) throw new AttestationError('Попытка не найдена.');
  if (a.status !== 'in_progress') throw new AttestationError('Попытка уже завершена.');
  const late = Date.now() > Date.parse(isoPy(a.deadline)!) + GRACE_MS;
  const clean = Object.fromEntries(a.questionIds.filter((id) => Number.isInteger(answers[id]) && answers[id] >= 0 && answers[id] <= 3).map((id) => [id, answers[id]]));
  let status: AttemptStatus = 'lost';
  let score = 0;
  if (!late) {
    const key = await x.select({ id: questions.id, correct: questions.correct }).from(questions).where(inArray(questions.id, a.questionIds));
    score = scoreAnswers(key, clean);
    status = score >= a.passScore ? 'passed' : 'failed';
  }
  const [done] = await x.update(attempts).set({ status, score, answers: clean, finishedAt: nowMicro() }).where(eq(attempts.id, a.id)).returning();
  await x.insert(notes).values({
    userId: user.id, type: 'attestation', title: status === 'passed' ? 'Аттестация пройдена' : 'Тест аттестации не сдан',
    body: `${score} из ${done.total}, проходной — ${done.passScore}`, matchKind: '', matchId: null, tableNumber: null, tournamentId: null, isRead: false, createdAt: nowMicro(),
  });
  return { ...attemptWire(done), review: await review(x, done) };
}

// ── Администратор федерации ────────────────────────────────────────────────

export async function adminState(x: Exec) {
  const ts = await topicsWithCounts(x);
  return { settings: await loadSettings(x), topics: ts, total: ts.reduce((s, t) => s + t.quota, 0) };
}

export async function saveSettings(x: Exec, user: User, next: Settings) {
  const before = await loadSettings(x);
  await x.insert(settingsT).values({ id: 1, ...next, updatedAt: nowMicro(), updatedById: user.id })
    .onConflictDoUpdate({ target: settingsT.id, set: { ...next, updatedAt: nowMicro(), updatedById: user.id } });
  const label: Record<keyof Settings, string> = { validityMonths: 'Срок, мес.', passScore: 'Проходной балл', attempts: 'Попыток', minutes: 'Минут', remindDays: 'Напоминание, дней' };
  const details = (Object.keys(label) as (keyof Settings)[]).filter((k) => before[k] !== next[k]).map((k) => ({ label: label[k], before: String(before[k]), after: String(next[k]) }));
  if (details.length) await audit(x, { actor: user, role: await actingRole(x, user, ['federation_admin']), action: 'attestation_settings_changed', details });
  return loadSettings(x);
}

export async function questionsOf(x: Exec, topicId: string) {
  const rows = await x.select().from(questions).where(and(eq(questions.topicId, topicId), eq(questions.active, true))).orderBy(asc(questions.createdAt));
  return rows.map(questionWire);
}

/** Строки «Результатов»: судьи реестра с допуском, остатком попыток и последним баллом. */
export async function results(x: Exec, now = new Date()) {
  const s = await loadSettings(x);
  const people = await registry(x);
  const ids = people.map((p) => p.id);
  const all = ids.length ? await x.select().from(attempts).where(inArray(attempts.userId, ids)).orderBy(asc(attempts.startedAt)) : [];
  const gs = ids.length ? await x.select().from(grants).where(inArray(grants.userId, ids)) : [];
  return people.map((p) => {
    const mine = all.filter((a) => a.userId === p.id);
    const finished = mine.filter((a) => a.status !== 'in_progress');
    const last = finished.at(-1);
    return {
      id: p.id, name: p.name, avatar: p.avatar, region: p.region,
      clearance: statusOf(mine.map(like), s, now),
      attemptsLeft: attemptsLeft(mine.map(like), gs.filter((g) => g.userId === p.id).map((g) => ({ createdAt: isoPy(g.createdAt)! })), s),
      attempts: finished.length,
      last: last ? attemptWire(last) : null,
    };
  });
}

/** «Добавить попытку» (решение 08.12.2026: администратор федерации). */
export async function grantAttempt(x: Exec, admin: User, userId: string, note: string) {
  const [target] = await x.select({ id: usersUser.id, name: usersUser.name }).from(usersUser).where(eq(usersUser.id, userId));
  if (!target) throw new AttestationError('Судья не найден.');
  await x.insert(grants).values({ id: randomUUID(), userId, grantedById: admin.id, note: note.slice(0, 300), createdAt: nowMicro() });
  await audit(x, {
    actor: admin, role: await actingRole(x, admin, ['federation_admin']), action: 'attestation_attempt_granted',
    object: { type: 'referee', id: userId, label: target.name }, subjectId: userId, details: note ? [{ label: 'Основание', before: null, after: note }] : [],
  });
  await x.insert(notes).values({
    userId, type: 'attestation', title: 'Добавлена попытка аттестации', body: note.slice(0, 400), matchKind: '', matchId: null, tableNumber: null, tournamentId: null, isRead: false, createdAt: nowMicro(),
  });
}

/** Напоминания «аттестация скоро закончится» (команда `attestation_reminders`): судьям, у кого срок истекает в
    пределах `remindDays`, — одно на срок (по дате в тексте). Возвращает, скольким ушло. */
export async function sendReminders(x: Exec, now = new Date()): Promise<number> {
  let sent = 0;
  for (const r of await results(x, now)) {
    if (r.clearance.state !== 'expiring' || !r.clearance.validUntil) continue;
    const body = `Аттестация действует до ${r.clearance.validUntil.split('-').reverse().join('.')}`;
    const [already] = await x.select({ id: notes.id }).from(notes).where(and(eq(notes.userId, r.id), eq(notes.type, 'attestation_expiring'), eq(notes.body, body))).limit(1);
    if (already) continue;
    await x.insert(notes).values({ userId: r.id, type: 'attestation_expiring', title: 'Скоро заканчивается аттестация', body, matchKind: '', matchId: null, tableNumber: null, tournamentId: null, isRead: false, createdAt: nowMicro() });
    sent += 1;
  }
  return sent;
}

