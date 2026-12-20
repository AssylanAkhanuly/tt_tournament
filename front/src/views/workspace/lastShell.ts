/* Страница «Меню» — своя, `/menu` ✳ (13.12.2026, просьба владельца продукта: «меню — отдельная страница»). Раньше вкладка
   «Меню» открывала её на месте содержимого текущего раздела, и адрес оставался чужим (`/player/fees`). Разделы, роль и
   цифры человека знает кабинет, а не страница: каждый `RoleShell` запоминает здесь, какой он, и `/menu` рисует ту же
   оболочку. Память — в модуле и живёт до перезагрузки страницы; после неё (или открыли `/menu` по адресу) кабинет
   собирается заново по роли (`views/menu/shells.tsx`): роль последнего кабинета — в `sessionStorage`. */

import type { ReactNode } from 'react';

import type { RoleNavItem } from './RoleShell';

export const MENU_PATH = '/menu';

export type ShellMemory = {
  kind: string | string[];
  title: string;
  nav: RoleNavItem[];
  profileHref?: string;
  account?: ReactNode;
  accountBanner?: ReactNode;
  accountAvatar?: ReactNode;
  accountLinks?: ReactNode;
  /** Разделы человека в меню под карточкой в сайдбаре (компьютер) ✳ 16.12.2026. */
  accountMenu?: ReactNode;
  home?: string;
  /** Полоса над страницами кабинета — «профиль не подтверждён» ✳ 20.12.2026. */
  notice?: ReactNode;
};

let last: ShellMemory | null = null;
const KIND_KEY = 'menu-shell-kind';

export const rememberShell = (shell: ShellMemory) => {
  last = shell;
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(KIND_KEY, Array.isArray(shell.kind) ? (shell.kind[0] ?? '') : shell.kind);
  } catch {
    // Хранилище закрыто (приватный режим) — после перезагрузки возьмём первую роль человека.
  }
};

export const lastShell = () => last;

/** Роль последнего кабинета — переживает перезагрузку вкладки. */
export const lastShellKind = (): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem(KIND_KEY);
  } catch {
    return null;
  }
};
