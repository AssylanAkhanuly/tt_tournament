/* Аттестация судей — правила ✳ (08.12.2026; QUESTIONS 15.3, flows/00j Э0.14, flows/05 Э5.13, REFEREES.md
   «Аттестация»; тесты — `rules.test.ts`, по TDD). Чистые функции без базы: собрать тест по квотам тем, посчитать
   балл, решить судьбу недоделанной попытки, срок допуска, остаток попыток и штрафы рейтинга (S3).

   Откуда числа:
   - QUESTIONS 15.3 (решение владельца продукта 30.08.2026) — по умолчанию срок 1 год со дня сдачи, проходной 17,
     попыток 2, напоминание за 30 дней; flows/00j Э0.14 — 40 минут, темы с квотами 6 + 5 + 4 + 3 + 2 = 20. Всё это
     настройка в базе (`attestation_settings`), а не константы: ниже — только значения по умолчанию. Число вопросов
     отдельной настройкой не хранится — это сумма квот тем, иначе два числа разошлись бы.
   - Решения владельца продукта 08.12.2026: просроченная аттестация закрывает заявку на судейство; обрыв связи
     посреди теста — попытка сгорает (вопросы и ответы в браузере не восстанавливаются); базу вопросов ведёт и
     попытки добавляет администратор федерации.
   - Положение о рейтинге судей, Таблица 3 (TZ.md §7.2): −1 за каждое непрохождение теста (результат ниже порога;
     сгоревшая попытка — тоже непрохождение) и −1 за несвоевременную аттестацию — позже 3 месяцев со дня истечения
     срока прежней.

   Наше, подлежит утверждению (QUESTIONS 15.3): судья, ни разу не аттестованный, заявку подать может — иначе в день
   запуска, пока база вопросов пуста, заявки закрылись бы всем; попытки считаются в цикле — после сдачи снова две. */

export class AttestationError extends Error {}

export type Settings = {
  /** Срок действия допуска со дня сдачи, в месяцах. */
  validityMonths: number;
  passScore: number;
  attempts: number;
  minutes: number;
  remindDays: number;
};

export const DEFAULT_SETTINGS: Settings = { validityMonths: 12, passScore: 17, attempts: 2, minutes: 40, remindDays: 30 };

/** Сколько месяцев после истечения прежнего срока аттестация ещё своевременна (Таблица 3, сноска). */
export const LATE_MONTHS = 3;

export type AttemptStatus = 'in_progress' | 'passed' | 'failed' | 'lost';
export type AttemptLike = { status: AttemptStatus; startedAt: string; deadline: string; finishedAt: string | null };
export type GrantLike = { createdAt: string };

export type ClearanceState = 'none' | 'valid' | 'expiring' | 'expired';
export type Clearance = { state: ClearanceState; validUntil: string | null };

/** Местная дата (Казахстан, UTC+5) момента: «ГГГГ-ММ-ДД». */
export const localDay = (at: string | Date) => new Date(new Date(at).getTime() + 5 * 3600_000).toISOString().slice(0, 10);

/** «ГГГГ-ММ-ДД» плюс месяцы (31 января + 1 месяц — 3 марта не бывает: конец месяца прижимается). */
export function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

const addDays = (day: string, days: number) => new Date(Date.parse(day + 'T00:00:00Z') + days * 86400_000).toISOString().slice(0, 10);

/** Тест по квотам тем: из каждой темы — её квота случайных вопросов, без повторов. Не хватает вопросов — собрать нельзя. */
export function drawQuestions(bank: { id: string; topicId: string }[], topics: { id: string; quota: number }[], random: () => number): string[] {
  const wanted = topics.filter((t) => t.quota > 0);
  if (!wanted.length) throw new AttestationError('В базе нет тем с вопросами — тест не собрать.');
  const out: string[] = [];
  for (const t of wanted) {
    const pool = bank.filter((q) => q.topicId === t.id).map((q) => q.id);
    if (pool.length < t.quota) throw new AttestationError('В одной из тем вопросов меньше, чем нужно для теста.');
    // Перемешивание Фишера — Йейтса и первые `quota`.
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    out.push(...pool.slice(0, t.quota));
  }
  return out;
}

/** Балл: сколько ответов совпало с верным вариантом; без ответа — неверно. */
export const scoreAnswers = (key: { id: string; correct: number }[], answers: Record<string, number>) =>
  key.filter((q) => answers[q.id] === q.correct).length;

/** Чем стала попытка: идущая сгорает, когда вышло время или судья вернулся к ней (браузер её потерял). */
export function settleAttempt(a: AttemptLike, now: Date, reentry: boolean): AttemptStatus {
  if (a.status !== 'in_progress') return a.status;
  return reentry || now.getTime() > Date.parse(a.deadline) ? 'lost' : 'in_progress';
}

const byFinish = (list: AttemptLike[]) => list.filter((a) => a.finishedAt).slice().sort((p, q) => Date.parse(p.finishedAt!) - Date.parse(q.finishedAt!));

/** Допуск: срок — со дня последней сдачи; за `remindDays` до конца — «истекает», после — «просрочен». */
export function statusOf(attempts: AttemptLike[], s: Settings, now: Date): Clearance {
  const last = byFinish(attempts).filter((a) => a.status === 'passed').at(-1);
  if (!last) return { state: 'none', validUntil: null };
  const validUntil = addMonths(localDay(last.finishedAt!), s.validityMonths);
  const today = localDay(now);
  const state: ClearanceState = today > validUntil ? 'expired' : today >= addDays(validUntil, -s.remindDays) ? 'expiring' : 'valid';
  return { state, validUntil };
}

/** Заявка на судейство: закрыта только просроченной аттестацией (решение 08.12.2026). */
export const canApply = (c: Clearance) => c.state !== 'expired';

/** Сколько попыток осталось в цикле: с последней сдачи — `attempts` плюс добавленные администратором, минус
    несданные и сгоревшие. */
export function attemptsLeft(attempts: AttemptLike[], grants: GrantLike[], s: Settings): number {
  const sorted = byFinish(attempts);
  const lastPass = sorted.filter((a) => a.status === 'passed').at(-1);
  const since = lastPass ? Date.parse(lastPass.finishedAt!) : -Infinity;
  const used = sorted.filter((a) => (a.status === 'failed' || a.status === 'lost') && Date.parse(a.finishedAt!) > since).length;
  const extra = grants.filter((g) => Date.parse(g.createdAt) > since).length;
  return Math.max(0, s.attempts + extra - used);
}

export type PenaltyLine = { title: string; points: number; date: string };

/** Штрафы рейтинга за год (S3, Таблица 3): −1 за каждый несданный или сгоревший тест; −1 за сдачу позже трёх
    месяцев после истечения прежнего допуска. */
export function penalties(attempts: AttemptLike[], s: Settings, year: number): PenaltyLine[] {
  const sorted = byFinish(attempts);
  const out: PenaltyLine[] = [];
  let prevUntil: string | null = null;
  for (const a of sorted) {
    const date = localDay(a.finishedAt!);
    const inYear = Number(date.slice(0, 4)) === year;
    if (a.status === 'failed' || a.status === 'lost') {
      if (inYear) out.push({ title: 'Тест аттестации не сдан', points: -1, date });
    } else if (a.status === 'passed') {
      if (inYear && prevUntil && date > addMonths(prevUntil, LATE_MONTHS)) out.push({ title: 'Несвоевременная аттестация', points: -1, date });
      prevUntil = addMonths(date, s.validityMonths);
    }
  }
  return out;
}
