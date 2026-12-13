/* Страница «Меню» — своя, `/menu` ✳ (13.12.2026, просьба владельца продукта: «меню — отдельная страница»). Раньше вкладка
   «Меню» открывала её на месте содержимого текущего раздела, и адрес оставался чужим (`/player/fees`). Разделы, роль и
   цифры человека знает кабинет, а не страница: каждый `RoleShell` запоминает здесь, какой он, и `/menu` рисует ту же
   оболочку. Открыли `/menu` по адресу, не заходя в кабинет, — ведём на главную своей роли. */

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
  home?: string;
};

let last: ShellMemory | null = null;

export const rememberShell = (shell: ShellMemory) => {
  last = shell;
};

export const lastShell = () => last;
