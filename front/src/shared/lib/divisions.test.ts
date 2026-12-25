import { describe, expect, it } from 'vitest';

import { divisionOfTitle } from './divisions';

describe('a document\'s team is read from its title', () => {
  it('para', () => {
    expect(divisionOfTitle('Положение о пара-чемпионате РК 2027')).toBe('para');
    expect(divisionOfTitle('Регламент: пара настольный теннис')).toBe('para');
    expect(divisionOfTitle('Паралимпийский отбор')).toBe('para');
  });
  it('deaf', () => {
    expect(divisionOfTitle('Сурдо-национальная команда: состав')).toBe('deaf');
    expect(divisionOfTitle('Положение о чемпионате среди глухих')).toBe('deaf');
  });
  it('words that only start like «пара» are the main team', () => {
    expect(divisionOfTitle('Параметры рейтинга')).toBe('main');
    expect(divisionOfTitle('Парад открытия')).toBe('main');
    expect(divisionOfTitle('Устав федерации')).toBe('main');
  });
});
