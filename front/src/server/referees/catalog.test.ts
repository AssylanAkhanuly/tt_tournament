import { describe, expect, it } from 'vitest';

import { CATEGORIES, KINDS, suggestedPoints } from './catalog';

/* Подсказка баллов по таблицам Положения о рейтинге спортивных судей (п. 6.2.2–6.2.4) ✳ 30.11.2026:
   тест — спецификация чисел документа (TESTING.md: рейтинг судей — по TDD). */

describe('suggested points from the regulation tables', () => {
  it('a category certificate gives the S2 points of its category (Table 2)', () => {
    expect(CATEGORIES.map((c) => [c.id, suggestedPoints({ kind: 'category', category: c.id })])).toEqual([
      ['sport', 1], ['first', 2], ['national', 4], ['national_high', 5], ['white_badge', 8],
      ['blue_badge', 11], ['international', 11], ['gold_badge', 14], ['international_advanced', 14],
    ]);
    expect(suggestedPoints({ kind: 'category', category: null })).toBeNull();
  });

  it('S3 and S4 documents give the table value (Tables 3 and 4)', () => {
    expect(KINDS.filter((k) => k.id !== 'category').map((k) => [k.id, k.component, suggestedPoints({ kind: k.id })])).toEqual([
      ['seminar_online', 'S3', 1], ['seminar_offline', 'S3', 3], ['speaker_regional', 'S3', 3], ['speaker_national', 'S3', 5],
      ['award', 'S4', 1], ['gsk_member', 'S4', 2], ['region_chair', 'S4', 2],
    ]);
  });

  it('coefficient 1.5 applies only to an offline seminar outside the home region', () => {
    expect(suggestedPoints({ kind: 'seminar_offline', outsideRegion: true })).toBe(4.5);
    expect(suggestedPoints({ kind: 'seminar_online', outsideRegion: true })).toBe(1);
    expect(suggestedPoints({ kind: 'speaker_national', outsideRegion: true })).toBe(5);
  });
});
