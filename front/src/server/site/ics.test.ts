import { describe, expect, it } from 'vitest';

import type { CalendarItem } from './calendarModel';
import { buildIcs, escapeText, foldLine, nextDay } from './ics';

/* Выгрузка календаря .ics ✳ (03.12.2026, ics.ts; SITE.md): RFC 5545 — CRLF, экранирование, перенос по 75 байт,
   события на весь день с исключительным концом, постоянный UID. */

const item = (over: Partial<CalendarItem> = {}): CalendarItem => ({
  key: 't-11111111-1111-1111-1111-111111111111', source: 'platform', id: '11111111-1111-1111-1111-111111111111', title: 'Кубок РК',
  startsOn: '2026-12-15', endsOn: '2026-12-17', place: 'Астана, Saryarka', region: 'Астана', category: 'cup', status: 'upcoming',
  cancelled: false, ageBand: 'adult', href: '/competitions/11111111-1111-1111-1111-111111111111', url: '', description: '', ...over,
});

const NOW = new Date('2026-12-03T10:20:30.456Z');

describe('ics', () => {
  it('escapes text', () => {
    expect(escapeText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne');
  });

  it('folds lines at 75 bytes without breaking a Cyrillic letter', () => {
    const line = 'SUMMARY:' + 'Чемпионат Республики Казахстан среди юношей и девушек';
    const folded = foldLine(line);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    expect(parts.slice(1).every((p) => p.startsWith(' '))).toBe(true);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join('')).toBe(line);
    expect(foldLine('SHORT:x')).toBe('SHORT:x');
  });

  it('next day crosses months and years', () => {
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
    expect(nextDay('2028-02-28')).toBe('2028-02-29');
  });

  it('builds an all-day VCALENDAR with an exclusive end, stable UID and CRLF', () => {
    const text = buildIcs([
      item(),
      item({ key: 'e-2', source: 'event', title: 'WTT, Доха; финал', startsOn: '2026-12-20', endsOn: null, href: null, url: 'https://wtt.com', place: 'Доха', region: 'Катар', description: 'Строка 1\nСтрока 2' }),
      item({ key: 't-3', title: 'Отменён', cancelled: true }),
      item({ key: 't-4', title: 'Без даты', startsOn: null, endsOn: null }),
    ], { name: 'Календарь ФНТ РК', origin: 'https://ttfrk.kz', now: NOW });
    expect(text.endsWith('\r\n')).toBe(true);
    expect(text.replace(/\r\n/g, '')).not.toMatch(/\n/);
    const lines = text.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(3);
    expect(lines).toContain('UID:t-11111111-1111-1111-1111-111111111111@ttfrk.kz');
    expect(lines).toContain('DTSTAMP:20261203T102030Z');
    expect(lines).toContain('DTSTART;VALUE=DATE:20261215');
    expect(lines).toContain('DTEND;VALUE=DATE:20261218');
    expect(lines).toContain('URL:https://ttfrk.kz/competitions/11111111-1111-1111-1111-111111111111');
    expect(lines).toContain('LOCATION:Астана\\, Saryarka\\, Астана');
    // Однодневное событие: конец — следующий день.
    expect(lines).toContain('DTSTART;VALUE=DATE:20261220');
    expect(lines).toContain('DTEND;VALUE=DATE:20261221');
    expect(lines).toContain('SUMMARY:WTT\\, Доха\\; финал');
    expect(lines).toContain('DESCRIPTION:Строка 1\\nСтрока 2');
    expect(lines).toContain('URL:https://wtt.com');
    expect(lines).toContain('STATUS:CANCELLED');
    expect(text).not.toContain('Без даты');
    expect(lines.at(-2)).toBe('END:VCALENDAR');
  });
});
