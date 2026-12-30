import { describe, expect, it } from 'vitest';

import { shortName } from './name';
import { sideError, sideName, sideRating } from './side';

describe('сторона матча', () => {
  it('пара — имена через дробь, команда — название в кавычках', () => {
    expect(sideName('', ['Иванов Иван', 'Петров Пётр'])).toBe('Иванов Иван / Петров Пётр');
    expect(sideName('Астана 1', ['Иванов Иван'])).toBe('«Астана 1»');
  });
  it('в матчах сокращаются оба игрока пары, название команды — нет', () => {
    expect(shortName('Иванов Иван Ильич / Петров Пётр')).toBe('Иванов И. И. / Петров П.');
    expect(shortName('«Астана 1»')).toBe('«Астана 1»');
    expect(shortName('Иванов Иван')).toBe('Иванов И.');
  });
  it('рейтинг пары — средний, команды — средний троих сильнейших', () => {
    expect(sideRating([20, 10], 'doubles')).toBe(15);
    expect(sideRating([10, 40, 20, 30], 'team')).toBe(30);
    expect(sideRating([20, null], 'doubles')).toBe(20);
    expect(sideRating([null, null], 'doubles')).toBeNull();
  });
  it('состав стороны', () => {
    expect(sideError('doubles', '', ['m'], false)).toBe('В паре — двое.');
    expect(sideError('doubles', '', ['m', 'm'], true)).toBe('Смешанная пара — мужчина и женщина.');
    expect(sideError('doubles', '', ['m', 'f'], true)).toBeNull();
    expect(sideError('team', 'Астана', ['m', 'm'], false)).toBe('В команде — от 3 до 5 игроков.');
    expect(sideError('team', ' ', ['m', 'm', 'm'], false)).toBe('Укажите название команды.');
    expect(sideError('team', 'Астана', ['m', 'm', 'm'], false)).toBeNull();
  });
});
