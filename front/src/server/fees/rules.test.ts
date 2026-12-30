import { describe, expect, it } from 'vitest';

import { dayOfYear, FeeError, freeByAge, isPaid, next } from './rules';

const none = null;
const review = { status: 'review', method: 'receipt' } as const;
const paidBank = { status: 'paid', method: 'bank' } as const;
const paidReceipt = { status: 'paid', method: 'receipt' } as const;
const paidManual = { status: 'paid', method: 'manual' } as const;
const unpaid = { status: 'unpaid', method: '' } as const;

describe('fee payment transitions (карта ролей, роль 2: подтвердить · с пометкой · отказать — и вручную)', () => {
  it('payer uploads a receipt: none or unpaid → review; a paid fee takes none', () => {
    expect(next(none, { do: 'receipt' })).toEqual({ status: 'review', method: 'receipt' });
    expect(next(unpaid, { do: 'receipt' })).toEqual({ status: 'review', method: 'receipt' });
    expect(() => next(paidBank, { do: 'receipt' })).toThrow(FeeError);
    expect(() => next(paidManual, { do: 'receipt' })).toThrow(FeeError);
  });

  it('confirm a receipt on review → paid by receipt', () => {
    expect(next(review, { do: 'confirm' })).toEqual({ status: 'paid', method: 'receipt' });
    expect(next(review, { do: 'confirm_note', note: 'Сверено с выпиской' })).toEqual({ status: 'paid', method: 'receipt' });
  });

  it('confirm without a receipt — manually (money came past the system)', () => {
    expect(next(none, { do: 'confirm' })).toEqual({ status: 'paid', method: 'manual' });
    expect(next(unpaid, { do: 'confirm_note', note: 'Наличными' })).toEqual({ status: 'paid', method: 'manual' });
  });

  it('confirm with a note — the note is required; an already paid fee is not confirmed again', () => {
    expect(() => next(review, { do: 'confirm_note', note: '  ' })).toThrow('Напишите пометку.');
    expect(() => next(paidReceipt, { do: 'confirm' })).toThrow('Взнос уже оплачен.');
  });

  it('reject — a receipt on review or a paid fee (not by bank), with a reason', () => {
    expect(next(review, { do: 'reject', reason: 'Сумма не совпадает' })).toEqual({ status: 'unpaid', method: '' });
    expect(next(paidManual, { do: 'reject', reason: 'Ошибочная отметка' })).toEqual({ status: 'unpaid', method: '' });
    expect(next(paidReceipt, { do: 'reject', reason: 'Деньги не поступили' })).toEqual({ status: 'unpaid', method: '' });
    expect(() => next(review, { do: 'reject', reason: '' })).toThrow('Укажите причину отказа.');
    expect(() => next(unpaid, { do: 'reject', reason: 'x' })).toThrow('Отказывать не в чем.');
    expect(() => next(paidBank, { do: 'reject', reason: 'x' })).toThrow('Платёж подтверждён банком.');
  });

  it('only «paid» counts as paid', () => {
    expect([none, review, unpaid, paidReceipt, paidManual, paidBank].map((p) => isPaid(p))).toEqual([false, false, false, true, true, true]);
  });
});

describe('до 18 лет взнос не платят (TZ §9.2)', () => {
  const born = (birthDate: string | null, birthYear: number | null) => ({ birthDate, birthYear });
  it('по дате рождения — полных лет на день: накануне 18-летия бесплатно, в день — платит', () => {
    expect(freeByAge(born('2009-04-12', 2009), '2027-04-11')).toBe(true);
    expect(freeByAge(born('2009-04-12', 2009), '2027-04-12')).toBe(false);
  });
  it('известен только год — разность годов; нет ничего — платит', () => {
    expect(freeByAge(born(null, 2010), '2027-04-12')).toBe(true);
    expect(freeByAge(born(null, 2009), '2027-04-12')).toBe(false);
    expect(freeByAge(born(null, null), '2027-04-12')).toBe(false);
    expect(freeByAge(undefined, '2027-04-12')).toBe(false);
  });
  it('день списка: этот год — сегодня, другой — ближайший край', () => {
    expect(dayOfYear(2026, '2026-12-31')).toBe('2026-12-31');
    expect(dayOfYear(2027, '2026-12-31')).toBe('2027-01-01');
    expect(dayOfYear(2025, '2026-12-31')).toBe('2025-12-31');
  });
});
