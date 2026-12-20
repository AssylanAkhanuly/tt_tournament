/* Значки варианта 1 ✳ 20.12.2026 (просьбы владельца продукта: «по брендбуку», «не на каждом месте — только где нужны»):
   жирные скруглённые, плотности букв знака QTT. Их мало намеренно: значок стоит там, где он и есть кнопка (меню, листание,
   вход на телефоне), где строка целиком — ссылка, и у голого числа места в рейтинге. Рядом со словом, которое и так всё
   говорит, — город, дата, телефон, заголовок, кнопка с подписью — значка нет. */

import type { ReactNode } from 'react';

function icon(body: ReactNode, name: string) {
  function Icon({ className = 'size-5' }: { className?: string }) {
    return (
      <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {body}
      </svg>
    );
  }
  Icon.displayName = name;
  return Icon;
}

export const IconOpen = icon(<path d="M5.5 18.5 18.3 5.7M7.5 5.5h11v11" />, 'IconOpen');
export const IconNext = icon(<path d="M4 12h15.5M13 5l7 7-7 7" />, 'IconNext');
export const IconPrev = icon(<path d="M20 12H4.5M11 5l-7 7 7 7" />, 'IconPrev');
export const IconMenu = icon(<path d="M4 7.5h16M4 16.5h16" />, 'IconMenu');
export const IconClose = icon(<path d="m6 6 12 12M18 6 6 18" />, 'IconClose');
export const IconUser = icon(<><circle cx="12" cy="7.8" r="4" fill="currentColor" stroke="none" /><path d="M5 20c.6-3.6 3.4-5.4 7-5.4s6.4 1.8 7 5.4" /></>, 'IconUser');
export const IconTrophy = icon(
  <path
    fill="currentColor"
    stroke="none"
    fillRule="evenodd"
    d="M6.5 3h11a1 1 0 0 1 1 1v.8H21a1 1 0 0 1 1 1V7.5a4.8 4.8 0 0 1-4.5 4.8 6.2 6.2 0 0 1-4.2 2.9v2.3h1.9a1.8 1.8 0 0 1 1.8 1.8V21H7v-1.7a1.8 1.8 0 0 1 1.8-1.8h1.9v-2.3a6.2 6.2 0 0 1-4.2-2.9A4.8 4.8 0 0 1 2 7.5V5.8a1 1 0 0 1 1-1h2.5V4a1 1 0 0 1 1-1Zm-1 4H4.2v.5c0 1 .6 1.9 1.4 2.3a7 7 0 0 1-.1-1.2V7Zm13 0v1.6c0 .4 0 .8-.1 1.2.8-.4 1.4-1.3 1.4-2.3V7h-1.3Z"
  />,
  'IconTrophy',
);
