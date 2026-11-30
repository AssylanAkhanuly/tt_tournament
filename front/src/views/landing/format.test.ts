import { describe, expect, it } from 'vitest';

import { dateRange, dateTile, matchTime, newsDate } from './format';

describe('landing dates', () => {
  it('formats one day, a range inside a month, across months and across years', () => {
    expect(dateRange('2026-12-20', null)).toBe('20 декабря 2026');
    expect(dateRange('2026-12-15', '2026-12-17')).toBe('15–17 декабря 2026');
    expect(dateRange('2026-11-30', '2026-12-02')).toBe('30 ноября – 2 декабря 2026');
    expect(dateRange('2026-12-30', '2027-01-02')).toBe('30 декабря 2026 – 2 января 2027');
    expect(dateRange(null, null)).toBe('Дата уточняется');
  });

  it('date tile: day number and short month', () => {
    expect(dateTile('2026-12-05')).toEqual({ day: '5', month: 'дек' });
    expect(dateTile(null)).toBeNull();
  });

  it('news date and match time (Almaty)', () => {
    expect(newsDate('2026-11-30')).toBe('30 ноября 2026');
    expect(matchTime('2026-12-15T05:30:00Z')).toBe('15 дек, 10:30');
  });
});
