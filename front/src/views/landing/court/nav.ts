/* Разделы шапки и подвала ✳ 20.12.2026. Отдельным модулем: подвал — серверный компонент. */

export const NAV: [href: string, label: string][] = [
  ['/', 'Главная'],
  ['/federation', 'Федерация'],
  ['/competitions', 'Соревнования'],
  ['/teams', 'Сборные'],
  ['/rating', 'Рейтинг'],
];
/** Справа от знака, у «Войти». */
export const RIGHT: [href: string, label: string][] = [
  ['/gallery', 'Галерея'],
  ['/contacts', 'Контакты'],
];
