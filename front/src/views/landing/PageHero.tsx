'use client';

/* Первый экран страницы сайта ✳ 20.12.2026 (просьба владельца продукта: «остальные страницы — по образцу»): снимок в рамке с
   «язычком» под знак, как на главной, внизу — заголовок и вкладки раздела. Свой снимок у каждого раздела — настоящие, с
   соревнований федерации и WTT Contender Almaty 2026. Вкладки — соседние страницы раздела из `SITE_NAV` («Руководство ·
   Новости · Документы · Партнёры»); свои («Фото · Видео») страница отдаёт детьми. Поиск и отбор — под снимком, `Toolbar`. */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { FILL, INNER } from './court/courtStyles';
import { Tongue } from './court/Tongue';
import { MAIN_BUTTON } from './landingStyles';
import { GLASS, GLASS_OFF, GLASS_ON } from './SiteFrame';
import { SITE_NAV } from './siteNav';

type Photo = { src: string; at?: string };

/** Снимок раздела по началу адреса; длинные — раньше коротких. */
const PHOTOS: [path: string, photo: Photo][] = [
  ['/rating/referees', { src: '/landing/page/umpire.webp', at: 'object-[50%_30%]' }],
  ['/rating', { src: '/landing/hero/slide-rating.webp', at: 'object-[64%_14%] md:object-[50%_16%]' }],
  ['/federation', { src: '/landing/more/federation.webp', at: 'object-[70%_24%]' }],
  ['/news', { src: '/landing/more/news.webp', at: 'object-[76%_24%]' }],
  ['/documents', { src: '/landing/page/medals.webp', at: 'object-[50%_46%]' }],
  ['/partners', { src: '/landing/page/hall.webp', at: 'object-[50%_56%]' }],
  ['/contacts', { src: '/landing/hero/slide-hall.webp', at: 'object-[50%_62%]' }],
  ['/competitions', { src: '/landing/more/competitions.webp', at: 'object-[72%_42%]' }],
  ['/calendar', { src: '/landing/more/gallery.webp', at: 'object-[50%_44%]' }],
  ['/teams', { src: '/landing/hero/slide-team.webp', at: 'object-[62%_6%] md:object-[50%_10%]' }],
  ['/gallery', { src: '/landing/page/focus.webp', at: 'object-[58%_44%]' }],
  ['/videos', { src: '/landing/more/gallery.webp', at: 'object-[50%_44%]' }],
];
const DEFAULT: Photo = { src: '/landing/page/rally.webp', at: 'object-[40%_40%]' };

/** Соседние страницы раздела; у самостоятельной страницы — ничего. */
function SectionTabs({ path }: { path: string }) {
  const items = SITE_NAV.find((s) => s.items?.some((i) => i.href === path))?.items;
  if (!items) return null;
  return (
    <nav aria-label="Страницы раздела" className="-mx-5 flex max-w-[100vw] gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:px-0" data-testid="section-tabs">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i.href === path ? 'page' : undefined} className={`${GLASS} ${i.href === path ? GLASS_ON : GLASS_OFF}`} data-testid="section-tab" data-href={i.href}>{i.label}</Link>
      ))}
    </nav>
  );
}

export function PageHero({ title, kicker, note, photo, soft = false, long = false, tabs = true, children }: {
  title: ReactNode;
  /** Строка над заголовком: «← Новости». */
  kicker?: ReactNode;
  /** Строка под заголовком: дата, место. */
  note?: ReactNode;
  /** Свой снимок вместо снимка раздела. */
  photo?: string;
  /** Снимок — размытой подложкой: обложки новостей часто афиши с текстом, заголовок поверх них не читается. */
  soft?: boolean;
  /** Название длинное (новость, альбом, турнир) — мельче. */
  long?: boolean;
  tabs?: boolean;
  children?: ReactNode;
}) {
  const path = usePathname() ?? '/';
  const own = PHOTOS.find(([p]) => path === p || path.startsWith(p + '/'))?.[1] ?? DEFAULT;
  return (
    <section className="relative ml-[calc(50%-50vw)] w-screen px-2 md:px-3" data-testid="page-hero">
      <div className="relative isolate flex min-h-[19rem] flex-col justify-end overflow-hidden rounded-[22px] bg-sky-950 text-white md:min-h-[27rem] md:rounded-[28px]">
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из public или хранилища */}
        <img src={photo ?? own.src} alt="" fetchPriority="high" className={`${FILL} -z-20 ${soft ? 'scale-125 blur-2xl' : photo ? 'object-[50%_35%]' : own.at}`} />
        <span className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,color-mix(in_srgb,var(--color-sky-950)_86%,transparent),color-mix(in_srgb,var(--color-sky-950)_38%,transparent)_45%,color-mix(in_srgb,var(--color-sky-950)_12%,transparent))]" aria-hidden />
        <div className="flex flex-col gap-6 px-5 pt-28 pb-6 md:px-10 md:pt-32 md:pb-9 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <div className="flex min-w-0 flex-col items-start gap-3">
            {kicker}
            <h1 className={`m-0 font-medium text-balance break-words ${long ? 'max-w-[60rem] text-[28px] leading-[1.1] tracking-[-0.04em] md:text-[44px]' : 'text-[38px] leading-[1.04] tracking-[-0.05em] md:text-[64px]'}`} data-testid="site-page-title">{title}</h1>
            {note && <div className="text-[16px] md:text-[18px]">{note}</div>}
          </div>
          {children ?? (tabs && <SectionTabs path={path} />)}
        </div>
      </div>
      <Tongue />
    </section>
  );
}

/** Строка «назад» над заголовком. */
export function BackLink({ href, children, testId }: { href: string; children: ReactNode; testId?: string }) {
  return <Link href={href} className="inline-flex h-9 w-fit items-center rounded-full border border-white/70 bg-white/10 px-4 text-[14px] font-medium text-white outline-offset-2 outline-white backdrop-blur-sm transition-colors hover:bg-white hover:text-sky-950 focus-visible:outline-2" data-testid={testId}>{children}</Link>;
}

/** Полоса поиска и отбора под снимком. */
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className={`${INNER} flex items-center gap-2 pt-4 md:flex-wrap md:pt-5`}>{children}</div>;
}

/** Поиск: обычная форма GET; `keep` — прочие параметры отбора, чтобы поиск их не сбросил. */
export function HeroSearch({ action, q, placeholder, testId, submitTestId, keep = {} }: { action: string; q: string; placeholder: string; testId: string; submitTestId?: string; keep?: Record<string, string | undefined> }) {
  return (
    <form action={action} method="get" role="search" className="flex h-14 w-full min-w-0 flex-1 items-center gap-2 rounded-full bg-white pr-1 pl-6 outline-offset-2 outline-sky-950 focus-within:outline-2 md:max-w-md md:flex-1">
      {Object.entries(keep).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      <input name="q" defaultValue={q} placeholder={placeholder} aria-label={placeholder} maxLength={200} className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-[inherit] text-base text-ellipsis text-sky-950 outline-none placeholder:text-neutral-600" data-testid={testId} />
      <button type="submit" className={MAIN_BUTTON} data-testid={submitTestId}>Найти</button>
    </form>
  );
}
