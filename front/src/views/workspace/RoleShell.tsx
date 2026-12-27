'use client';

/* Оболочка кабинета роли ✳ (28.10.2026): проверка роли и `AppShell` с
   разделами. Кабинет роли — это вызов `RoleShell` со своей ролью и меню, а не
   копия проверки и шапки: так собраны администратор федерации, судья и
   спортсмен.

   Только тем, у кого роль есть: остальных уводим на вход. Права проверяет
   сервер.

   Должности турнира (главный судья, главный секретарь, заместитель; врач соревнований — нет, у него свой кабинет ✳ 17.12.2026)
   — `underReferee`: у судьи их
   страницы открываются в кабинете «Судья» — его меню, его название, знак ведёт на его главную ✳ (13.12.2026, просьба
   владельца продукта: «в разделе судьи, а не отдельной ролью»). Без роли судьи — по-прежнему свой кабинет. */

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { ROLE_REFEREE, useSession, workspacesOf } from '@/entities/session';
import { AppShell, type ShellNavItem, type ShellSubItem } from '@/widgets/app-shell';

import { MENU_PATH, rememberShell } from './lastShell';
import { REFEREE_NAV, REFEREE_PROFILE } from './refereeCabinet';

export type RoleNavItem = ShellNavItem & { href: string };

export function RoleShell({
  kind,
  title,
  nav,
  active,
  pageTitle,
  back,
  profileHref,
  account,
  accountBanner,
  accountAvatar,
  accountLinks,
  accountMenu,
  bleed,
  canvas,
  phoneBare,
  context,
  home,
  sub,
  actions,
  sections,
  section,
  underReferee,
  menuPage,
  floatActions,
  notice,
  children,
}: {
  /** Вид роли (`Role.kind` на сервере), без которой в кабинет не пускаем;
      списком — пускаем с любой из них (кабинет сборной: главный тренер,
      консультант, тренер сборной). */
  kind: string | string[];
  /** Название роли — первая строка меню человека. */
  title: string;
  /** Разделы кабинета; пусто — кабинет без разделов. */
  nav: RoleNavItem[];
  active?: string;
  pageTitle?: string;
  /** «Назад» перед заголовком страницы. */
  back?: { label: string; onPress: () => void };
  /** «Профиль» в меню человека — страница, а не окно. */
  profileHref?: string;
  /** Цифры человека на «Меню» телефона. */
  account?: ReactNode;
  accountBanner?: ReactNode;
  accountAvatar?: ReactNode;
  /** Страницы профиля строками на «Меню». */
  accountLinks?: ReactNode;
  /** Разделы человека в меню под карточкой в сайдбаре (компьютер) ✳ 16.12.2026. */
  accountMenu?: ReactNode;
  bleed?: boolean;
  canvas?: boolean;
  /** Телефон без шапки кабинета — экран сам рисует возврат. */
  phoneBare?: boolean;
  /** Шапка сайдбара над разделами. */
  context?: ReactNode;
  /** Куда ведёт знак в шапке; нет — кабинет этой роли. */
  home?: string;
  /** Подпункты активного раздела (вид экрана: «Месяц», «Таблица») ✳ 30.10.2026. */
  sub?: ShellSubItem[];
  /** Полоса внизу рабочей области. */
  actions?: ReactNode;
  /** Разделы страницы (турнир, сезон, лига, тур) — вкладками под заголовком,
   *  а сайдбар остаётся разделами кабинета ✳ (21.11.2026, образец Aligno).
   *  `sub` тогда — виды выбранной вкладки. */
  sections?: RoleNavItem[];
  /** Выбранная вкладка. */
  section?: string;
  /** Должность турнира: у судьи — внутри кабинета судьи. */
  underReferee?: boolean;
  /** Страница «Меню» (`/menu`) этого кабинета. */
  menuPage?: boolean;
  /** Полоса действий — плавающей плашкой поверх содержимого (`AppShell`). */
  floatActions?: boolean;
  /** Полоса над страницей (`AppShell`). */
  notice?: ReactNode;
  children?: ReactNode;
}) {
  const router = useRouter();
  const path = usePathname() || '/';
  const { user, loading, hasRole, signOut, reload } = useSession();
  const allowed = (Array.isArray(kind) ? kind : [kind]).some((k) => hasRole(k));
  // Кабинет запоминает себя для страницы «Меню» ✳ (13.12.2026): `/menu` рисует ту же оболочку — разделы, роль, цифры.
  // На сервере не запоминаем: модуль там общий на всех посетителей.
  if (typeof window !== 'undefined' && !menuPage && allowed && !(underReferee && hasRole(ROLE_REFEREE))) rememberShell({ kind, title, nav, profileHref, account, accountBanner, accountAvatar, accountLinks, accountMenu, home, notice });

  // Роль могли выдать, пока вкладка открыта ✳ (27.12.2026: заявку приняли — турнир открывается должностью): сперва
  // перечитываем сессию, на вход — только если роли и правда нет.
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (loading || allowed) return;
    if (user && !asked) void reload().then(() => setAsked(true));
    else router.replace('/login?next=' + encodeURIComponent(path));
  }, [loading, allowed, user, asked, reload, router, path]);

  if (loading || !user || !allowed) return null;

  if (underReferee && hasRole(ROLE_REFEREE))
    return (
      <RoleShell kind={kind} title="Судья" nav={REFEREE_NAV} active="Календарь" home="/referee" profileHref={REFEREE_PROFILE}
        pageTitle={pageTitle} back={back} bleed={bleed} canvas={canvas} phoneBare={phoneBare} context={context} actions={actions} sections={sections}
        section={section} sub={sub}>
        {children}
      </RoleShell>
    );

  return (
    <AppShell
      role={{ title }}
      roles={workspacesOf(user)}
      // Недостающая роль из двух, что заводятся самостоятельно ✳ 21.12.2026: сначала судья, потом спортсмен.
      addRoleHref={!user.roles.some((r) => r.kind === 'referee') ? '/account/role?as=referee' : !user.roles.some((r) => r.kind === 'player') ? '/account/role?as=player' : undefined}
      person={{ name: user.name, email: user.email, avatar: user.avatar }}
      nav={sub && !sections ? nav.map((n) => (n.label === active ? { ...n, children: sub } : n)) : nav}
      tabs={sections?.map((s) => ({
        label: s.label,
        href: s.href,
        icon: s.icon,
        active: s.label === section,
        dot: s.dot,
        disabled: s.disabled,
        views: s.label === section ? (sub ?? s.children) : undefined,
      }))}
      active={active}
      title={pageTitle}
      back={back}
      profileHref={profileHref}
      account={account}
      accountBanner={accountBanner}
      accountAvatar={accountAvatar}
      accountLinks={accountLinks}
      accountMenu={accountMenu}
      bleed={bleed}
      canvas={canvas}
      phoneBare={phoneBare}
      actions={actions}
      context={context}
      home={home ?? workspacesOf(user).find((w) => w.kind === kind)?.to}
      onNavigate={(label) => {
        const href = nav.find((n) => n.label === label)?.href;
        if (href) router.push(href);
      }}
      onOpen={(href) => router.push(href)}
      onSwitchRole={(to) => router.push(to)}
      onSignOut={() => void signOut()}
      menuPage={menuPage}
      floatActions={floatActions}
      notice={notice}
      onOpenMenu={() => router.push(MENU_PATH)}
    >
      {children}
    </AppShell>
  );
}
