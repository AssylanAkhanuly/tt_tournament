'use client';

import { Popover } from '@heroui/react';
import { House, LayoutGrid, Trophy, TrendingUp, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import type { LandingTournament } from '@/server/site/landing';

import { SITE_NAV } from './siteNav';

/* Плавающая навигация главной ✳ (16.12.2026, образец — toulousefc.com: жёлтая полоса снизу по центру «Home · Match ·
   Play · Équipes · Plus» и блок «Prochain match» рядом). Висит над страницей при прокрутке, обычной шапки на главной
   нет. «Ещё» раскрывает все разделы сайта (`SITE_NAV`) окном HeroUI над полосой. Справа — ближайший турнир. */

const TABS = [
  { href: '/', label: 'Главная', Icon: House },
  { href: '/competitions', label: 'Турниры', Icon: Trophy },
  { href: '/teams', label: 'Сборные', Icon: UsersRound },
  { href: '/rating', label: 'Рейтинг', Icon: TrendingUp },
];

const TAB = 'flex w-14 flex-col items-center gap-1 rounded-xl py-1.5 font-[family-name:var(--font-poster)] text-[11px] font-bold uppercase transition-colors hover:bg-sky-950/10 md:w-16 md:text-xs';

const day = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });

export function LandingDock({ next }: { next: LandingTournament | null }) {
  // Текущий раздел подчёркнут — на всех страницах сайта ✳ 16.12.2026 (рамка сайта по образцу).
  const path = usePathname() ?? '/';
  const current = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'));
  return (
    <nav aria-label="Разделы" className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-2 md:bottom-5" data-testid="landing-dock">
      <div className="flex items-stretch overflow-hidden rounded-2xl shadow-[0_18px_40px_-12px_color-mix(in_srgb,var(--color-sky-950)_70%,transparent)]">
        <div className="flex items-center gap-0.5 bg-yellow-400 px-1.5 py-1 text-sky-950">
          {TABS.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className={`${TAB} ${current(href) ? 'after:mt-0.5 after:h-0.5 after:w-4 after:rounded-full after:bg-sky-950' : ''}`} aria-current={current(href) ? 'page' : undefined} data-testid="dock-tab">
              <Icon className="size-5" strokeWidth={1.75} aria-hidden />
              {label}
            </Link>
          ))}
          <Popover>
            <Popover.Trigger className={`${TAB} cursor-pointer`} data-testid="dock-more">
              <LayoutGrid className="size-5" strokeWidth={1.75} aria-hidden />
              Ещё
            </Popover.Trigger>
            {/* Окно — тёмное, как страница ✳ 16.12.2026: подложка HeroUI перекрыта своей. */}
            <Popover.Content placement="top" className="rounded-3xl bg-sky-900 text-white shadow-[0_24px_60px_-20px_color-mix(in_srgb,var(--color-sky-950)_90%,transparent)] ring-1 ring-white/10">
              <Popover.Dialog className="grid w-[min(92vw,540px)] grid-cols-2 gap-x-6 gap-y-5 p-6 sm:grid-cols-3" aria-label="Все разделы" data-testid="dock-menu">
                {SITE_NAV.map((item) => (
                  <div key={item.href} className="flex flex-col gap-1.5">
                    <Link href={item.href} className="font-[family-name:var(--font-poster)] text-lg font-bold text-white uppercase transition-colors hover:text-yellow-400">
                      {item.label}
                    </Link>
                    {item.items?.map((i) => (
                      <Link key={i.href} href={i.href} className="text-sm text-white/70 transition-colors hover:text-yellow-400">
                        {i.label}
                      </Link>
                    ))}
                  </div>
                ))}
                <Link href="/login" className="col-span-full flex h-11 items-center justify-center rounded-xl bg-yellow-400 font-[family-name:var(--font-poster)] text-sm font-bold text-sky-950 uppercase transition-colors hover:bg-yellow-300">
                  Войти
                </Link>
              </Popover.Dialog>
            </Popover.Content>
          </Popover>
        </div>
        {next && (
          <Link href={`/competitions/${next.id}`} className="relative flex flex-col items-center justify-center gap-0.5 min-w-[8.5rem] bg-sky-800 px-4 pt-3.5 pb-1.5 text-white transition-colors hover:bg-sky-700 max-sm:hidden" data-testid="dock-next">
            <span className="absolute top-0 left-1/2 -translate-x-1/2 rounded-b-md bg-yellow-400 px-1.5 py-px font-[family-name:var(--font-poster)] text-[9px] font-bold whitespace-nowrap text-sky-950 uppercase">Ближайший турнир</span>
            <span className="font-[family-name:var(--font-poster)] text-lg leading-none font-bold text-yellow-400">{next.startsOn ? day.format(new Date(`${next.startsOn}T00:00:00Z`)) : '—'}</span>
            <span className="max-w-28 truncate text-[11px] text-white/80">{next.city || next.name}</span>
          </Link>
        )}
      </div>
    </nav>
  );
}
