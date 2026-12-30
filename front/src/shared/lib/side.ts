/* Сторона матча ✳ (30.12.2026, ENGINE.md «Разряд: одиночный, парный, командный»): игрок, пара или команда. Чистые правила — одни
   на сервер и экран: как сторона называется, сколько в ней игроков, какой у неё рейтинг. */

export type Discipline = 'singles' | 'doubles' | 'team';
export const DISCIPLINES: Discipline[] = ['singles', 'doubles', 'team'];

/** Игроков в стороне. Пара — двое; команда — от трёх (система A–X, B–Y, C–Z) до пяти: пятеро — значение наше, QUESTIONS 28.1. */
export const SIDE_SIZE: Record<Discipline, { min: number; max: number }> = {
  singles: { min: 1, max: 1 },
  doubles: { min: 2, max: 2 },
  team: { min: 3, max: 5 },
};

/** Имена игроков пары в одной строке. */
export const PAIR_JOIN = ' / ';

/** «Иванов Иван / Петров Пётр»; у команды — «Астана 1» в кавычках: по ним имя не сокращают до инициалов. */
export const sideName = (title: string, names: string[]) => (title ? `«${title}»` : names.join(PAIR_JOIN));

/** Правило имени — к каждому игроку пары; название команды остаётся как есть. */
export const eachName = (full: string, rule: (name: string) => string) =>
  full.startsWith('«') ? full : full.split(PAIR_JOIN).map(rule).join(PAIR_JOIN);

/** Рейтинг стороны для посева: средний у пары (ENGINE.md), у команды — средний троих сильнейших, они и играют (правило наше).
 *  Игрок без карточки в среднем не участвует; карточек нет ни у кого — null. */
export function sideRating(values: (number | null)[], discipline: Discipline): number | null {
  const known = values.filter((v): v is number => v !== null).sort((a, b) => b - a);
  const used = discipline === 'team' ? known.slice(0, SIDE_SIZE.team.min) : known;
  return used.length ? used.reduce((s, v) => s + v, 0) / used.length : null;
}

/** Почему из этих игроков стороны не собрать; null — можно. `sexes` — пол каждого, нужен смешанной паре. */
export function sideError(discipline: Discipline, title: string, sexes: string[], mixed: boolean): string | null {
  const { min, max } = SIDE_SIZE[discipline];
  if (sexes.length < min || sexes.length > max) return discipline === 'doubles' ? 'В паре — двое.' : `В команде — от ${min} до ${max} игроков.`;
  if (discipline === 'team' && !title.trim()) return 'Укажите название команды.';
  if (discipline === 'doubles' && mixed && [...sexes].sort().join('') !== 'fm') return 'Смешанная пара — мужчина и женщина.';
  return null;
}
