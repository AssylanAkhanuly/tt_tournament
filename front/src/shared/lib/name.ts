import { eachName } from './side';

/** «Коновалов Сергей Геннадьевич» → «Коновалов С. Г.» ✳ (30.10.2026, решение
 *  владельца продукта): в матчах фамилия целиком, имя и отчество — инициалами.
 *  Одно слово остаётся как есть. У пары сокращаются оба имени, название команды — нет ✳ (30.12.2026). */
export const shortName = (full: string): string => eachName(full, shortPerson);

function shortPerson(full: string): string {
  const [family, ...rest] = full.trim().split(/\s+/);
  if (!family) return '';
  const initials = rest.filter(Boolean).map((w) => w[0].toUpperCase() + '.');
  return [family, ...initials].join(' ');
}
