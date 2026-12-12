/* Разделы сайта ✳ (03.12.2026, «ТЗ новый сайт» §4 «Структура сайта»; порядок и группы — как в меню нынешнего
   ttfrk.kz: «Федерация ▾, Календарь ▾, Сборные, Рейтинг ▾, Результаты, Галерея, Контакты»). Одна запись на
   шапку, подвал и меню телефона: новый раздел — строка здесь. */

export type SiteLink = { href: string; label: string };
export type SiteNavItem = SiteLink & { items?: SiteLink[] };

export const SITE_NAV: SiteNavItem[] = [
  {
    href: '/federation',
    label: 'Федерация',
    items: [
      { href: '/federation', label: 'Руководство' },
      { href: '/news', label: 'Новости' },
      { href: '/documents', label: 'Документы' },
      { href: '/partners', label: 'Партнёры' },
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
  { href: '/teams', label: 'Сборные' },
  {
    href: '/rating',
    label: 'Рейтинг',
    // ✳ 12.12.2026, просьба владельца продукта.
    items: [
      { href: '/rating', label: 'Спортсмены' },
      { href: '/rating/referees', label: 'Судьи' },
    ],
  },
  { href: '/gallery', label: 'Галерея' },
  { href: '/contacts', label: 'Контакты' },
];

/** Активен ли раздел для адреса: сам адрес или вложенный (`/news/<slug>` — «Новости», значит и «Федерация»). */
export function isActive(item: SiteNavItem, path: string): boolean {
  const hit = (href: string) => path === href || path.startsWith(href + '/');
  return hit(item.href) || (item.items ?? []).some((i) => hit(i.href));
}
