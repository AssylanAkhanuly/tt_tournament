'use client';

/* Шапка варианта 1 ✳ 20.12.2026 (просьба владельца продукта: «закрепить шапку, но без логотипа»): вверху страницы —
   стеклянные разделы на снимке, слева и справа от знака; при прокрутке они собираются в одну светлую полосу и остаются на
   экране, а знак уезжает вместе со снимком. На телефоне разделы — в меню. */

import { Popover } from '@heroui/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { isActive, SITE_NAV } from '../siteNav';
import { IconClose, IconMenu, IconUser } from './courtIcons';
import { NAV, RIGHT } from './nav';

/** После скольких пикселей разделы собираются в полосу: знак к этому времени уже уходит за край. */
const STICK = 70;

function useStuck() {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const check = () => setStuck(window.scrollY > STICK);
    const id = requestAnimationFrame(check);
    window.addEventListener('scroll', check, { passive: true });
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('scroll', check);
    };
  }, []);
  return stuck;
}

const LINK = 'h-10 items-center rounded-full px-4 text-[14px] font-medium outline-offset-2 outline-current transition-colors duration-300 focus-visible:outline-2';
/** Текущий раздел — вместе с его подстраницами («Новости» — это «Федерация», «Календарь» — «Соревнования»). */
function here(href: string, path: string): boolean {
  if (href === '/') return path === '/';
  const item = SITE_NAV.find((s) => s.href === href || s.items?.some((i) => i.href === href));
  return !!item && isActive(item, path);
}

const ON_PHOTO = 'border border-white/70 bg-white/10 text-white backdrop-blur-sm hover:bg-white hover:text-sky-950';
const ON_WHITE = 'border border-sky-950/25 text-sky-950 hover:bg-sky-950 hover:text-white';
const ON_BAR = 'border border-transparent text-sky-950 hover:bg-sky-950 hover:text-white';

function PhoneMenu({ look, path }: { look: string; path: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover isOpen={open} onOpenChange={setOpen}>
      <Popover.Trigger aria-label="Разделы" className={`flex size-10 cursor-pointer items-center justify-center rounded-full p-0 transition-colors duration-300 lg:hidden ${look}`} data-testid="site-menu">
        {open ? <IconClose /> : <IconMenu />}
      </Popover.Trigger>
      <Popover.Content placement="bottom start" offset={10} className="min-w-60 rounded-[22px] bg-white text-sky-950">
        <Popover.Dialog className="flex flex-col p-2" aria-label="Разделы сайта">
          {[...NAV, ...RIGHT].map(([href, label]) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={here(href, path) ? 'page' : undefined} className="rounded-[16px] px-4 py-3 text-[17px] font-medium transition-colors hover:bg-neutral-100 aria-[current=page]:bg-sky-950 aria-[current=page]:text-white">{label}</Link>)}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

/** `split` — правая половина страницы белая (вход, регистрация): «Галерея» и «Контакты» там тёмные. */
export function CourtHeader({ split = false }: { split?: boolean }) {
  const stuck = useStuck();
  const path = usePathname() ?? '/';
  const look = stuck ? ON_BAR : ON_PHOTO;
  const right = split && !stuck ? ON_WHITE : look;
  const on = stuck ? 'border border-transparent bg-sky-950 text-white' : 'border border-white bg-white text-sky-950';
  return (
    <header className="pointer-events-none fixed inset-x-0 top-2 z-40 px-2 md:top-3 md:px-3" data-testid="site-header" data-stuck={stuck}>
      <nav
        aria-label="Разделы сайта"
        className={`pointer-events-auto flex items-center rounded-full transition-[background-color,box-shadow,padding] duration-300 ${stuck ? 'mx-auto w-full justify-between bg-white/85 p-1.5 shadow-[0_14px_40px_-16px_color-mix(in_srgb,var(--color-sky-950)_55%,transparent)] backdrop-blur-xl lg:w-fit lg:gap-1' : 'justify-between px-5 py-3 md:px-13 md:pt-5'}`}
      >
        <PhoneMenu look={look} path={path} />
        <span className={`hidden lg:flex ${stuck ? 'gap-1' : 'gap-1.5'}`}>
          {/* Пока окно уже, последние разделы вверху зашли бы под знак — там они только в полосе. */}
          {NAV.map(([href, label], i) => <Link key={href} href={href} aria-current={here(href, path) ? 'page' : undefined} className={`${stuck || i < 2 ? 'inline-flex' : i < 4 ? 'hidden xl:inline-flex' : 'hidden min-[87.5rem]:inline-flex'} ${LINK} ${here(href, path) ? on : look}`}>{label}</Link>)}
        </span>
        <span className="flex items-center gap-1.5">
          {RIGHT.map(([href, label], i) => <Link key={href} href={href} aria-current={here(href, path) ? 'page' : undefined} className={`hidden ${!stuck && i === 0 ? 'xl:inline-flex' : 'lg:inline-flex'} ${LINK} ${here(href, path) ? on : right}`}>{label}</Link>)}
          {/* На телефоне вверху — только значок: рядом язычок со знаком. */}
          <Link href="/login" aria-label="Войти" data-testid="site-login" className={`inline-flex h-10 items-center justify-center gap-2 rounded-full bg-sky-950 text-[14px] font-medium text-white outline-offset-2 outline-sky-950 focus-visible:outline-2 ${stuck ? 'pr-5 pl-4' : 'max-md:w-10 md:pr-5 md:pl-4'}`}>
            <IconUser className="size-4.5" />
            <span className={stuck ? undefined : 'max-md:hidden'}>Войти</span>
          </Link>
        </span>
      </nav>
    </header>
  );
}
