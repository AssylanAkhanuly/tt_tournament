import { describe, expect, it } from 'vitest';

import { eventLabel, eventOrder, eventsError, type EventKind } from './events';

describe('разряды турнира', () => {
  const all: EventKind[] = [{ discipline: 'team', sex: '' }, { discipline: 'doubles', sex: 'x' }, { discipline: 'singles', sex: 'f' }, { discipline: 'singles', sex: 'm' }];
  it('порядок и подписи', () => {
    expect([...all].sort(eventOrder).map(eventLabel)).toEqual(['Одиночный, мужчины', 'Одиночный, женщины', 'Парный, смешанный', 'Командный']);
  });
  it('смешанный — только парный; повтор и пустой набор — отказ', () => {
    expect(eventsError(all)).toBeNull();
    expect(eventsError([])).toBe('Выберите разряд.');
    expect(eventsError([{ discipline: 'team', sex: 'x' }])).toBe('Неизвестный разряд.');
    expect(eventsError([all[0], all[0]])).toBe('Разряд указан дважды.');
  });
});
