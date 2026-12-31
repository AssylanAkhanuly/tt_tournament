/* Разделы сайта ✳ (03.12.2026, «ТЗ новый сайт» §4 «Структура сайта»; порядок и группы — как в меню нынешнего
   ttfrk.kz: «Федерация ▾, Календарь ▾, Сборные, Рейтинг ▾, Результаты, Галерея, Контакты»). Одна запись на
   шапку, подвал и меню телефона: новый раздел — строка здесь. */

export type SiteLink = { href: string; label: string };
export type SiteNavItem = SiteLink & { items?: SiteLink[] };

export const SITE_NAV: SiteNavItem[] = [
  // ✳ 24.12.2026 — разделы по структуре сайта федерации от 19.12.2026 (docs/refs/struktura-sayta-2026-12-19.md): «Федерация»
  // (история, руководство, документы, контакты), «Новости / Media», «Мероприятия», «Спортсмены», «Рейтинг». Партнёры — на
  // каждой странице (`PagePartners`) и своей страницей из подвала.
  {
    href: '/federation',
    label: 'Федерация',
    items: [
      { href: '/federation/history', label: 'История' },
      { href: '/federation', label: 'Руководство' },
      { href: '/documents', label: 'Документы' },
      { href: '/contacts', label: 'Контакты' },
    ],
  },
  {
    href: '/news',
    label: 'Новости',
    items: [
      { href: '/news', label: 'Статьи' },
      { href: '/videos', label: 'Обзоры и видео' },
      { href: '/gallery', label: 'Фотогалерея' },
    ],
  },
  {
    href: '/calendar',
    label: 'Соревнования',
    items: [
      { href: '/calendar', label: 'Календарь' },
      { href: '/competitions', label: 'Все соревнования' },
    ],
  },
  {
    href: '/teams',
    label: 'Спортсмены',
    items: [
      { href: '/teams', label: 'Национальная' },
      { href: '/teams/para', label: 'Пара' },
      { href: '/teams/deaf', label: 'Сурдо' },
    ],
  },
  { href: '/coaches', label: 'Тренеры' },
  {
    href: '/rating',
    label: 'Рейтинг',
    // ✳ 12.12.2026, просьба владельца продукта.
    items: [
      { href: '/rating', label: 'Игроки' },
      { href: '/rating/referees', label: 'Судьи' },
    ],
  },
];

/** Активен ли раздел для адреса: сам адрес или вложенный (`/news/<slug>` — «Новости», значит и «Федерация»). */
export function isActive(item: SiteNavItem, path: string): boolean {
  const hit = (href: string) => path === href || path.startsWith(href + '/');
  return hit(item.href) || (item.items ?? []).some((i) => hit(i.href));
}
