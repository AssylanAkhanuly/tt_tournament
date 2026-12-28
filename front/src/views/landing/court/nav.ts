/* Разделы шапки и подвала ✳ 20.12.2026. Отдельным модулем: подвал — серверный компонент. */

import { DIVISION_LABEL, DIVISIONS } from '@/shared/lib/divisions';
import { documentsHref } from '@/shared/lib/siteMedia';

/* ✳ 24.12.2026 — по структуре сайта федерации: Главная · Федерация · Новости / Media · Мероприятия · Спортсмены · Рейтинг;
   «Галерея» и «Контакты» ушли внутрь разделов (вкладки страниц раздела — `SITE_NAV`). ✳ 28.12.2026 (просьба владельца
   продукта): «Главной» в меню нет — на неё ведёт знак в «язычке» посередине (`Tongue`). */
export const NAV: [href: string, label: string][] = [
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
 *  мероприятий ведут на список соревнований с отбором по категории. */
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

/** «Федерация» в шапке — выпадающим меню с подменю ✳ 25.12.2026 (просьба владельца продукта: «многоуровневое меню, документы — только
 *  основная, пара, сурдо»): «Документы ›» открывает страницы документов команд (`documentsHref`). */
type Mark = 'main' | 'para' | 'deaf';
export type MenuNode = [href: string, label: string, mark?: Mark] | { label: string; items: [href: string, label: string, mark?: Mark][] };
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
  /* ✳ 28.12.2026 (просьба владельца продукта: «возраст — фильтром, а не в меню»): в меню — только команды, состав выбирают
     кнопкой «Возраст» на странице команды (`TeamsView`). */
  '/teams': MENUS['/teams'].map(([href, label], i): MenuNode => [href, label, DIVISIONS[i]]),
};
