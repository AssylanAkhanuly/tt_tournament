/* Разделы шапки и подвала ✳ 20.12.2026. Отдельным модулем: подвал — серверный компонент. */

import { DIVISION_LABEL, DIVISIONS } from '@/shared/lib/divisions';
import { documentsHref } from '@/shared/lib/siteMedia';

/* ✳ 24.12.2026 — по структуре сайта федерации: Главная · Федерация · Новости / Media · Мероприятия · Спортсмены · Рейтинг;
   «Галерея» и «Контакты» ушли внутрь разделов (вкладки страниц раздела — `SITE_NAV`). */
export const NAV: [href: string, label: string][] = [
  ['/', 'Главная'],
  ['/federation', 'Федерация'],
  ['/news', 'Новости'],
  ['/competitions', 'Соревнования'],
];
/** Справа от знака, у «Войти». */
export const RIGHT: [href: string, label: string][] = [
  ['/teams', 'Спортсмены'],
  ['/rating', 'Рейтинг'],
];
/** Меню разделов шапки ✳ 25.12.2026 (просьба владельца продукта: «подпункты — всё, что в таблице»): раздел с подпунктами по
 *  нажатию открывает их список; названия и порядок — как в структуре сайта от 19.12.2026 (столбцы 1–4 и «Рейтинг»). Категории
 *  мероприятий ведут на список соревнований с отбором по категории. «Главная» подпунктов не имеет. */
export const MENUS: Record<string, [href: string, label: string][]> = {
  '/federation': [
    ['/federation/history', 'История / О нас'],
    ['/federation', 'Руководство'],
    ['/documents/main', 'Документы · Основная'],
    ['/documents/para', 'Документы · Пара'],
    ['/documents/deaf', 'Документы · Сурдо'],
    ['/contacts', 'Контактная информация'],
  ],
  '/news': [
    ['/news', 'Статьи'],
    ['/videos', 'Обзоры и видео'],
    ['/gallery', 'Фотогалерея'],
  ],
  '/competitions': [
    ['/calendar?division=main', 'Календарь · Основная'],
    ['/calendar?division=para', 'Календарь · Пара'],
    ['/calendar?division=deaf', 'Календарь · Сурдо'],
    ['/competitions?category=main', 'Главные республиканские турниры'],
    ['/competitions?category=open', 'Открытые республиканские турниры'],
    ['/competitions?category=league', 'Евразийская лига настольного тенниса'],
  ],
  '/teams': [
    ['/teams', 'Национальная команда'],
    ['/teams/para', 'Пара-национальная команда'],
    ['/teams/deaf', 'Сурдо-национальная команда'],
  ],
  '/rating': [
    ['/rating', 'Игроки'],
    ['/rating/referees', 'Судьи'],
  ],
};

/** Меню колонками ✳ 25.12.2026 — у «Спортсменов» (выбор владельца продукта, вариант C по образцу Undrafted, dribbble.com/shots/26341346) и у
 *  других разделов, если понадобится. Колонка — заголовок (у команд — знак) и её пункты; строки всех колонок стоят вровень. */
export type MenuColumn = { title: string; mark?: 'main' | 'para' | 'deaf'; items: [href: string, label: string][] };

/** Команды и их возрастные составы (`?team=`). У каждой команды — знак одного вида на тёмно-синем кружке (✳ 25.12.2026, просьба владельца
 *  продукта «поправить значки»: снимок у национальной рядом со знаками у пара и сурдо выглядел чужим). */
export const TEAM_AGES: [query: string, label: string][] = [
  ['', 'Основная'],
  ['?team=junior', 'Юношеская · до 19/17'],
  ['?team=cadet', 'Кадетская · до 15/13'],
];
const team = (href: string, title: string, look: Pick<MenuColumn, 'mark'>): MenuColumn => ({ title, ...look, items: TEAM_AGES.map(([q, age]) => [href + q, age]) });

export const COLUMNS: Record<string, MenuColumn[]> = {
  '/teams': [
    team('/teams', 'Национальная команда', { mark: 'main' }),
    team('/teams/para', 'Пара-национальная команда', { mark: 'para' }),
    team('/teams/deaf', 'Сурдо-национальная команда', { mark: 'deaf' }),
  ],
};

/** «Федерация» в шапке — выпадающим меню с подменю ✳ 25.12.2026 (просьба владельца продукта: «многоуровневое меню, документы — только
 *  основная, пара, сурдо»): «Документы ›» открывает страницы документов команд (`documentsHref`). */
export type MenuNode = [href: string, label: string] | { label: string; items: [href: string, label: string, mark?: 'main' | 'para' | 'deaf'][] };
export const NESTED: Record<string, MenuNode[]> = {
  '/federation': [
    ['/federation/history', 'История / О нас'],
    ['/federation', 'Руководство'],
    { label: 'Документы', items: DIVISIONS.map((d): [string, string, 'main' | 'para' | 'deaf'] => [documentsHref(d), DIVISION_LABEL[d], d]) },
    ['/contacts', 'Контактная информация'],
  ],
  /* ✳ 27.12.2026 (просьба владельца продукта: «календарь — тоже многоуровневым, как остальные»): команда — отбор календаря. */
  '/competitions': [
    { label: 'Календарь соревнований', items: DIVISIONS.map((d): [string, string, 'main' | 'para' | 'deaf'] => [`/calendar?division=${d}`, DIVISION_LABEL[d], d]) },
    ...MENUS['/competitions'].filter(([href]) => href.startsWith('/competitions')),
  ],
};
