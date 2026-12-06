import { CIS, FOREIGN, REGIONS } from './regions';

/* Страна спортсмена — из региона ✳ (04.12.2026, просьба владельца продукта: отбор листа по стране у председателя
   ГСК). Отдельного поля страны у карточки нет: регион — закреплённый список (`regions.ts`), где области и города
   Казахстана, страны СНГ названием и зарубежные города из листов федерации. Страна выводится из него; новый
   зарубежный город — строка здесь (иначе проверка ниже упадёт при запуске). */

export const KAZAKHSTAN = 'Казахстан';

/** Зарубежные города листов → страна. */
const CITY_COUNTRY: Record<string, string> = {
  Ташкент: 'Узбекистан', Андижан: 'Узбекистан', Самарканд: 'Узбекистан', Фергана: 'Узбекистан',
  Бишкек: 'Кыргызстан', Баку: 'Азербайджан', Пекин: 'Китай',
  Москва: 'Россия', 'Санкт-Петербург': 'Россия', Екатеринбург: 'Россия', Краснодар: 'Россия', Казань: 'Россия',
  Оренбург: 'Россия', Архангельск: 'Россия', 'Нижний Новгород': 'Россия',
};
for (const city of FOREIGN) if (!CITY_COUNTRY[city]) throw new Error(`Страна города «${city}» не задана (rating/countries.ts)`);

/** Страна региона карточки; пустой или неизвестный регион — null. */
export function countryOf(region: string): string | null {
  if (REGIONS.includes(region)) return KAZAKHSTAN;
  if (CIS.includes(region)) return region;
  return CITY_COUNTRY[region] ?? null;
}

/** Страны для отбора: Казахстан первым, остальные по алфавиту. */
export const COUNTRIES = [KAZAKHSTAN, ...[...new Set([...CIS, ...Object.values(CITY_COUNTRY)])].sort((a, b) => a.localeCompare(b, 'ru'))];

/** Значения региона, которые дают эту страну (для отбора листа `region IN (…)`); чужая страна — пусто. */
export function regionsOfCountry(country: string): string[] {
  return [...REGIONS, ...CIS, ...FOREIGN].filter((r) => countryOf(r) === country);
}
