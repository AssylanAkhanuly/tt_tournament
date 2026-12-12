import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, eq } from 'drizzle-orm';

import { denied, hasRole, withLogin, type User } from '../auth/session';
import { db } from '../db/client';
import { attestationQuestion as questions, attestationTopic as topics } from '../db/schema';
import { isUuid, json, noContent, notFound, nowMicro, readData } from '../http/drf';
import { fileUrl, save } from '../files/storage';
import { isRegisteredReferee } from '../referees/documents';
import { AttestationError, type Settings } from './rules';
import * as svc from './service';

/* Ручки аттестации судей ✳ (08.12.2026; REFEREES.md «Аттестация»). Тест — судье из реестра; база вопросов,
   настройки, результаты и добавление попыток — администратору федерации (решение владельца продукта 08.12.2026). */

type PkCtx = { params: Promise<{ pk: string }> };

const refused = (e: unknown) => {
  if (e instanceof AttestationError) return json({ detail: e.message }, { status: 400 });
  throw e;
};

const referee = <C>(handler: (request: Request, ctx: C, user: User) => Promise<Response>) =>
  withLogin<C>(async (request, ctx, user) => ((await isRegisteredReferee(db(), user.id)) ? handler(request, ctx, user) : denied(user, 'Аттестацию проходят судьи из реестра.')));

const admin = <C>(handler: (request: Request, ctx: C, user: User) => Promise<Response>) =>
  withLogin<C>(async (request, ctx, user) => (user.isStaff || (await hasRole(user, 'federation_admin')) ? handler(request, ctx, user) : denied(user, 'Только администратор федерации.')));

const pkOf = async (ctx: PkCtx) => {
  const { pk } = await ctx.params;
  return isUuid(pk) ? pk : null;
};

const int = (v: unknown, lo: number, hi: number) => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi ? n : null;
};
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// ── Судья ──────────────────────────────────────────────────────────────────

/** GET /api/attestation/me/ — экран судьи. Идущая попытка, к которой вернулись, сгорает (решение 08.12.2026). */
export const meRoute = referee(async (_request, _ctx, user) => json(await db().transaction((tx) => svc.myState(tx, user))));

/** POST /api/attestation/me/start/ — начать тест: вопросы без верных ответов и срок. */
export const startRoute = referee(async (_request, _ctx, user) => {
  try {
    return json(await db().transaction((tx) => svc.start(tx, user)), { status: 201 });
  } catch (e) {
    return refused(e);
  }
});

/** POST /api/attestation/me/finish/ {attempt, answers: {questionId: 0…3}} — завершить, балл и разбор. */
export const finishRoute = referee(async (request, _ctx, user) => {
  const d = await readData(request);
  const attempt = typeof d.attempt === 'string' && isUuid(d.attempt) ? d.attempt : null;
  if (!attempt) return json({ detail: 'Нет попытки.' }, { status: 400 });
  const raw = d.answers && typeof d.answers === 'object' ? (d.answers as Record<string, unknown>) : {};
  const answers = Object.fromEntries(Object.entries(raw).filter(([, v]) => Number.isInteger(v)).map(([k, v]) => [k, v as number]));
  try {
    return json(await db().transaction((tx) => svc.finish(tx, user, attempt, answers)));
  } catch (e) {
    return refused(e);
  }
});

// ── Администратор федерации ────────────────────────────────────────────────

/** GET /api/attestation/admin/ — настройки и темы с квотами и числом вопросов. */
export const adminRoute = admin(async () => json(await svc.adminState(db())));

/** PATCH /api/attestation/settings/ {validityMonths, passScore, attempts, minutes, remindDays} */
export const settingsRoute = admin(async (request, _ctx, user) => {
  const d = await readData(request);
  const current = await svc.loadSettings(db());
  const limits: Record<keyof Settings, [number, number]> = { validityMonths: [1, 60], passScore: [1, 200], attempts: [1, 10], minutes: [5, 240], remindDays: [1, 180] };
  const next = { ...current };
  const errors: Record<string, string[]> = {};
  for (const k of Object.keys(limits) as (keyof Settings)[]) {
    if (d[k] === undefined) continue;
    const v = int(d[k], ...limits[k]);
    if (v === null) errors[k] = [`Целое число от ${limits[k][0]} до ${limits[k][1]}.`];
    else next[k] = v;
  }
  if (Object.keys(errors).length) return json(errors, { status: 400 });
  return json(await db().transaction((tx) => svc.saveSettings(tx, user, next)));
});

/** POST /api/attestation/topics/ {title, quota} */
export const topicCreateRoute = admin(async (request) => {
  const d = await readData(request);
  const title = str(d.title, 200);
  const quota = int(d.quota ?? 0, 0, 200);
  if (!title) return json({ title: ['Название темы обязательно.'] }, { status: 400 });
  if (quota === null) return json({ quota: ['Целое число от 0.'] }, { status: 400 });
  const [last] = await db().select({ sort: topics.sort }).from(topics).orderBy(topics.sort).limit(1);
  const [t] = await db().insert(topics).values({ id: randomUUID(), title, quota, sort: (last?.sort ?? 0) + 1, createdAt: nowMicro() }).returning();
  return json(t, { status: 201 });
});

/** PATCH /api/attestation/topics/<pk>/ {title?, quota?} · DELETE — с вопросами темы. */
export const topicRoute = {
  PATCH: admin<PkCtx>(async (request, ctx) => {
    const id = await pkOf(ctx);
    if (!id) return notFound();
    const d = await readData(request);
    const patch: Partial<typeof topics.$inferInsert> = {};
    if (d.title !== undefined) {
      const title = str(d.title, 200);
      if (!title) return json({ title: ['Название темы обязательно.'] }, { status: 400 });
      patch.title = title;
    }
    if (d.quota !== undefined) {
      const quota = int(d.quota, 0, 200);
      if (quota === null) return json({ quota: ['Целое число от 0.'] }, { status: 400 });
      patch.quota = quota;
    }
    const [t] = await db().update(topics).set(patch).where(eq(topics.id, id)).returning();
    return t ? json(t) : notFound();
  }),
  DELETE: admin<PkCtx>(async (_request, ctx) => {
    const id = await pkOf(ctx);
    if (!id) return notFound();
    await db().delete(topics).where(eq(topics.id, id));
    return noContent();
  }),
};

type QuestionInput = { topicId: string; text: string; options: string[]; correct: number; explanation: string; image: string; optionImages: string[] };

/** Имя картинки — только из своей папки хранилища (его отдала ручка загрузки) или пусто: чужой путь не пройдёт. */
const IMAGE_NAME = /^attestation\/[^/\\]{1,250}$/;
const imageName = (v: unknown) => (typeof v === 'string' && (v === '' || IMAGE_NAME.test(v)) ? v : null);

function readQuestion(d: Record<string, unknown>): { ok: true; value: QuestionInput } | { ok: false; errors: Record<string, string[]> } {
  const errors: Record<string, string[]> = {};
  const topicId = typeof d.topicId === 'string' && isUuid(d.topicId) ? d.topicId : '';
  if (!topicId) errors.topicId = ['Выберите тему.'];
  const text = str(d.text, 2000);
  if (!text) errors.text = ['Текст вопроса обязателен.'];
  const options = Array.isArray(d.options) ? d.options.map((o) => str(o, 500)) : [];
  if (options.length !== 4 || options.some((o) => !o)) errors.options = ['Нужны четыре варианта ответа.'];
  const correct = int(d.correct, 0, 3);
  if (correct === null) errors.correct = ['Отметьте верный вариант.'];
  if (Object.keys(errors).length) return { ok: false, errors };
  const image = d.image === undefined ? '' : imageName(d.image);
  if (image === null) errors.image = ['Картинка не найдена.'];
  const rawOpts = d.optionImages === undefined ? ['', '', '', ''] : Array.isArray(d.optionImages) ? d.optionImages.map(imageName) : [];
  if (rawOpts.length !== 4 || rawOpts.some((n) => n === null)) errors.optionImages = ['Картинки вариантов — по одной на вариант.'];
  if (Object.keys(errors).length) return { ok: false, errors };
  const optionImages = rawOpts as string[];
  return { ok: true, value: { topicId, text, options, correct: correct!, explanation: str(d.explanation, 2000), image: image!, optionImages: optionImages.some(Boolean) ? optionImages : [] } };
}

/** GET /api/attestation/questions/?topic=<id> · POST {topicId, text, options[4], correct, explanation} */
export const questionsRoute = {
  GET: admin(async (request) => {
    const topic = new URL(request.url).searchParams.get('topic') ?? '';
    if (!isUuid(topic)) return json([]);
    return json(await svc.questionsOf(db(), topic));
  }),
  POST: admin(async (request, _ctx, user) => {
    const read = readQuestion(await readData(request));
    if (!read.ok) return json(read.errors, { status: 400 });
    const [topic] = await db().select({ id: topics.id }).from(topics).where(eq(topics.id, read.value.topicId));
    if (!topic) return json({ topicId: ['Тема не найдена.'] }, { status: 400 });
    const [q] = await db().insert(questions).values({ id: randomUUID(), ...read.value, active: true, createdAt: nowMicro(), createdById: user.id }).returning();
    return json(svc.questionWire(q), { status: 201 });
  }),
};

/** PATCH /api/attestation/questions/<pk>/ — весь вопрос · DELETE — снять из базы (в сданных попытках разбор остаётся). */
export const questionRoute = {
  PATCH: admin<PkCtx>(async (request, ctx) => {
    const id = await pkOf(ctx);
    if (!id) return notFound();
    const read = readQuestion(await readData(request));
    if (!read.ok) return json(read.errors, { status: 400 });
    const [q] = await db().update(questions).set(read.value).where(and(eq(questions.id, id), eq(questions.active, true))).returning();
    return q ? json(svc.questionWire(q)) : notFound();
  }),
  DELETE: admin<PkCtx>(async (_request, ctx) => {
    const id = await pkOf(ctx);
    if (!id) return notFound();
    await db().update(questions).set({ active: false }).where(eq(questions.id, id));
    return noContent();
  }),
};

const IMAGE_MAX = 5 * 1024 * 1024; // 5 МБ на картинку — значение наше

/** POST /api/attestation/images/ (form-data `image`) — картинка к вопросу или варианту: в ответе имя для вопроса и адрес
    для показа. Только изображения и не больше 5 МБ. */
export const imagesRoute = admin(async (request) => {
  const file = await request.formData().then((f) => f.get('image'), () => null);
  if (!(file instanceof File)) return json({ detail: 'Файл не передан.' }, { status: 400 });
  if (!file.type.startsWith('image/')) return json({ detail: 'Нужна картинка (JPG, PNG, WebP, SVG).' }, { status: 400 });
  if (file.size > IMAGE_MAX) return json({ detail: 'Картинка больше 5 МБ.' }, { status: 400 });
  const name = await save('attestation', file.name, new Uint8Array(await file.arrayBuffer()));
  return json({ name, url: fileUrl(name) }, { status: 201 });
});

/** GET /api/attestation/results/ — судьи реестра: допуск, попытки, последний балл. */
export const resultsRoute = admin(async () => json(await svc.results(db())));

/** POST /api/attestation/results/<pk>/grant/ {note?} — добавить попытку. */
export const grantRoute = admin<PkCtx>(async (request, ctx, user) => {
  const id = await pkOf(ctx);
  if (!id) return notFound();
  const d = await readData(request);
  try {
    await db().transaction((tx) => svc.grantAttempt(tx, user, id, str(d.note, 300)));
  } catch (e) {
    return refused(e);
  }
  return json((await svc.results(db())).find((r) => r.id === id) ?? null);
});
