import { describe, expect, it } from 'vitest';

import { COUNTRIES, countryOf, regionsOfCountry } from './countries';

describe('country from region', () => {
  it('Kazakh regions, CIS names and foreign cities map to a country', () => {
    expect([countryOf('Алматы'), countryOf('Улытауская область'), countryOf('Кыргызстан'), countryOf('Бишкек'), countryOf('Ташкент'), countryOf('Москва')])
      .toEqual(['Казахстан', 'Казахстан', 'Кыргызстан', 'Кыргызстан', 'Узбекистан', 'Россия']);
    expect(countryOf('')).toBeNull();
  });

  it('a country lists every region value behind it', () => {
    expect(regionsOfCountry('Кыргызстан').sort()).toEqual(['Бишкек', 'Кыргызстан']);
    expect(regionsOfCountry('Казахстан')).toHaveLength(20);
    expect(regionsOfCountry('Атлантида')).toEqual([]);
  });

  it('Kazakhstan goes first', () => {
    expect(COUNTRIES[0]).toBe('Казахстан');
    expect(COUNTRIES).toContain('Китай');
  });
});
