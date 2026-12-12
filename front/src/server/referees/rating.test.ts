import { describe, expect, it } from 'vitest';

import { rankReferees, refereeRating, tournamentPoints, type RatingInput } from './rating';

/* Рейтинг спортивных судей ✳ (07.12.2026; TZ.md §7.2, Положение о рейтинге спортивных судей, утв. 02.02.2026,
   п. 6.2–6.4; по TDD — тест служит спецификацией). R = S1 + S2 + S3 + S4 за календарный год; S2 — действующая
   категория, остаётся с года на год. Значения, которых в Положении нет, помечены «наше» и вынесены в QUESTIONS 17.6. */

const base: RatingInput = { region: 'Алматы', category: null, assignments: [], documents: [] };

describe('S1 — judging a tournament (Table 1)', () => {
  it('republican 3, regional 1; our mapping: «Чемпионат и кубок РК» — republican, «Любительские» — regional', () => {
    const at = (level: string) => tournamentPoints({ level, position: 'referee', refereeRegion: 'Алматы', tournamentRegion: 'Алматы' }).points;
    expect([at('top'), at('republic'), at('region'), at('amateur')]).toEqual([3, 3, 1, 1]);
  });

  it('×1,5 for the chief referee, the deputy and the secretary; a table referee — without', () => {
    const at = (position: string) => tournamentPoints({ level: 'region', position, refereeRegion: 'Алматы', tournamentRegion: 'Алматы' }).points;
    expect(['chief_referee', 'deputy_chief_referee', 'chief_secretary', 'referee'].map(at)).toEqual([1.5, 1.5, 1.5, 1]);
  });

  it('×1,5 on a republican tournament for a referee sent from another region; not on a regional one', () => {
    expect(tournamentPoints({ level: 'republic', position: 'referee', refereeRegion: 'Алматы', tournamentRegion: 'Астана' }).points).toBe(4.5);
    expect(tournamentPoints({ level: 'region', position: 'referee', refereeRegion: 'Алматы', tournamentRegion: 'Астана' }).points).toBe(1);
    // Региона не знаем — командировки не видно, коэффициента нет.
    expect(tournamentPoints({ level: 'republic', position: 'referee', refereeRegion: '', tournamentRegion: 'Астана' }).points).toBe(3);
  });

  it('both coefficients multiply (ours): the chief referee sent to a republican tournament — 3 × 1,5 × 1,5', () => {
    const p = tournamentPoints({ level: 'republic', position: 'chief_referee', refereeRegion: 'Алматы', tournamentRegion: 'Астана' });
    expect(p.points).toBe(6.75);
    expect(p.basis).toBe('Республиканские · главный судья ×1,5 · из другого региона ×1,5');
  });
});

describe('a year of a referee', () => {
  const input: RatingInput = {
    ...base,
    category: { label: 'Судья национальной категории', points: 4, since: '2025-03-01' },
    assignments: [
      { tournamentId: 't1', name: 'Кубок РК', level: 'top', region: 'Астана', position: 'chief_referee', finishedAt: '2026-05-10T12:00:00+05:00' },
      { tournamentId: 't2', name: 'Первенство области', level: 'region', region: 'Алматы', position: 'referee', finishedAt: '2026-09-01T12:00:00+05:00' },
      { tournamentId: 't0', name: 'Прошлогодний', level: 'republic', region: 'Алматы', position: 'referee', finishedAt: '2025-12-20T12:00:00+05:00' },
    ],
    documents: [
      { documentId: 'd1', component: 'S3', title: 'Семинар ГСК', points: 3, date: '2026-02-11' },
      { documentId: 'd2', component: 'S4', title: 'Грамота', points: 1, date: '2025-11-30' },
    ],
  };

  it('S1, S3, S4 — only this calendar year; S2 — the current category, kept from year to year', () => {
    const r = refereeRating(input, 2026);
    // Кубок РК: 3 × 1,5 (главный) × 1,5 (из Алматы в Астану) = 6,75; первенство области: 1.
    expect([r.s1, r.s2, r.s3, r.s4, r.total]).toEqual([7.75, 4, 3, 0, 14.75]);
    const last = refereeRating(input, 2025);
    expect([last.s1, last.s2, last.s3, last.s4]).toEqual([3, 4, 0, 1]);
  });

  it('the accrual log shows where every point came from, newest first', () => {
    const r = refereeRating(input, 2026);
    expect(r.lines.map((l) => [l.component, l.title, l.points])).toEqual([
      ['S1', 'Первенство области', 1],
      ['S1', 'Кубок РК', 6.75],
      ['S3', 'Семинар ГСК', 3],
      ['S2', 'Судья национальной категории', 4],
    ]);
  });

  it('counted: S1 and S2 required, at least three of four categories with ≥ 1 point (п. 6.3.1)', () => {
    expect(refereeRating(input, 2026).counted).toBe(true); // S1, S2, S3
    expect(refereeRating({ ...input, documents: [] }, 2026).counted).toBe(false); // только S1, S2
    expect(refereeRating({ ...input, category: null }, 2026).counted).toBe(false); // нет S2
    expect(refereeRating({ ...input, assignments: [] }, 2026).counted).toBe(false); // нет S1
  });
});

describe('places (п. 6.4)', () => {
  const row = (id: string, s1: number, s2: number, s3: number, s4: number, counted = true) => ({ id, s1, s2, s3, s4, total: s1 + s2 + s3 + s4, counted });

  it('higher R — higher; a tie goes to S1, then S2, S3, S4; a full tie — one place; not counted — no place', () => {
    const ranked = rankReferees([
      row('a', 3, 4, 1, 0),
      row('b', 4, 2, 2, 0),
      row('c', 4, 2, 1, 1),
      row('d', 4, 2, 1, 1),
      row('e', 9, 9, 0, 0, false),
      row('f', 1, 1, 1, 0),
    ]);
    expect(ranked.map((r) => [r.id, r.place])).toEqual([
      ['b', 1], ['c', 2], ['d', 2], ['a', 4], ['f', 5], ['e', null],
    ]);
  });
});

describe('attestation penalties in S3 (Table 3)', () => {
  it('a failed test and a late attestation take a point each from S3; the log says why', () => {
    const input: RatingInput = {
      ...base,
      documents: [{ documentId: 'd1', component: 'S3', title: 'Семинар', points: 3, date: '2026-02-11' }],
      extra: [
        { component: 'S3', title: 'Тест аттестации не сдан', basis: 'Аттестация', points: -1, date: '2026-03-01' },
        { component: 'S3', title: 'Несвоевременная аттестация', basis: 'Аттестация', points: -1, date: '2025-05-01' },
      ],
    };
    const r = refereeRating(input, 2026);
    expect(r.s3).toBe(2);
    expect(r.lines.find((l) => l.title === 'Тест аттестации не сдан')).toMatchObject({ component: 'S3', points: -1, source: null });
  });
});

