'use client';

/* Шапка сайта ✳ 28.12.2026 (замечание федерации и просьба владельца продукта: «знак — слева, одна шапка, которая закреплена,
   у самого верха, баннер — под ней») — белая полоса во всю ширину, вверху страницы и при прокрутке та же: знак слева (ведёт на главную, сюда прилетает знак заставки —
   `data-logo-target`), разделы поровну по ширине, справа «Войти». До того вверху стояли стеклянные кнопки по сторонам от знака в
   «язычке», а полоса появлялась при прокрутке. На телефоне разделы — в меню. Раздел с подпунктами (`MENUS`) по нажатию
   открывает их список (`SectionMenu`). */

import { Dropdown, Popover } from '@heroui/react';
import { ChevronRight, Hand, Trophy } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type Key } from 'react';

import { QttLogoAnimated } from '../QttLogoAnimated';
import { isActive, SITE_NAV } from '../siteNav';
import { IconClose, IconMenu, IconUser } from './courtIcons';
import { MENUS, NAV, NESTED, type MenuNode } from './nav';

/** Крупнее — там, где хватает ширины ✳ 28.12.2026 (просьба владельца продукта: «шапку больше»). */
const BIG = 'xl:h-13 xl:px-5 xl:text-[1.0625rem]';
const LINK = 'h-10 items-center rounded-[0.75rem] px-4 text-[0.875rem] font-medium outline-offset-2 outline-current transition-colors duration-300 focus-visible:outline-2';
/** Текущий раздел — вместе с его подстраницами («Новости» — это «Федерация», «Календарь» — «Соревнования»). */
function here(href: string, path: string): boolean {
  const item = SITE_NAV.find((s) => s.href === href || s.items?.some((i) => i.href === href));
  return !!item && isActive(item, path);
}

const OFF = 'text-sky-950 hover:bg-sky-950 hover:text-white';
const ON = 'bg-sky-950 text-white';

function PhoneMenu({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover isOpen={open} onOpenChange={setOpen}>
      <Popover.Trigger aria-label="Разделы" className={`flex size-10 cursor-pointer items-center justify-center rounded-[0.75rem] p-0 transition-colors duration-300 lg:hidden ${OFF}`} data-testid="site-menu">
        {open ? <IconClose /> : <IconMenu />}
      </Popover.Trigger>
      <Popover.Content placement="bottom end" offset={10} className="max-h-[80vh] min-w-72 overflow-y-auto rounded-[1.125rem] bg-white text-sky-950">
        <Popover.Dialog className="flex flex-col p-2" aria-label="Разделы сайта">
          {NAV.map(([href, label]) => MENUS[href] ? (
            <div key={href} className="flex flex-col">
              <span className="px-4 pt-3 pb-1 text-[0.8125rem] font-medium text-sky-950/55">{label}</span>
              {MENUS[href].map(([to, name]) => <Link key={to} href={to} onClick={() => setOpen(false)} aria-current={path === to ? 'page' : undefined} className="rounded-[0.75rem] px-4 py-2.5 text-[1rem] font-medium transition-colors hover:bg-neutral-100 aria-[current=page]:bg-sky-950 aria-[current=page]:text-white">{name}</Link>)}
            </div>
          ) : <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={here(href, path) ? 'page' : undefined} className="rounded-[0.75rem] px-4 py-3 text-[1.0625rem] font-medium transition-colors hover:bg-neutral-100 aria-[current=page]:bg-sky-950 aria-[current=page]:text-white">{label}</Link>)}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

const ITEM = 'rounded-[0.75rem] px-3 py-2.5 text-[0.9375rem] font-medium transition-colors hover:bg-neutral-100 aria-[current=page]:bg-sky-950 aria-[current=page]:text-white';

/** Раздел с подпунктами: по нажатию — их список под кнопкой.
 *  Отмечен подпункт, чей адрес (со строкой запроса) совпал с открытой страницей. */
function SectionMenu({ label, items, className, align, current }: { label: string; items: [string, string][]; className: string; align: 'start' | 'end'; current: boolean }) {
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
      <Popover.Content placement={`bottom ${align}`} offset={10} className="min-w-72 rounded-[1.125rem] bg-white text-sky-950">
        <Popover.Dialog className="p-2" aria-label={label}>
          <div className="flex flex-col">
            {items.map(([href, name]) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={mark(href)} className={`${ITEM} px-4 py-3 text-[1rem]`}>{name}</Link>)}
          </div>
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}

/** Значок команды в подменю «Документы ›» ✳ 25.12.2026 (просьба владельца продукта: «и здесь значки, но другие»): кубок — основная,
 *  коляска — пара, жестовая рука — сурдо; те же — у команд в меню «Спортсмены». */
function DocMark({ mark }: { mark: 'main' | 'para' | 'deaf' }) {
  const icon = 'size-4';
  return (
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sky-950 text-white">
      {mark === 'main' ? <Trophy className={icon} strokeWidth={1.8} /> : mark === 'para' ? (
        <svg viewBox="0 0 24 24" className={icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="4" r="1.6" fill="currentColor" stroke="none" /><path d="M11 7v6h5l2 5" /><path d="M8.5 10.5a5 5 0 1 0 6.8 6.3" /></svg>
      ) : <Hand className={icon} strokeWidth={1.8} />}
    </span>
  );
}

const NEST_BOX = 'min-w-64 rounded-[1.125rem] bg-white p-2 text-sky-950 shadow-[0_18px_44px_-18px_color-mix(in_srgb,var(--color-sky-950)_55%,transparent)]';
const NEST_ITEM = 'flex cursor-pointer items-center gap-3 rounded-[0.75rem] px-4 py-3 text-[1rem] font-medium outline-none';
/** Открытая страница — классом: `aria-current` пункт меню HeroUI на разметку не пропускает. */
const NEST_OFF = 'data-[focused]:bg-neutral-100 data-[hovered]:bg-neutral-100';
const NEST_ON = 'bg-sky-950 text-white data-[focused]:bg-sky-950 data-[hovered]:bg-sky-950';

/** Раздел с подменю ✳ 25.12.2026 («Федерация»: «Документы ›», «Соревнования»: «Календарь соревнований ›» — основная, пара, сурдо): выпадающее меню HeroUI, пункт ведёт на страницу. */
function NestedMenu({ label, nodes, className, align = 'start', current }: { label: string; nodes: MenuNode[]; className: string; align?: 'start' | 'end'; current: boolean }) {
  const router = useRouter();
  // Адрес — со строкой запроса: команды календаря и категории соревнований различаются только ею. У пункта без неё
  // (команда, документы) отбор на странице отметку не снимает.
  const [open, setOpen] = useState('');
  const go = (key: Key) => router.push(String(key));
  const item = (href: string) => `${NEST_ITEM} ${(href.includes('?') ? open : open.split('?')[0]) === href ? NEST_ON : NEST_OFF}`;
  return (
    <Dropdown onOpenChange={(next) => { if (next) setOpen(window.location.pathname + window.location.search); }}>
      <Dropdown.Trigger className={`cursor-pointer gap-1.5 ${className}`} aria-current={current ? 'page' : undefined} data-testid="site-section-menu" data-section={label}>
        {label}
        <svg viewBox="0 0 12 12" aria-hidden className="size-3"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </Dropdown.Trigger>
      <Dropdown.Popover placement={`bottom ${align}`} offset={10} className={NEST_BOX}>
        <Dropdown.Menu aria-label={label} className="flex flex-col outline-none" onAction={go} data-testid="site-nested-menu">
          {nodes.map((n) => Array.isArray(n) ? (
            <Dropdown.Item key={n[0]} id={n[0]} textValue={n[1]} className={item(n[0])} data-testid="site-nested-link" data-href={n[0]}>{n[2] && <DocMark mark={n[2]} />}{n[1]}</Dropdown.Item>
          ) : (
            <Dropdown.SubmenuTrigger key={n.label}>
              <Dropdown.Item textValue={n.label} className={`${NEST_ITEM} ${NEST_OFF}`} data-testid="site-nested-group" data-group={n.label}>
                <span className="flex-1">{n.label}</span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-sky-950/45" />
              </Dropdown.Item>
              <Dropdown.Popover offset={8} className={NEST_BOX}>
                <Dropdown.Menu aria-label={n.label} className="flex flex-col outline-none" onAction={go}>
                  {n.items.map(([href, name, mark]) => <Dropdown.Item key={href} id={href} textValue={name} className={item(href)} data-testid="site-nested-item">{mark && <DocMark mark={mark} />}{name}</Dropdown.Item>)}
                </Dropdown.Menu>
              </Dropdown.Popover>
            </Dropdown.SubmenuTrigger>
          ))}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

export function CourtHeader() {
  const path = usePathname() ?? '/';
  return (
    // Место под закреплённой полосой занимает сам `header`: страница начинается под ней.
    <header data-site="" className="h-14 shrink-0 xl:h-18" data-testid="site-header">
      <nav aria-label="Разделы сайта" className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-1 border-b border-sky-950/10 bg-white px-2 md:px-6 xl:h-18 xl:px-8">
        <Link href="/" aria-label="На главную" className="mr-auto shrink-0 rounded-[0.75rem] px-3 py-1 outline-offset-2 outline-sky-950 focus-visible:outline-2 lg:mr-2 xl:mr-6" data-testid="site-home">
          <span className="block" data-logo-target><QttLogoAnimated light className="block h-8 w-auto text-sky-950 xl:h-11" /></span>
        </Link>
        <span className="hidden flex-1 items-center justify-between gap-1 lg:flex xl:mr-6">
          {NAV.map(([href, label], i) => {
            const cls = `inline-flex ${LINK} ${BIG} ${here(href, path) ? ON : OFF}`;
            const align = i < NAV.length / 2 ? 'start' : 'end';
            return NESTED[href]
              ? <NestedMenu key={href} label={label} nodes={NESTED[href]} className={cls} align={align} current={here(href, path)} />
              : MENUS[href]
              ? <SectionMenu key={href} label={label} items={MENUS[href]} className={cls} align={align} current={here(href, path)} />
              : <Link key={href} href={href} aria-current={here(href, path) ? 'page' : undefined} className={cls}>{label}</Link>;
          })}
        </span>
        <Link href="/login" data-testid="site-login" className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[0.75rem] bg-sky-950 pr-5 pl-4 text-[0.875rem] font-medium text-white outline-offset-2 outline-sky-950 focus-visible:outline-2 xl:h-13 xl:pr-6 xl:text-[1.0625rem]">
          <IconUser className="size-4.5" />
          Войти
        </Link>
        <PhoneMenu path={path} />
      </nav>
    </header>
  );
}
