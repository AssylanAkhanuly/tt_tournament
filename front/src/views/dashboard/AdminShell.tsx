'use client';

/* Оболочка страниц кабинета администратора федерации: `RoleShell` с ролью
   администратора и разделами кабинета. Новая страница кабинета оборачивается
   сюда. Страницы сайта ведёт технический админ (роль 27) ✳ 29.12.2026: в меню администратора
   федерации их нет. */

import { CalendarDays, ClipboardCheck, Contact, Files, GalleryHorizontalEnd, GraduationCap, Handshake, Images, Inbox, Newspaper, ScrollText, Trophy, UserRoundCog, UsersRound, Video } from 'lucide-react';
import type { ReactNode } from 'react';

import { ROLE_FEDERATION_ADMIN, ROLE_TECHNICAL_ADMIN, useSession } from '@/entities/session';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import { LEAGUE_OFFICE, OFFICE_TABS } from '@/views/league/officeTabs';
import type { ShellSubItem } from '@/widgets/app-shell';
import { boardViews } from '@/widgets/tournament-board';

/** Разделы кабинета. Новый раздел — строка здесь. */
const NAV: RoleNavItem[] = [
  // Евразийская лига — вид «Календаря», а не свой раздел ✳ (19.11.2026,
  // решение владельца продукта): `DashboardView`, `?view=league`.
  { label: 'Календарь', href: '/dashboard', icon: <CalendarDays size={16} />, group: 'Соревнования', children: boardViews('/dashboard', '') },
  // Оргкомитет ЕЛНТ ✳ (29.12.2026, LEAGUE.md «Роли Лиги»): заявки, взносы, реестр, роли — `/league`, подпунктами.
  // Подпункты стоят в меню всегда: оно одно на все страницы кабинета.
  { label: 'Лига', href: LEAGUE_OFFICE, icon: <Trophy size={16} />, group: 'Соревнования', children: OFFICE_TABS.map(({ label, href }) => ({ label, href })) },
  // «Рапорты» (группа «Сборная») из меню сняты ✳ (09.12.2026, просьба владельца продукта); страница
  // `/dashboard/reports` осталась по адресу (NATIONAL.md «Рапорт в федерацию»).
  // Онлайн-аттестация судей: база вопросов, настройки, результаты и попытки ✳ (08.12.2026, решение владельца продукта:
  // ведёт администратор; REFEREES.md «Аттестация»).
  { label: 'Аттестация', href: '/dashboard/attestation', icon: <ClipboardCheck size={16} />, group: 'Судьи' },
  // Пользователи и роли, журнал действий ✳ (30.11.2026, flows/01 Э1.5, Э1.7; ACCESS.md).
  { label: 'Пользователи', href: '/dashboard/users', icon: <UsersRound size={16} />, group: 'Управление' },
  { label: 'Журнал', href: '/dashboard/log', icon: <ScrollText size={16} />, group: 'Управление', secondary: true },
  // Письма с формы сайта: персональные данные, поэтому здесь, а не у технического админа (ACCESS.md).
  { label: 'Обращения', href: '/dashboard/site/feedback', icon: <Inbox size={16} />, group: 'Управление', secondary: true },
];

/** Разделы технического админа — контент сайта ✳ (28.12.2026). В меню администратора федерации их нет ✳ 29.12.2026, решение
 *  владельца продукта: сайт ведёт отдельная роль. */
const SITE_NAV: RoleNavItem[] = [
  // Новости сайта ✳ (30.11.2026, flows/01 Э1.8, Э1.14; SITE.md «Новости»).
  { label: 'Новости', href: '/dashboard/news', icon: <Newspaper size={16} />, group: 'Сайт' },
  // Остальной контент сайта ✳ (03.12.2026, «ТЗ новый сайт» §9; SITE.md): баннер, руководство, документы,
  // галерея, партнёры, контакты, обращения. Календарь сайта — опубликованный «Календарь» ✳ 12.12.2026.
  { label: 'Баннер', href: '/dashboard/site/banners', icon: <GalleryHorizontalEnd size={16} />, group: 'Сайт' },
  { label: 'Руководство', href: '/dashboard/site/leaders', icon: <UserRoundCog size={16} />, group: 'Сайт' },
  { label: 'Тренеры', href: '/dashboard/site/coaches', icon: <GraduationCap size={16} />, group: 'Сайт' },
  { label: 'Документы', href: '/dashboard/site/documents', icon: <Files size={16} />, group: 'Сайт' },
  { label: 'Галерея', href: '/dashboard/site/gallery', icon: <Images size={16} />, group: 'Сайт' },
  // Ролики и трансляции — своим пунктом ✳ 29.12.2026: подпунктом «Галереи» федерация их не нашла.
  { label: 'Видео YouTube', href: '/dashboard/site/gallery?view=video', icon: <Video size={16} />, group: 'Сайт' },
  { label: 'Партнёры', href: '/dashboard/site/partners', icon: <Handshake size={16} />, group: 'Сайт' },
  { label: 'Контакты', href: '/dashboard/site/contacts', icon: <Contact size={16} />, group: 'Сайт' },
];

export function AdminShell({
  active,
  title,
  bleed,
  canvas,
  nav = NAV,
  context,
  home,
  sub,
  child,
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
  /** Выбранный подпункт активного раздела («Лига» → «Взносы»). */
  child?: string;
  /** Страница внутри кабинета ✳ (21.11.2026): разделы вкладками и
   *  выбранный — см. `RoleShell`. Сайдбар при этом — разделы кабинета. */
  sections?: RoleNavItem[];
  section?: string;
  children: ReactNode;
}) {
  const { hasRole } = useSession();
  // По прямой ссылке (из «Журнала») страницу сайта открывает и администратор федерации без этой роли — со своим меню.
  const technical = nav === NAV && SITE_NAV.some((n) => n.label === active) && hasRole(ROLE_TECHNICAL_ADMIN);
  return (
    <RoleShell
      sub={sub}
      kind={technical ? ROLE_TECHNICAL_ADMIN : ROLE_FEDERATION_ADMIN}
      title={technical ? 'Технический админ' : 'Администратор федерации'}
      nav={technical ? SITE_NAV : child ? nav.map((n) => (n.label === active ? { ...n, children: n.children?.map((c) => ({ ...c, active: c.label === child })) } : n)) : nav}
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
