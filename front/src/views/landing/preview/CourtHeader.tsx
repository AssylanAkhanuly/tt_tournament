'use client';

/* Шапка варианта 1 ✳ 20.12.2026 (просьба владельца продукта: «закрепить шапку, но без логотипа»): вверху страницы —
   стеклянные разделы на снимке, слева и справа от знака; при прокрутке они собираются в одну светлую полосу и остаются на
   экране, а знак уезжает вместе со снимком. На телефоне разделы — в меню. */

import { Popover } from '@heroui/react';
import Link from 'next/link';
import { useEffect, useState, type ComponentType } from 'react';

import { IconClose, IconFlag, IconMail, IconMenu, IconPhoto, IconRating, IconTeam, IconTrophy, IconUser } from './courtIcons';

export const NAV: [href: string, label: string][] = [
  ['/federation', 'Федерация'],
  ['/competitions', 'Соревнования'],
  ['/teams', 'Сборные'],
  ['/rating', 'Рейтинг'],
  ['/gallery', 'Галерея'],
];
const CONTACTS: [string, string] = ['/contacts', 'Контакты'];
const MENU_ICON: Record<string, ComponentType<{ className?: string }>> = { '/federation': IconFlag, '/competitions': IconTrophy, '/teams': IconTeam, '/rating': IconRating, '/gallery': IconPhoto, '/contacts': IconMail };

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
const ON_PHOTO = 'border border-white/70 bg-white/10 text-white backdrop-blur-sm hover:bg-white hover:text-sky-950';
const ON_BAR = 'border border-transparent text-sky-950 hover:bg-sky-950 hover:text-white';

function PhoneMenu({ look }: { look: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover isOpen={open} onOpenChange={setOpen}>
      <Popover.Trigger aria-label="Разделы" className={`flex size-10 cursor-pointer items-center justify-center rounded-full p-0 transition-colors duration-300 lg:hidden ${look}`} data-testid="preview-menu">
        {open ? <IconClose /> : <IconMenu />}
      </Popover.Trigger>
      <Popover.Content placement="bottom start" offset={10} className="min-w-60 rounded-[22px] bg-white text-sky-950">
        <Popover.Dialog className="flex flex-col p-2" aria-label="Разделы сайта">
          {[...NAV, CONTACTS].map(([href, label]) => {
            const Icon = MENU_ICON[href];
            return <Link key={href} href={href} onClick={() => setOpen(false)} className="flex items-center gap-3.5 rounded-[16px] px-3.5 py-3 text-[17px] font-medium transition-colors hover:bg-neutral-100"><Icon className="size-6" />{label}</Link>;
          })}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

export function CourtHeader() {
  const stuck = useStuck();
  const look = stuck ? ON_BAR : ON_PHOTO;
  return (
    <header className="pointer-events-none fixed inset-x-0 top-2 z-40 mx-auto max-w-[1440px] px-2 md:top-3 md:px-3" data-testid="preview-header" data-stuck={stuck}>
      <nav
        aria-label="Разделы сайта"
        className={`pointer-events-auto flex items-center rounded-full transition-[background-color,box-shadow,padding] duration-300 ${stuck ? 'mx-auto w-full justify-between bg-white/85 p-1.5 shadow-[0_14px_40px_-16px_color-mix(in_srgb,var(--color-sky-950)_55%,transparent)] backdrop-blur-xl lg:w-fit lg:gap-1' : 'justify-between p-3 md:px-6 md:pt-5'}`}
      >
        <PhoneMenu look={look} />
        <span className={`hidden lg:flex ${stuck ? 'gap-1' : 'gap-1.5'}`}>
          {/* «Галерея» — только в полосе: вверху место занимает знак. На узком экране и «Рейтинг» заходит под него. */}
          {NAV.map(([href, label], i) => <Link key={href} href={href} className={`${!stuck && i > 3 ? 'hidden' : !stuck && i > 2 ? 'hidden xl:inline-flex' : 'inline-flex'} ${LINK} ${look}`}>{label}</Link>)}
        </span>
        <span className="flex items-center gap-1.5">
          <Link href={CONTACTS[0]} className={`hidden lg:inline-flex ${LINK} ${look}`}>{CONTACTS[1]}</Link>
          {/* На телефоне вверху — только значок: рядом язычок со знаком. */}
          <Link href="/login" aria-label="Войти" className={`inline-flex h-10 items-center gap-3 rounded-full bg-sky-950 p-1 text-[14px] font-medium text-white outline-offset-2 outline-sky-950 focus-visible:outline-2 ${stuck ? 'pl-4' : 'md:pl-4'}`}>
            <span className={stuck ? undefined : 'max-md:hidden'}>Войти</span> <span className="flex size-8 items-center justify-center rounded-full bg-white text-sky-950"><IconUser /></span>
          </Link>
        </span>
      </nav>
    </header>
  );
}
