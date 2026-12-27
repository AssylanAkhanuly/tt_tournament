'use client';

/* Оболочка страниц кабинета судьи: `RoleShell` с ролью судьи и разделами
   кабинета. Новая страница кабинета оборачивается сюда. */

import type { ReactNode } from 'react';

import { ROLE_REFEREE } from '@/entities/session';
import { RegistrationNotice } from '@/features/player-registration';
import { REFEREE_NAV as NAV, REFEREE_PROFILE, RoleShell, type RoleNavItem } from '@/views/workspace';
import type { ShellSubItem } from '@/widgets/app-shell';

export function RefereeShell({
  active,
  bleed,
  phoneBare,
  nav = NAV,
  context,
  home,
  sub,
  actions,
  title,
  back,
  sections,
  section,
  children,
}: {
  active: string;
  bleed?: boolean;
  /** Телефон без шапки кабинета — экран сам рисует возврат. */
  phoneBare?: boolean;
  /** Свои разделы вместо разделов кабинета — внутри турнира. */
  nav?: RoleNavItem[];
  context?: ReactNode;
  /** Куда ведёт знак в шапке (страница турнира — список турниров кабинета). */
  home?: string;
  /** Подпункты активного раздела (вид экрана: «Месяц», «Таблица») ✳ 30.10.2026. */
  sub?: ShellSubItem[];
  /** Полоса внизу рабочей области. */
  actions?: ReactNode;
  /** Заголовок страницы внутри раздела (без вкладок) и стрелка «назад» перед ним. */
  title?: string;
  back?: { label: string; onPress: () => void };
  /** Разделы турнира вкладками и выбранный. */
  sections?: RoleNavItem[];
  section?: string;
  children: ReactNode;
}) {
  return (
    <RoleShell sub={sub} kind={ROLE_REFEREE} title="Судья" nav={nav} context={context}
      home={home} active={active} bleed={bleed} phoneBare={phoneBare} actions={actions}
      pageTitle={title} sections={sections ?? (title ? [] : undefined)} section={section} back={back} profileHref={REFEREE_PROFILE} notice={<RegistrationNotice />}>
      {children}
    </RoleShell>
  );
}

export { REFEREE_PROFILE };
