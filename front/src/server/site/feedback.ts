import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, count, desc, eq, gte, isNotNull, isNull, type SQL } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteFeedback, usersUser } from '../db/schema';
import type { User } from '../auth/session';
import { EMAIL_RE } from './settings';

/* Обратная связь ✳ (03.12.2026, «ТЗ новый сайт» — «Контакты»: «форма обратной связи»; §12 «Защита форм от спама»;
   SITE.md). Гость пишет имя, почту или телефон и сообщение; обращение ложится в `site_feedback`, администратор
   федерации читает его в кабинете («Обращения») и отмечает обработанным. Писем никуда не уходит: почтового
   сервиса у платформы нет.

   Защита от спама — три слоя, все на сервере:
   - **ловушка**: скрытое поле `website`, человек его не видит и не заполняет; заполнено — отказ, обращение не
     сохраняется;
   - **предел с одного адреса**: не больше `PER_IP` обращений за `WINDOW_MIN` минут — считается по самой таблице,
     поэтому работает и на нескольких копиях сервера (на Vercel их много, память у каждой своя);
   - **длины полей** — ниже. Текст хранится как набран и на странице выводится текстом (React экранирует), HTML
     из него не собирается. */

/** Пределы наши, подлежат утверждению: три обращения за десять минут человеку хватает, рассылке — нет. */
export const PER_IP = 3;
export const WINDOW_MIN = 10;
export const MESSAGE_MAX = 3000;

export class FeedbackError extends Error {
  constructor(public readonly status: number, public readonly errors: Record<string, string[]>) {
    super(Object.values(errors)[0]?.[0] ?? 'Ошибка');
  }
}

/** Адрес отправителя: на Vercel `x-forwarded-for` ставит сама платформа (подменить снаружи нельзя), первым — адрес
 *  клиента; локально его ставит `next dev`. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (forwarded || request.headers.get('x-real-ip') || '').slice(0, 64);
}

const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export type FeedbackInput = { name: string; email: string; phone: string; message: string };

export function cleanFeedback(data: Record<string, unknown>): FeedbackInput {
  const errors: Record<string, string[]> = {};
  const name = s(data.name);
  const email = s(data.email);
  const phone = s(data.phone);
  const message = s(data.message);
  if (!name) errors.name = ['Укажите имя.'];
  else if (name.length > 150) errors.name = ['Имя — не длиннее 150 знаков.'];
  if (email && (email.length > 254 || !EMAIL_RE.test(email))) errors.email = ['Почта — адрес вида name@site.kz.'];
  if (phone && (phone.length > 32 || !/^[+\d][\d\s()+-]{4,}$/.test(phone))) errors.phone = ['Телефон — цифры, пробелы, скобки, + и -.'];
  if (!email && !phone && !errors.email && !errors.phone) errors.email = ['Укажите почту или телефон.'];
  if (!message) errors.message = ['Напишите сообщение.'];
  else if (message.length > MESSAGE_MAX) errors.message = [`Сообщение — не длиннее ${MESSAGE_MAX} знаков.`];
  if (Object.keys(errors).length) throw new FeedbackError(400, errors);
  return { name, email, phone, message };
}

/** Принять обращение гостя. Ловушка и предел проверяются до полей: спамеру незачем знать, что было не так. */
export async function submitFeedback(x: Exec, data: Record<string, unknown>, ip: string, now = new Date()) {
  if (s(data.website)) throw new FeedbackError(400, { detail: ['Сообщение не отправлено.'] });
  const since = new Date(now.getTime() - WINDOW_MIN * 60_000).toISOString();
  const [{ n }] = await x.select({ n: count() }).from(siteFeedback).where(and(eq(siteFeedback.ip, ip), gte(siteFeedback.createdAt, since)));
  if (n >= PER_IP) throw new FeedbackError(429, { detail: ['Слишком много сообщений. Попробуйте позже.'] });
  const v = cleanFeedback(data);
  await x.insert(siteFeedback).values({ id: randomUUID(), ...v, ip, createdAt: now.toISOString() });
}

// ── Кабинет ──────────────────────────────────────────────────────────

export type FeedbackState = 'new' | 'handled';

export async function listFeedback(x: Exec, query: { state?: FeedbackState; page: number; pageSize: number }) {
  const where: SQL[] = [];
  if (query.state === 'new') where.push(isNull(siteFeedback.handledAt));
  if (query.state === 'handled') where.push(isNotNull(siteFeedback.handledAt));
  const cond = where.length ? and(...where) : undefined;
  const [{ n }] = await x.select({ n: count() }).from(siteFeedback).where(cond);
  const [{ fresh }] = await x.select({ fresh: count() }).from(siteFeedback).where(isNull(siteFeedback.handledAt));
  const rows = await x.select({ f: siteFeedback, by: usersUser.name }).from(siteFeedback).leftJoin(usersUser, eq(usersUser.id, siteFeedback.handledById))
    .where(cond).orderBy(desc(siteFeedback.createdAt), desc(siteFeedback.id)).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
  return { count: n, new_count: fresh, results: rows.map(({ f, by }) => feedbackWire(f, by)) };
}

const feedbackWire = (f: typeof siteFeedback.$inferSelect, handledBy: string | null) => ({
  id: f.id, name: f.name, email: f.email, phone: f.phone, message: f.message,
  created_at: new Date(f.createdAt).toISOString(),
  handled_at: f.handledAt ? new Date(f.handledAt).toISOString() : null,
  handled_by: handledBy,
});

export async function setHandled(x: Exec, user: User, id: string, on: boolean) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await x.update(siteFeedback).set(on ? { handledAt: new Date().toISOString(), handledById: user.id } : { handledAt: null, handledById: null })
    .where(eq(siteFeedback.id, id)).returning();
  return row ? feedbackWire(row, on ? user.name : null) : null;
}
