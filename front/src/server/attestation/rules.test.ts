import { describe, expect, it } from 'vitest';

import {
  AttestationError, attemptsLeft, canApply, DEFAULT_SETTINGS, drawQuestions, penalties, scoreAnswers, settleAttempt, statusOf,
  type AttemptLike,
} from './rules';

/* Аттестация судей ✳ (08.12.2026; QUESTIONS 15.3, flows/00j Э0.14, flows/05 Э5.13, TZ.md §7.2 Таблица 3; по TDD —
   тест служит спецификацией). Числа по умолчанию — QUESTIONS 15.3: 20 вопросов (сумма квот тем), проходной 17,
   40 минут, 2 попытки, срок 1 год со дня сдачи, напоминание за 30 дней. Решения владельца продукта 08.12.2026:
   просроченная аттестация закрывает заявку на судейство; обрыв связи посреди теста — попытка сгорает; базу
   вопросов ведёт и попытки добавляет администратор федерации. */

const day = (iso: string) => new Date(iso + 'T12:00:00+05:00');
const attempt = (o: Partial<AttemptLike>): AttemptLike => ({
  status: 'failed', startedAt: '2026-03-01T10:00:00+05:00', deadline: '2026-03-01T10:40:00+05:00', finishedAt: '2026-03-01T10:30:00+05:00', ...o,
});

describe('drawing the questions', () => {
  const topics = [{ id: 'rules', quota: 2 }, { id: 'signals', quota: 1 }];
  const bank = [
    { id: 'r1', topicId: 'rules' }, { id: 'r2', topicId: 'rules' }, { id: 'r3', topicId: 'rules' },
    { id: 's1', topicId: 'signals' }, { id: 's2', topicId: 'signals' },
  ];

  it('takes each topic\'s quota, no repeats; the test size is the sum of quotas', () => {
    const ids = drawQuestions(bank, topics, () => 0.42);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(ids.filter((id) => id.startsWith('r'))).toHaveLength(2);
    expect(ids.filter((id) => id.startsWith('s'))).toHaveLength(1);
  });

  it('a topic with fewer questions than its quota — the test cannot be built', () => {
    expect(() => drawQuestions(bank, [{ id: 'signals', quota: 3 }], Math.random)).toThrow(AttestationError);
    expect(() => drawQuestions([], [], Math.random)).toThrow(/вопрос/);
  });
});

describe('scoring', () => {
  it('counts correct answers; an unanswered question is wrong', () => {
    const key = [{ id: 'a', correct: 0 }, { id: 'b', correct: 2 }, { id: 'c', correct: 3 }];
    expect(scoreAnswers(key, { a: 0, b: 1 })).toBe(1);
    expect(scoreAnswers(key, { a: 0, b: 2, c: 3 })).toBe(3);
  });
});

describe('an attempt left unfinished', () => {
  const now = new Date('2026-03-01T10:20:00+05:00');
  it('is lost when the time is up or the referee comes back to it (the connection dropped) — the decision of 08.12.2026', () => {
    const open = attempt({ status: 'in_progress', finishedAt: null });
    expect(settleAttempt(open, now, false)).toBe('in_progress');
    expect(settleAttempt(open, new Date('2026-03-01T10:41:00+05:00'), false)).toBe('lost');
    expect(settleAttempt(open, now, true)).toBe('lost');
    expect(settleAttempt(attempt({ status: 'passed' }), now, true)).toBe('passed');
  });
});

describe('clearance', () => {
  const passed = attempt({ status: 'passed', finishedAt: '2026-03-01T10:30:00+05:00' });

  it('valid for a year from the day passed; expiring 30 days before; expired after', () => {
    expect(statusOf([passed], DEFAULT_SETTINGS, day('2026-06-01'))).toMatchObject({ state: 'valid', validUntil: '2027-03-01' });
    expect(statusOf([passed], DEFAULT_SETTINGS, day('2027-02-10')).state).toBe('expiring');
    expect(statusOf([passed], DEFAULT_SETTINGS, day('2027-03-02')).state).toBe('expired');
    expect(statusOf([], DEFAULT_SETTINGS, day('2026-06-01'))).toEqual({ state: 'none', validUntil: null });
  });

  it('a new pass counts from its own day, not from the end of the old term', () => {
    const early = attempt({ status: 'passed', finishedAt: '2027-01-15T10:30:00+05:00' });
    expect(statusOf([passed, early], DEFAULT_SETTINGS, day('2027-02-01')).validUntil).toBe('2028-01-15');
  });

  it('only an expired clearance closes applying (decision of 08.12.2026); never attested — open (ours, QUESTIONS 15.3)', () => {
    expect(canApply({ state: 'expired', validUntil: '2026-01-01' })).toBe(false);
    expect(canApply({ state: 'valid', validUntil: '2027-01-01' })).toBe(true);
    expect(canApply({ state: 'expiring', validUntil: '2027-01-01' })).toBe(true);
    expect(canApply({ state: 'none', validUntil: null })).toBe(true);
  });
});

describe('attempts', () => {
  it('two per cycle; a pass starts a new cycle; the admin adds attempts', () => {
    const failed = attempt({ status: 'failed', finishedAt: '2026-03-01T10:30:00+05:00' });
    const lost = attempt({ status: 'lost', finishedAt: '2026-03-02T10:30:00+05:00' });
    expect(attemptsLeft([], [], DEFAULT_SETTINGS)).toBe(2);
    expect(attemptsLeft([failed], [], DEFAULT_SETTINGS)).toBe(1);
    expect(attemptsLeft([failed, lost], [], DEFAULT_SETTINGS)).toBe(0);
    expect(attemptsLeft([failed, lost], [{ createdAt: '2026-03-03T09:00:00+05:00' }], DEFAULT_SETTINGS)).toBe(1);
    const pass = attempt({ status: 'passed', finishedAt: '2026-04-01T10:30:00+05:00' });
    expect(attemptsLeft([failed, lost, pass], [], DEFAULT_SETTINGS)).toBe(2);
    // Попытка, добавленная до сдачи, в новом цикле не копится.
    expect(attemptsLeft([failed, lost, pass], [{ createdAt: '2026-03-03T09:00:00+05:00' }], DEFAULT_SETTINGS)).toBe(2);
  });
});

describe('rating penalties (S3, Table 3 of the Положение)', () => {
  it('−1 for every failed test (a lost attempt is a failed one), in the year it happened', () => {
    const lines = penalties([
      attempt({ status: 'failed', finishedAt: '2026-03-01T10:30:00+05:00' }),
      attempt({ status: 'lost', finishedAt: '2026-03-02T10:30:00+05:00' }),
      attempt({ status: 'failed', finishedAt: '2025-12-01T10:30:00+05:00' }),
    ], DEFAULT_SETTINGS, 2026);
    expect(lines.map((l) => [l.title, l.points, l.date])).toEqual([
      ['Тест аттестации не сдан', -1, '2026-03-01'],
      ['Тест аттестации не сдан', -1, '2026-03-02'],
    ]);
  });

  it('−1 for a late attestation — passed more than 3 months after the previous one expired', () => {
    const first = attempt({ status: 'passed', finishedAt: '2025-01-10T10:30:00+05:00' }); // до 2026-01-10
    const inTime = attempt({ status: 'passed', finishedAt: '2026-04-09T10:30:00+05:00' });
    const late = attempt({ status: 'passed', finishedAt: '2026-04-11T10:30:00+05:00' });
    expect(penalties([first, inTime], DEFAULT_SETTINGS, 2026)).toEqual([]);
    expect(penalties([first, late], DEFAULT_SETTINGS, 2026).map((l) => [l.title, l.points])).toEqual([['Несвоевременная аттестация', -1]]);
  });
});
