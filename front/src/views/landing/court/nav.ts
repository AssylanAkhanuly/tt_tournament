/* Разделы шапки и подвала ✳ 20.12.2026. Отдельным модулем: подвал — серверный компонент. */

import { DIVISION_SPORT, DIVISIONS, type Division } from '@/shared/lib/divisions';

/* ✳ 24.12.2026 — по структуре сайта федерации: Главная · Федерация · Новости / Media · Мероприятия · Спортсмены · Рейтинг;
   «Галерея» и «Контакты» ушли внутрь разделов (вкладки страниц раздела — `SITE_NAV`). ✳ 28.12.2026 (решение владельца
   продукта): «Главной» в меню нет — на неё ведёт знак в шапке. */
export const NAV: [href: string, label: string][] = [
  ['/federation', 'Федерация'],
  ['/news', 'Новости'],
  ['/competitions', 'Соревнования'],
  ['/teams', 'Спортсмены'],
  // ✳ 31.12.2026, просьба федерации: между «Спортсменами» и «Рейтингом».
  ['/coaches', 'Тренеры'],
  ['/rating', 'Рейтинг'],
];
/** Меню разделов шапки ✳ 25.12.2026 (просьба владельца продукта: «подпункты — всё, что в таблице»): раздел с подпунктами по
 *  нажатию открывает их список; названия и порядок — как в структуре сайта от 19.12.2026 (столбцы 1–4 и «Рейтинг»). Категории
 *  мероприятий ведут на список соревнований с отбором по категории. ✳ 29.12.2026 (замечание федерации) «Главные» и «Открытые
 *  республиканские турниры» из меню убраны (отбор на `/competitions` остался), команды названы по виду спорта. */
export const MENUS: Record<string, [href: string, label: string][] | undefined> = {
  '/federation': [
    ['/federation/history', 'История / О нас'],
    ['/federation', 'Руководство'],
    ['/documents', 'Документы'],
    ['/contacts', 'Контактная информация'],
  ],
  '/news': [
    ['/news', 'Статьи'],
    ['/videos', 'Обзоры и видео'],
    ['/gallery', 'Фотогалерея'],
  ],
  '/competitions': [
    ['/calendar', 'Календарь соревнований'],
    ['/competitions?category=league', 'Евразийская лига настольного тенниса'],
  ],
  '/teams': [
    ['/teams', DIVISION_SPORT.main],
    ['/teams/para', DIVISION_SPORT.para],
    ['/teams/deaf', DIVISION_SPORT.deaf],
  ],
  '/rating': [
    ['/rating', 'Игроки'],
    ['/rating/referees', 'Судьи'],
  ],
};

/** Команды — со значками. ✳ 29.12.2026 (замечание федерации: «3 уровень тоже надо убрать с хедера и лучше оставить как табы»)
 *  подменю «Документы ›» и «Календарь соревнований ›» нет: основная, пара и сурдо — вкладки страниц (`DivisionTabs`).
 *  ✳ 28.12.2026 (просьба владельца продукта: «возраст — фильтром, а не в меню»): состав выбирают кнопкой «Возраст» на странице команды. */
export type MarkedLink = [href: string, label: string, mark: Division];
export const MARKED: Record<string, MarkedLink[]> = {
  '/teams': MENUS['/teams']!.map(([href, label], i): MarkedLink => [href, label, DIVISIONS[i]]),
};

/** Пункт меню открытой страницы: адрес целиком, а нет такого — страница, внутри которой мы находимся (`/documents/para` — «Документы»). */
export function currentLink(hrefs: string[], at: string): string | undefined {
  const path = at.split('?')[0];
  return hrefs.find((h) => h === at) ?? hrefs.filter((h) => path === h || path.startsWith(h + '/')).sort((a, b) => b.length - a.length)[0];
}
