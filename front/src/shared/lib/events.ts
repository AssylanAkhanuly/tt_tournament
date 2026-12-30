/* Разряды одного турнира ✳ (30.12.2026, ENGINE.md «Несколько разрядов в одном турнире»): вид и пол. Чистые правила — одни на
   сервер и экран. */

import { DISCIPLINES, type Discipline } from './side';

export type EventSex = '' | 'm' | 'f' | 'x';
export type EventKind = { discipline: Discipline; sex: EventSex };

const NAME: Record<Discipline, string> = { singles: 'Одиночный', doubles: 'Парный', team: 'Командный' };
const SEX: Record<EventSex, string> = { '': '', m: 'мужчины', f: 'женщины', x: '' };
const SEXES: EventSex[] = ['m', 'f', '', 'x'];

/** Вид и пол порознь: «Одиночный» и «мужчины»; у смешанного и общего пола нет. */
export const eventParts = (e: EventKind): [string, string] => (e.sex === 'x' ? ['Смешанный', ''] : [NAME[e.discipline], SEX[e.sex]]);

/** «Одиночный, мужчины», «Смешанный», «Командный». */
export const eventLabel = (e: EventKind) => eventParts(e).filter(Boolean).join(', ');

/** Порядок разрядов: одиночный, парный, смешанный, командный; внутри — мужчины, женщины. */
export const eventOrder = (a: EventKind, b: EventKind) =>
  DISCIPLINES.indexOf(a.discipline) - DISCIPLINES.indexOf(b.discipline) || SEXES.indexOf(a.sex) - SEXES.indexOf(b.sex);

export const eventKey = (e: EventKind) => `${e.discipline}:${e.sex}`;

/** Почему такого набора не бывает; null — можно. */
export function eventsError(list: EventKind[]): string | null {
  if (!list.length) return 'Выберите разряд.';
  if (list.some((e) => !DISCIPLINES.includes(e.discipline) || !SEXES.includes(e.sex) || (e.sex === 'x' && e.discipline !== 'doubles'))) return 'Неизвестный разряд.';
  if (new Set(list.map(eventKey)).size !== list.length) return 'Разряд указан дважды.';
  return null;
}
