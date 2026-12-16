'use client';

/* Тема кабинета ✳ (14.12.2026, решение владельца продукта: «настоящая тёмная тема»; THEME — `tailwind.src.css`,
   блок `[data-app].dark`). Выбор — на устройстве (`localStorage`), класс `dark` на `<html>` ставит скрипт до первой
   отрисовки (`THEME_SCRIPT` в `app/layout.tsx`) и `ThemeSync` при переходах.

   ✳ 16.12.2026 (решение владельца продукта: «платформу — как сайт»): тёмная — по умолчанию во всех кабинетах; светлую
   можно выбрать в настройках (пока переключатель есть у спортсмена). Класс не ставится на страницах сайта (у них своя
   тёмная разметка, `dark:` общих виджетов там не нужен), на табло и вещательной сетке (своя палитра). */

import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const KEY = 'fnt-theme';
/** Где класса `dark` нет: сайт и вещание — разделом с подстраницами (`NOT_APP`) или ровно адресом (`NOT_APP_EXACT`).
 *  Карточка спортсмена `/rating/<id>` — для вошедших и собрана из виджетов кабинета: тема ей нужна. */
export const NOT_APP = ['/calendar', '/competitions', '/news', '/gallery', '/search', '/teams', '/federation', '/documents', '/partners', '/contacts', '/scoreboard', '/bracket'];
export const NOT_APP_EXACT = ['/', '/rating', '/rating/referees'];

export const darkReady = (path: string) => !NOT_APP_EXACT.includes(path) && !NOT_APP.some((p) => path === p || path.startsWith(p + '/'));

const listeners = new Set<() => void>();

export function readTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

/** Класс `dark` на `<html>` — по выбору и по тому, готов ли к тёмной кабинет по адресу. */
export function applyTheme(path: string) {
  document.documentElement.classList.toggle('dark', readTheme() === 'dark' && darkReady(path));
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Хранилище закрыто (приватный режим) — тема живёт до перезагрузки.
  }
  applyTheme(location.pathname);
  listeners.forEach((l) => l());
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    readTheme,
    () => 'dark',
  );
}

/** Скрипт до первой отрисовки: без него тёмная страница мигала бы белым. Повторяет `applyTheme`. */
export const THEME_SCRIPT = `(function(){try{var p=location.pathname,n=${JSON.stringify(NOT_APP)},e=${JSON.stringify(NOT_APP_EXACT)};var site=e.indexOf(p)>=0||n.some(function(x){return p===x||p.indexOf(x+'/')===0});if(!site&&localStorage.getItem('${KEY}')!=='light')document.documentElement.classList.add('dark')}catch(e){}})();`;
