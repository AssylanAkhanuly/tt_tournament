/* Значки варианта 1 ✳ 20.12.2026 (просьбы владельца продукта: «по брендбуку», «не на каждом месте — только где нужны»):
   жирные скруглённые, плотности букв знака QTT. Их мало намеренно: значок стоит там, где он и есть кнопка (меню, листание,
   вход) и на карточке «Все составы». Рядом со словом, которое и так всё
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

export const IconNext = icon(<path d="M4 12h15.5M13 5l7 7-7 7" />, 'IconNext');
export const IconPrev = icon(<path d="M20 12H4.5M11 5l-7 7 7 7" />, 'IconPrev');
export const IconMenu = icon(<path d="M4 7.5h16M4 16.5h16" />, 'IconMenu');
export const IconClose = icon(<path d="m6 6 12 12M18 6 6 18" />, 'IconClose');
export const IconUser = icon(<><circle cx="12" cy="7.8" r="4" fill="currentColor" stroke="none" /><path d="M5 20c.6-3.6 3.4-5.4 7-5.4s6.4 1.8 7 5.4" /></>, 'IconUser');
