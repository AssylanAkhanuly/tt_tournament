'use client';

/* Оболочка кабинета старшего тренера региона ✳ (19.11.2026, роль 12):
   `RoleShell` с его ролью и разделами. Новая страница кабинета оборачивается
   сюда. */

import { CalendarDays, UsersRound } from 'lucide-react';
import type { ReactNode } from 'react';

import { ROLE_REGION_REPRESENTATIVE, ROLE_REGIONAL_HEAD_COACH, useSession } from '@/entities/session';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import type { ShellSubItem } from '@/widgets/app-shell';
import { mvpOnly } from '@/shared/config/mvp';

/** Разделы кабинета. Новый раздел — строка здесь. */
const FULL_NAV: RoleNavItem[] = [
  { label: 'Соревнования', href: '/coach', icon: <CalendarDays size={16} /> },
  // Спортсмены своего региона ✳ (09.12.2026, просьба владельца продукта).
  { label: 'Спортсмены', href: '/coach/players', icon: <UsersRound size={16} /> },
  // «Рапорты» из меню сняты ✳ (09.12.2026, просьба владельца продукта); страница `/coach/reports` — по адресу.
];

/** В MVP — только «Соревнования» ✳ 21.12.2026: «Спортсмены» (рейтинг-лист региона) скрыты. */
const NAV = mvpOnly(FULL_NAV, (n) => n.label === 'Соревнования');

export function CoachShell({
  active,
  bleed,
  nav = NAV,
  context,
  home,
  sub,
  actions,
  sections,
  section,
  children,
}: {
  active: string;
  bleed?: boolean;
  /** Свои разделы вместо разделов кабинета — внутри турнира. */
  nav?: RoleNavItem[];
  context?: ReactNode;
  /** Куда ведёт знак в шапке (страница турнира — список турниров кабинета). */
  home?: string;
  sub?: ShellSubItem[];
  /** Полоса внизу рабочей области. */
  actions?: ReactNode;
  /** Разделы страницы вкладками (страница турнира) ✳ (09.12.2026): сайдбар остаётся разделами кабинета. */
  sections?: RoleNavItem[];
  section?: string;
  children: ReactNode;
}) {
  // Тренер-представитель ✳ (30.12.2026): тот же кабинет, но раздела «Спортсмены» — листа своего региона — у него нет.
  const senior = useSession().hasRole(ROLE_REGIONAL_HEAD_COACH);
  return (
    <RoleShell
      kind={[ROLE_REGIONAL_HEAD_COACH, ROLE_REGION_REPRESENTATIVE]}
      title={senior ? 'Старший тренер региона' : 'Тренер-представитель'}
      nav={senior ? nav : nav.filter((n) => n.href !== '/coach/players')}
      context={context}
      home={home}
      active={active}
      bleed={bleed}
      sub={sub}
      actions={actions}
      sections={sections}
      section={section}
    >
      {children}
    </RoleShell>
  );
}
