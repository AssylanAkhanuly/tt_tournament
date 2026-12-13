'use client';

/* Тема кабинета ✳ (14.12.2026, решение владельца продукта: «настоящая тёмная тема»; THEME — `tailwind.src.css`,
   блок `[data-app].dark`). Выбор — на устройстве (`localStorage`), класс `dark` на `<html>` ставит скрипт до первой
   отрисовки (`THEME_SCRIPT` в `app/layout.tsx`) и `ThemeSync` при переходах.

   Тёмная пока только в кабинете спортсмена (`/player…` и его «Меню» `/menu`): остальные кабинеты в тёмной не
   проверены, а человек с несколькими ролями увидел бы их наполовину перекрашенными. Новый кабинет — строка в
   `DARK_READY`. */

import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const KEY = 'fnt-theme';
export const DARK_READY = ['/player', '/menu'];

export const darkReady = (path: string) => DARK_READY.some((p) => path === p || path.startsWith(p + '/'));

const listeners = new Set<() => void>();

export function readTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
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
    () => 'light',
  );
}

/** Скрипт до первой отрисовки: без него тёмная страница мигала бы белым. Повторяет `applyTheme`. */
export const THEME_SCRIPT = `(function(){try{var p=location.pathname,r=${JSON.stringify(DARK_READY)};var ok=r.some(function(x){return p===x||p.indexOf(x+'/')===0});if(ok&&localStorage.getItem('${KEY}')==='dark')document.documentElement.classList.add('dark')}catch(e){}})();`;
