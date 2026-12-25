'use client';

/* Шапка варианта 1 ✳ 20.12.2026 (просьба владельца продукта: «закрепить шапку, но без логотипа»): вверху страницы —
   стеклянные разделы на снимке, слева и справа от знака; при прокрутке они собираются в одну светлую полосу и остаются на
   экране, а знак уезжает вместе со снимком. На телефоне разделы — в меню. ✳ 25.12.2026 (просьба владельца продукта): кнопки
   шапки — скруглённые прямоугольники; раздел с подпунктами (`MENUS`) по нажатию открывает их список (`SectionMenu`). */

import { Popover } from '@heroui/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { isActive, SITE_NAV } from '../siteNav';
import { IconClose, IconMenu, IconUser } from './courtIcons';
import { MENUS, NAV, RIGHT, TEAM_AGES, TEAM_COLUMNS, type TeamColumn } from './nav';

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

const LINK = 'h-10 items-center rounded-[12px] px-4 text-[14px] font-medium outline-offset-2 outline-current transition-colors duration-300 focus-visible:outline-2';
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
      <Popover.Trigger aria-label="Разделы" className={`flex size-10 cursor-pointer items-center justify-center rounded-[12px] p-0 transition-colors duration-300 lg:hidden ${look}`} data-testid="site-menu">
        {open ? <IconClose /> : <IconMenu />}
      </Popover.Trigger>
      <Popover.Content placement="bottom start" offset={10} className="max-h-[80vh] min-w-72 overflow-y-auto rounded-[18px] bg-white text-sky-950">
        <Popover.Dialog className="flex flex-col p-2" aria-label="Разделы сайта">
          {[...NAV, ...RIGHT].map(([href, label]) => MENUS[href] ? (
            <div key={href} className="flex flex-col">
              <span className="px-4 pt-3 pb-1 text-[13px] font-medium text-sky-950/55">{label}</span>
              {MENUS[href].map(([to, name]) => <Link key={to} href={to} onClick={() => setOpen(false)} aria-current={path === to ? 'page' : undefined} className="rounded-[12px] px-4 py-2.5 text-[16px] font-medium transition-colors hover:bg-neutral-100 aria-[current=page]:bg-sky-950 aria-[current=page]:text-white">{name}</Link>)}
            </div>
          ) : <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={here(href, path) ? 'page' : undefined} className="rounded-[12px] px-4 py-3 text-[17px] font-medium transition-colors hover:bg-neutral-100 aria-[current=page]:bg-sky-950 aria-[current=page]:text-white">{label}</Link>)}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

/** Значок команды в меню: снимок, а без него — знак на тёмно-синем. */
function TeamMark({ team }: { team: TeamColumn }) {
  // eslint-disable-next-line @next/next/no-img-element -- маленький снимок из public
  if (team.photo) return <img src={team.photo} alt="" className="size-8 shrink-0 rounded-full object-cover" />;
  return (
    <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky-950 text-white">
      {team.mark === 'para' ? (
        <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="4" r="1.6" fill="currentColor" stroke="none" /><path d="M11 7v6h5l2 5" /><path d="M8.5 10.5a5 5 0 1 0 6.8 6.3" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12" /><path d="M11 11V4.5a1.5 1.5 0 0 1 3 0V11" /><path d="M14 11V6a1.5 1.5 0 0 1 3 0v7.5a6.5 6.5 0 0 1-11.6 4l-2.2-3a1.5 1.5 0 0 1 2.3-1.9L8 14" /></svg>
      )}
    </span>
  );
}

const ITEM = 'rounded-[12px] px-3 py-2.5 text-[15px] font-medium transition-colors hover:bg-neutral-100 aria-[current=page]:bg-sky-950 aria-[current=page]:text-white';

/** Раздел с подпунктами: по нажатию — их список под кнопкой; у «Спортсменов» — колонки команд (`TeamColumns`).
 *  Отмечен подпункт, чей адрес (со строкой запроса) совпал с открытой страницей. */
function SectionMenu({ label, items, columns, className, align, current }: { label: string; items: [string, string][]; columns?: TeamColumn[]; className: string; align: 'start' | 'end'; current: boolean }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState('');
  const toggle = (next: boolean) => {
    if (next) setAt(window.location.pathname + window.location.search);
    setOpen(next);
  };
  const mark = (href: string) => (at === href ? 'page' : undefined);
  return (
    <Popover isOpen={open} onOpenChange={toggle}>
      <Popover.Trigger className={`cursor-pointer gap-1.5 ${className}`} aria-current={current ? 'page' : undefined} data-testid="site-section-menu" data-section={label}>
        {label}
        <svg viewBox="0 0 12 12" aria-hidden className={`size-3 transition-transform ${open ? 'rotate-180' : ''}`}><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </Popover.Trigger>
      <Popover.Content placement={`bottom ${align}`} offset={10} className={`${columns ? 'max-w-[calc(100vw-1.5rem)]' : 'min-w-72'} rounded-[18px] bg-white text-sky-950`}>
        <Popover.Dialog className="p-2" aria-label={label}>
          {columns ? (
            /* Одна сетка на все колонки: строка заголовков и строки составов общие, поэтому они стоят вровень, даже если
               название одной команды переносится, а другой — нет. */
            <div className="grid w-[42rem] grid-flow-col grid-cols-3 grid-rows-[auto_repeat(3,auto)] gap-x-3 gap-y-0.5 p-2" data-testid="site-teams-columns">
              {columns.map((team) => [
                <div key={`${team.href}#title`} className="mb-1.5 flex items-center gap-2.5 border-b border-sky-950/10 px-3 pb-3 text-[14px] leading-tight font-semibold">
                  <TeamMark team={team} />
                  {/* Неразрывный дефис: «Сурдо-» не уходит на свою строку, у всех трёх названий по две строки. */}
                  {team.label.replace('-', '\u2011')}
                </div>,
                ...TEAM_AGES.map(([query, age]) => {
                  const href = team.href + query;
                  return <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={mark(href)} className={ITEM}>{age}</Link>;
                }),
              ])}
            </div>
          ) : (
            <div className="flex flex-col">
              {items.map(([href, name]) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={mark(href)} className={`${ITEM} px-4 py-3 text-[16px]`}>{name}</Link>)}
            </div>
          )}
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
        className={`pointer-events-auto flex items-center rounded-[18px] transition-[background-color,box-shadow,padding] duration-300 ${stuck ? 'mx-auto w-full justify-between bg-white/85 p-1.5 shadow-[0_14px_40px_-16px_color-mix(in_srgb,var(--color-sky-950)_55%,transparent)] backdrop-blur-xl lg:w-fit lg:gap-1' : 'justify-between px-5 py-3 md:px-13 md:pt-5'}`}
      >
        <PhoneMenu look={look} path={path} />
        <span className={`hidden lg:flex ${stuck ? 'gap-1' : 'gap-1.5'}`}>
          {/* Пока окно уже, последние разделы вверху зашли бы под знак — там они только в полосе. */}
          {NAV.map(([href, label], i) => {
            const cls = `${stuck || i < 2 ? 'inline-flex' : i < 4 ? 'hidden xl:inline-flex' : 'hidden min-[87.5rem]:inline-flex'} ${LINK} ${here(href, path) ? on : look}`;
            return MENUS[href]
              ? <SectionMenu key={href} label={label} items={MENUS[href]} className={cls} align="start" current={here(href, path)} />
              : <Link key={href} href={href} aria-current={here(href, path) ? 'page' : undefined} className={cls}>{label}</Link>;
          })}
        </span>
        <span className="flex items-center gap-1.5">
          {RIGHT.map(([href, label], i) => {
            const cls = `hidden ${!stuck && i === 0 ? 'xl:inline-flex' : 'lg:inline-flex'} ${LINK} ${here(href, path) ? on : right}`;
            return MENUS[href]
              ? <SectionMenu key={href} label={label} items={MENUS[href]} columns={href === '/teams' ? TEAM_COLUMNS : undefined} className={cls} align="end" current={here(href, path)} />
              : <Link key={href} href={href} aria-current={here(href, path) ? 'page' : undefined} className={cls}>{label}</Link>;
          })}
          {/* На телефоне вверху — только значок: рядом язычок со знаком. */}
          <Link href="/login" aria-label="Войти" data-testid="site-login" className={`inline-flex h-10 items-center justify-center gap-2 rounded-[12px] bg-sky-950 text-[14px] font-medium text-white outline-offset-2 outline-sky-950 focus-visible:outline-2 ${stuck ? 'pr-5 pl-4' : 'max-md:w-10 md:pr-5 md:pl-4'}`}>
            <IconUser className="size-4.5" />
            <span className={stuck ? undefined : 'max-md:hidden'}>Войти</span>
          </Link>
        </span>
      </nav>
    </header>
  );
}
