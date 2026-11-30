'use client';

/* Оболочка страниц кабинета судьи: `RoleShell` с ролью судьи и разделами
   кабинета. Новая страница кабинета оборачивается сюда. */

import { CalendarDays, FileText, Table2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { ROLE_REFEREE } from '@/entities/session';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import type { ShellSubItem } from '@/widgets/app-shell';

/** Разделы кабинета. Новый раздел — строка здесь. */
const NAV: RoleNavItem[] = [
  { label: 'Календарь', href: '/referee', icon: <CalendarDays size={16} /> },
  // Судья стола ✳ (22.11.2026, flows/09 Э9.2): текущий матч стола и ввод счёта.
  { label: 'Мой стол', href: '/referee/table', icon: <Table2 size={16} /> },
  // Свои документы для реестра и рейтинга судей ✳ (30.11.2026, flows/00j Э0.8, Э0.11; REFEREES.md).
  { label: 'Документы', href: '/referee/documents', icon: <FileText size={16} /> },
  // «Лига» из меню снята ✳ (23.11.2026, решение владельца продукта); страница
  // `/referee/league` (встречи Лиги, которые он судит) осталась по адресу.
];

/** Своя карточка судьи (Э0.8) — пункт «Профиль» в меню человека ✳ (30.11.2026), как у спортсмена. */
export const REFEREE_PROFILE = '/referee/profile';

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
  children: ReactNode;
}) {
  return (
    <RoleShell sub={sub} kind={ROLE_REFEREE} title="Судья" nav={nav} context={context}
      home={home} active={active} bleed={bleed} phoneBare={phoneBare} actions={actions}
      pageTitle={title} sections={title ? [] : undefined} back={back} profileHref={REFEREE_PROFILE}>
      {children}
    </RoleShell>
  );
}
