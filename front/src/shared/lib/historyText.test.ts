import { describe, expect, it } from 'vitest';

import { parseHistory } from './historyText';

describe('текст «Истории»', () => {
  it('без разметки — просто абзацы', () => {
    expect(parseHistory('Первый.\n\nВторой.')).toEqual({ tagline: '', sections: [{ title: null, body: ['Первый.', 'Второй.'], list: [], items: [] }] });
  });

  it('разделы, список, ценности и годы', () => {
    const { tagline, sections } = parseHistory('# Девиз\n\n## Цели\n\n1. Раз.\n2. Два.\n\n## Хронология\n\nСобытия.\n\n### 1952 — Первые турниры\n\nТекст.\n\n### Уважение');
    expect(tagline).toBe('Девиз');
    expect(sections[0]).toMatchObject({ title: 'Цели', list: ['Раз.', 'Два.'] });
    expect(sections[1]).toEqual({ title: 'Хронология', body: ['События.'], list: [], items: [{ year: '1952', title: 'Первые турниры', body: ['Текст.'] }, { year: null, title: 'Уважение', body: [] }] });
  });
});
