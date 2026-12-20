'use client';

/* Тема кабинета ✳ (14.12.2026; THEME — `tailwind.src.css`, блок `[data-app].dark`). Класс `dark` на `<html>` ставит
   скрипт до первой отрисовки (`THEME_SCRIPT` в `app/layout.tsx`) и `ThemeSync` при переходах.

   ✳ 16.12.2026 (решения владельца продукта: «платформу — как сайт», затем «убрать тёмную и светлую тему»): тема одна —
   тёмная в палитре сайта, во всех кабинетах, выбора нет (переключатель в настройках спортсмена снят, сохранённый выбор
   не читается). Класс не ставится на страницах сайта (у них своя тёмная разметка, `dark:` общих виджетов там не нужен),
   на табло и вещательной сетке (своя палитра). */

/** Где класса `dark` нет: сайт и вещание — разделом с подстраницами (`NOT_APP`) или ровно адресом (`NOT_APP_EXACT`).
 *  ✳ 20.12.2026 карточка спортсмена `/rating/<id>` — тоже страница сайта, а сайт светлый; в кабинете она — `/gsk/rating/<id>`. */
export const NOT_APP = ['/calendar', '/competitions', '/news', '/gallery', '/teams', '/federation', '/documents', '/partners', '/contacts', '/privacy', '/rating', '/preview', '/scoreboard', '/bracket'];
export const NOT_APP_EXACT = ['/'];

export const darkReady = (path: string) => !NOT_APP_EXACT.includes(path) && !NOT_APP.some((p) => path === p || path.startsWith(p + '/'));

/** Класс `dark` на `<html>` — по адресу: кабинет или нет. Страница «не найдено» бывает по любому адресу, а рамка у неё —
 *  сайта (`data-site`): она светлая ✳ 21.12.2026. */
export function applyTheme(path: string) {
  document.documentElement.classList.toggle('dark', darkReady(path) && !document.querySelector('[data-site]'));
}

/** Скрипт до первой отрисовки: без него тёмная страница мигала бы белым. Повторяет `applyTheme`. */
export const THEME_SCRIPT = `(function(){var p=location.pathname,n=${JSON.stringify(NOT_APP)},e=${JSON.stringify(NOT_APP_EXACT)};var site=e.indexOf(p)>=0||n.some(function(x){return p===x||p.indexOf(x+'/')===0});if(!site)document.documentElement.classList.add('dark')})();`;
