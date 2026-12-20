'use client';

/* Страница «Меню» (`/menu`) ✳ (13.12.2026): оболочка последнего кабинета с «Меню» вместо содержимого (`lastShell.ts`).
   Памяти нет (перезагрузили, открыли по адресу) — оболочка по роли последнего кабинета или первой роли человека
   (`shells.tsx`); такой нет — на главную роли. */

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { homeFor, useSession, workspacesOf, type SessionUser } from '@/entities/session';
import { lastShell, lastShellKind, RoleShell, type ShellMemory } from '@/views/workspace';

import { MENU_SHELLS } from './shells';

/** Оболочка для страниц без своего кабинета — «Меню» и «Добавить роль». */
export function shellFor(user: SessionUser | null): ShellMemory | null {
  const remembered = lastShell();
  if (remembered) return remembered;
  if (!user) return null;
  const own = workspacesOf(user).map((w) => w.kind);
  const kind = [lastShellKind(), ...own].find((k): k is string => !!k && own.includes(k) && k in MENU_SHELLS);
  return kind ? MENU_SHELLS[kind]() : null;
}

export function MenuView() {
  const router = useRouter();
  const { user, loading } = useSession();
  // Подписка на язык: оболочка из `shells.tsx` собирает подписи при отрисовке.
  useTranslation();
  const shell = loading ? null : shellFor(user);
  useEffect(() => {
    if (!shell && !loading) router.replace(user ? homeFor(user) : '/login?next=/menu');
  }, [shell, loading, user, router]);
  if (!shell) return null;
  return (
    <RoleShell {...shell} menuPage bleed>
      {null}
    </RoleShell>
  );
}
