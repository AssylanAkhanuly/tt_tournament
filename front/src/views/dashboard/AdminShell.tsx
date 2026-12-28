'use client';

/* Оболочка страниц кабинета администратора федерации: `RoleShell` с ролью
   администратора и разделами кабинета. Новая страница кабинета оборачивается
   сюда. Страницы группы «Сайт» открыты и техническому админу ✳ (28.12.2026, роль 27): та же страница, а в меню — только
   эти разделы. */

import { CalendarDays, ClipboardCheck, Contact, Files, GalleryHorizontalEnd, Handshake, Images, Inbox, Newspaper, ScrollText, UserRoundCog, UsersRound } from 'lucide-react';
import type { ReactNode } from 'react';

import { ROLE_FEDERATION_ADMIN, ROLE_TECHNICAL_ADMIN, useSession } from '@/entities/session';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import type { ShellSubItem } from '@/widgets/app-shell';

/** Разделы кабинета. Новый раздел — строка здесь. */
const NAV: RoleNavItem[] = [
  // Евразийская лига — вид «Календаря», а не свой раздел ✳ (19.11.2026,
  // решение владельца продукта): `DashboardView`, `?view=league`.
  { label: 'Календарь', href: '/dashboard', icon: <CalendarDays size={16} />, group: 'Соревнования' },
  // «Рапорты» (группа «Сборная») из меню сняты ✳ (09.12.2026, просьба владельца продукта); страница
  // `/dashboard/reports` осталась по адресу (NATIONAL.md «Рапорт в федерацию»).
  // Онлайн-аттестация судей: база вопросов, настройки, результаты и попытки ✳ (08.12.2026, решение владельца продукта:
  // ведёт администратор; REFEREES.md «Аттестация»).
  { label: 'Аттестация', href: '/dashboard/attestation', icon: <ClipboardCheck size={16} />, group: 'Судьи' },
  // Пользователи и роли, журнал действий ✳ (30.11.2026, flows/01 Э1.5, Э1.7; ACCESS.md).
  { label: 'Пользователи', href: '/dashboard/users', icon: <UsersRound size={16} />, group: 'Управление' },
  { label: 'Журнал', href: '/dashboard/log', icon: <ScrollText size={16} />, group: 'Управление', secondary: true },
  // Новости сайта ✳ (30.11.2026, flows/01 Э1.8, Э1.14; SITE.md «Новости»).
  { label: 'Новости', href: '/dashboard/news', icon: <Newspaper size={16} />, group: 'Сайт' },
  // Остальной контент сайта ✳ (03.12.2026, «ТЗ новый сайт» §9; SITE.md): баннер, руководство, документы,
  // галерея, партнёры, контакты, обращения. Календарь сайта — опубликованный «Календарь» ✳ 12.12.2026.
  { label: 'Баннер', href: '/dashboard/site/banners', icon: <GalleryHorizontalEnd size={16} />, group: 'Сайт', secondary: true },
  { label: 'Руководство', href: '/dashboard/site/leaders', icon: <UserRoundCog size={16} />, group: 'Сайт', secondary: true },
  { label: 'Документы', href: '/dashboard/site/documents', icon: <Files size={16} />, group: 'Сайт', secondary: true },
  { label: 'Галерея', href: '/dashboard/site/gallery', icon: <Images size={16} />, group: 'Сайт', secondary: true },
  { label: 'Партнёры', href: '/dashboard/site/partners', icon: <Handshake size={16} />, group: 'Сайт', secondary: true },
  { label: 'Контакты', href: '/dashboard/site/contacts', icon: <Contact size={16} />, group: 'Сайт', secondary: true },
  { label: 'Обращения', href: '/dashboard/site/feedback', icon: <Inbox size={16} />, group: 'Сайт', secondary: true },
];

/** Разделы технического админа: сайт без «Обращений» — в них персональные данные (ACCESS.md). */
const SITE_NAV: RoleNavItem[] = NAV.filter((n) => n.group === 'Сайт' && n.label !== 'Обращения').map((n) => ({ ...n, secondary: false }));

export function AdminShell({
  active,
  title,
  bleed,
  canvas,
  nav = NAV,
  context,
  home,
  sub,
  sections,
  section,
  children,
}: {
  active: string;
  title?: string;
  bleed?: boolean;
  canvas?: boolean;
  /** Свои разделы вместо разделов кабинета — внутри турнира. */
  nav?: RoleNavItem[];
  context?: ReactNode;
  /** Куда ведёт знак в шапке (страница турнира — список турниров кабинета). */
  home?: string;
  /** Подпункты активного раздела (вид экрана: «Месяц», «Таблица») ✳ 30.10.2026. */
  sub?: ShellSubItem[];
  /** Страница внутри кабинета ✳ (21.11.2026): разделы вкладками и
   *  выбранный — см. `RoleShell`. Сайдбар при этом — разделы кабинета. */
  sections?: RoleNavItem[];
  section?: string;
  children: ReactNode;
}) {
  const { hasRole } = useSession();
  const technical = nav === NAV && SITE_NAV.some((n) => n.label === active) && !hasRole(ROLE_FEDERATION_ADMIN);
  return (
    <RoleShell
      sub={sub}
      kind={technical ? ROLE_TECHNICAL_ADMIN : ROLE_FEDERATION_ADMIN}
      title={technical ? 'Технический админ' : 'Администратор федерации'}
      nav={technical ? SITE_NAV : nav}
      context={context}
      home={home}
      active={active}
      pageTitle={title}
      bleed={bleed}
      canvas={canvas}
      sections={sections}
      section={section}
    >
      {children}
    </RoleShell>
  );
}
