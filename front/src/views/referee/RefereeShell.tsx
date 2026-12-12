'use client';

/* Оболочка страниц кабинета судьи: `RoleShell` с ролью судьи и разделами
   кабинета. Новая страница кабинета оборачивается сюда. */

import { CalendarDays, ClipboardCheck, FileText, History, House, ListOrdered, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';

import { ROLE_REFEREE } from '@/entities/session';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import type { ShellSubItem } from '@/widgets/app-shell';

/** Разделы кабинета. Новый раздел — строка здесь. */
const NAV: RoleNavItem[] = [
  // Главная вместо календаря и «Моего стола» ✳ (01.12.2026, решение владельца продукта): матч стола, назначения,
  // приём заявок судей — на ней (`RefereeHome`).
  { label: 'Главная', href: '/referee', icon: <House size={16} /> },
  // Календарь турниров — подать заявку на судейство ✳ (08.12.2026, просьба владельца продукта): «Подробнее» ведёт на
  // страницу турнира кабинета судьи с полосой «Подать заявку».
  { label: 'Календарь', href: '/referee/calendar', icon: <CalendarDays size={16} /> },
  // Рейтинг судей открыт судьям ✳ (07.12.2026, TZ.md §7.2; REFEREES.md «Рейтинг судей»).
  { label: 'Рейтинг судей', href: '/referee/rating', icon: <Trophy size={16} /> },
  // Онлайн-аттестация ✳ (08.12.2026, flows/00j Э0.14; REFEREES.md «Аттестация»): своим разделом и карточкой сбоку
  // в профиле (как медкарта у сборной) — обе ведут на `/referee/attestation` (просьба владельца продукта).
  { label: 'Аттестация', href: '/referee/attestation', icon: <ClipboardCheck size={16} /> },
  // Журнал начислений, документы и история судейства — разделами меню ✳ (08.12.2026, просьба владельца продукта); сюда же
  // ведут плитки своего профиля.
  { label: 'Журнал начислений', href: '/referee/journal', icon: <ListOrdered size={16} /> },
  { label: 'Документы', href: '/referee/documents', icon: <FileText size={16} /> },
  { label: 'История судейства', href: '/referee/history', icon: <History size={16} /> },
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
