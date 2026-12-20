'use client';

import { Popover } from '@heroui/react';
import { ChevronDown, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { QttLogoAnimated } from './QttLogoAnimated';
import { isActive, SITE_NAV, type SiteNavItem } from './siteNav';

/* Шапка сайта ✳ (20.12.2026, решение владельца продукта: «шапку — как у IJF», ijf.org): стеклянная «пилюля» — знак,
   разделы, вход; висит над страницей и при прокрутке. Раздел под мышью и текущий — оранжевые. Верхней полосы образца с
   короткими ссылками нет (его же просьба: «только одна шапка»). Стекло — тёмное: у образца оно светлое на белой странице,
   у нас страница тёмная. Поиска и выбора темы нет: поиск по сайту снят (SITE.md), тема одна.

   На телефоне «пилюля» короче — знак и вход, разделы — в плавающей полосе снизу (`LandingDock`); на широком экране полосы
   снизу нет, всё здесь. Знак при загрузке проигрывает заставку на своём месте.

   ✳ 20.12.2026 на главной (она песочная) стекло светлое, знак и разделы — тёмно-синие. */

const ITEM = 'flex h-11 items-center gap-1.5 rounded-full border-0 px-3 text-[15px] font-medium transition-colors xl:px-4';
const look = (on: boolean) => (on ? 'bg-yellow-400 text-sky-950' : 'bg-transparent text-inherit hover:bg-yellow-400 hover:text-sky-950');

function NavGroup({ item, path }: { item: SiteNavItem; path: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover isOpen={open} onOpenChange={setOpen}>
      <Popover.Trigger className={`${ITEM} cursor-pointer ${look(open || isActive(item, path))}`} data-testid="site-nav-group">
        {item.label}
        <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </Popover.Trigger>
      <Popover.Content placement="bottom start" offset={12} className="min-w-56 rounded-2xl bg-sky-900 text-white ring-1 ring-white/10">
        <Popover.Dialog className="flex flex-col p-2" aria-label={item.label} data-testid="site-nav-menu">
          {item.items!.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} aria-current={path === l.href ? 'page' : undefined} className="rounded-xl px-4 py-2.5 text-[15px] text-white transition-colors hover:bg-white/10 aria-[current=page]:text-yellow-400">
              {l.label}
            </Link>
          ))}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

export function SiteHeader() {
  const path = usePathname() ?? '/';
  const glass = path === '/' ? 'border-white/60 bg-white/55 text-sky-950' : 'border-white/15 bg-sky-950/55 text-white';
  return (
    <header className="fixed inset-x-0 top-2 z-40 mx-auto max-w-7xl px-4 lg:top-4 lg:px-8" data-testid="site-header">
      <nav aria-label="Разделы сайта" className={`flex h-14 items-center justify-between gap-4 rounded-full border pr-2 pl-5 shadow-[0_12px_32px_-16px_color-mix(in_srgb,black_45%,transparent)] backdrop-blur-2xl lg:h-20 lg:pr-5 lg:pl-8 ${glass}`}>
        <Link href="/" aria-label="На главную" className="shrink-0">
          <QttLogoAnimated light={path === '/'} className="h-8 w-auto lg:h-11" />
        </Link>
        <div className="hidden items-center gap-1 lg:flex">
          {SITE_NAV.map((item) => item.items
            ? <NavGroup key={item.href} item={item} path={path} />
            : <Link key={item.href} href={item.href} aria-current={isActive(item, path) ? 'page' : undefined} className={`${ITEM} ${look(isActive(item, path))}`}>{item.label}</Link>)}
        </div>
        <Link href="/login" aria-label="Войти" className="flex h-10 shrink-0 items-center gap-2 rounded-full px-3 text-[15px] font-medium text-inherit transition-colors hover:bg-current/10 lg:h-11 lg:px-4" data-testid="site-login">
          <UserRound className="size-5" aria-hidden />
          <span className="max-lg:hidden">Войти</span>
        </Link>
      </nav>
    </header>
  );
}
