import { describe, expect, it } from 'vitest';

import en from './locales/en/site.json';
import kk from './locales/kk/site.json';
import { siteText } from './siteText';

describe('перевод сайта', () => {
  it('русский и незнакомые строки — как есть', () => {
    expect(siteText('Новости', 'ru')).toBe('Новости');
    expect(siteText('Кубок Байтерек', 'en')).toBe('Кубок Байтерек');
  });

  it('даты', () => {
    expect(siteText('31 декабря 2026', 'en')).toBe('31 December 2026');
    expect(siteText('15–17 декабря 2026', 'kk')).toBe('2026 жылғы 15–17 желтоқсан');
    expect(siteText('30 ноября – 2 декабря 2026', 'en')).toBe('30 November – 2 December 2026');
    expect(siteText('Декабрь 2026', 'en')).toBe('December 2026');
    expect(siteText('15 дек', 'kk')).toBe('15 жел');
    expect(siteText('20 мая 2026', 'en')).toBe('20 May 2026');
  });

  it('числа и составные подписи', () => {
    expect(siteText('Через 26 д 17 ч', 'en')).toBe('In 26 d 17 h');
    expect(siteText('Стол 3 · 1/8 финала', 'en')).toBe('Table 3 · 1/8 final');
    expect(siteText('Фильтр · 2', 'kk')).toBe('Сүзгі · 2');
  });

  it('«Рейтинг» — раздел и число спортсмена', () => {
    expect(siteText('Рейтинг', 'en')).toBe('Rankings');
    expect(siteText('Рейтинг', 'en', 'число')).toBe('Rating');
    expect(siteText('Год', 'en', 'число')).toBe('Year');
    expect(siteText('Рейтинг', 'ru', 'число')).toBe('Рейтинг');
  });

  it('словари — с одними и теми же строками', () => {
    expect(Object.keys(kk).sort()).toEqual(Object.keys(en).sort());
  });
});
