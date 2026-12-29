import { describe, expect, it } from 'vitest';

import { feeRequired, missing, settled } from './application';

const LIMITS = { squadMin: 3, squadMax: 10, officialsMax: 4 };
const full = { players: 3, officials: 1, rejectedPlayers: [] as string[], receipt: true, payment: 'review' as const };

describe('team application', () => {
  it('is accepted only after both checks, in any order', () => {
    expect(settled({ status: 'submitted', payment: 'confirmed', squadOk: false }, true)).toBe('submitted');
    expect(settled({ status: 'submitted', payment: 'review', squadOk: true }, true)).toBe('submitted');
    expect(settled({ status: 'submitted', payment: 'confirmed', squadOk: true }, true)).toBe('accepted');
    expect(settled({ status: 'draft', payment: 'confirmed', squadOk: true }, true)).toBe('draft');
  });

  it('a league without a fee needs only the squad check; an unset fee still needs a receipt', () => {
    expect([feeRequired('0.00'), feeRequired(null), feeRequired('500000.00')]).toEqual([false, true, true]);
    expect(settled({ status: 'submitted', payment: 'none', squadOk: true }, false)).toBe('accepted');
  });

  it('says what is missing', () => {
    expect(missing(full, LIMITS, true)).toEqual([]);
    expect(missing({ ...full, players: 2, receipt: false, payment: 'none' }, LIMITS, true)).toEqual(['Игроков — не меньше 3', 'Приложите чек об оплате взноса']);
    expect(missing({ ...full, players: 11, officials: 5 }, LIMITS, true)).toEqual(['Игроков — не больше 10', 'Официальных лиц — не больше 4']);
    expect(missing({ ...full, payment: 'returned' }, LIMITS, true)).toEqual(['Приложите новый чек']);
    expect(missing({ ...full, rejectedPlayers: ['Иванов И.'] }, LIMITS, true)).toEqual(['Игрок отклонён: Иванов И.']);
  });
});
