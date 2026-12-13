'use client';

/* Страница «Меню» (`/menu`) ✳ (13.12.2026): оболочка последнего кабинета с «Меню» вместо содержимого (`lastShell.ts`). */

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { homeFor, useSession } from '@/entities/session';

import { lastShell, type ShellMemory } from './lastShell';
import { RoleShell } from './RoleShell';

export function MenuView() {
  const router = useRouter();
  const { user, loading } = useSession();
  const [shell] = useState<ShellMemory | null>(lastShell);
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
