'use client';

/* Первый экран страницы сайта ✳ 20.12.2026 (просьба владельца продукта: «остальные страницы — по образцу»): снимок в рамке,
   как на главной, внизу — заголовок и вкладки раздела. Свой снимок у каждого раздела — настоящие, с
   соревнований федерации (✳ 25.12.2026 — оригиналы альбомов). ✳ 25.12.2026 (просьба владельца продукта) вкладок соседних страниц
   раздела на снимке нет — к ним ведут меню разделов шапки (`MENUS` в `court/nav.ts`); свои кнопки страница по-прежнему отдаёт
   детьми. Поиск и отбор — под снимком, `Toolbar`. ✳ 25.12.2026 (просьба владельца продукта) снимок выше: 24rem на телефоне, 36rem
   на компьютере (было 19 и 27). */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { SiteSearch } from '@/shared/ui/siteField';
import { T } from '@/shared/i18n/Site';

import { FILL, INNER } from './court/courtStyles';

type Photo = { src: string; at?: string };

/** Снимок раздела по началу адреса; длинные — раньше коротких. ✳ 25.12.2026 (просьба владельца продукта: «снимки странные и не о том») — у
 *  каждой страницы снимок о ней: новости — сборники с медалями, документы — участники с грамотами у знамени федерации, соревнования —
 *  микст сборной на WTT Contender Almaty, календарь — зал чемпионата, фотогалерея — зрители с телефонами и камерами, видео — матч WTT. */
const PHOTOS: [path: string, photo: Photo][] = [
  ['/rating/referees', { src: '/landing/page/umpire.webp', at: 'object-[40%_42%]' }],
  ['/rating', { src: '/landing/hero/slide-rating.webp', at: 'object-[50%_46%]' }],
  ['/federation', { src: '/landing/more/federation.webp', at: 'object-[60%_40%]' }],
  ['/news', { src: '/landing/page/news.webp', at: 'object-[50%_30%]' }],
  ['/documents', { src: '/landing/page/documents.webp', at: 'object-[50%_45%]' }],
  ['/partners', { src: '/landing/page/hall.webp', at: 'object-[50%_42%]' }],
  ['/contacts', { src: '/landing/hero/slide-hall.webp', at: 'object-[50%_56%]' }],
  ['/competitions', { src: '/landing/page/competitions.webp', at: 'object-[50%_32%]' }],
  ['/calendar', { src: '/landing/page/calendar.webp', at: 'object-[50%_58%]' }],
  ['/teams', { src: '/landing/hero/slide-team.webp', at: 'object-[50%_42%]' }],
  ['/coaches', { src: '/landing/hero/slide-team.webp', at: 'object-[50%_42%]' }],
  ['/gallery', { src: '/landing/page/gallery.webp', at: 'object-[60%_40%]' }],
  ['/videos', { src: '/landing/page/videos.webp', at: 'object-[55%_30%]' }],
];
const DEFAULT: Photo = { src: '/landing/page/rally.webp', at: 'object-[50%_40%]' };

export function PageHero({ title, kicker, note, photo, soft = false, long = false, children }: {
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
  children?: ReactNode;
}) {
  const path = usePathname() ?? '/';
  const own = PHOTOS.find(([p]) => path === p || path.startsWith(p + '/'))?.[1] ?? DEFAULT;
  return (
    <section className="relative ml-[calc(50%-50vw)] w-screen px-2 md:px-3" data-testid="page-hero">
      <div className="relative isolate flex min-h-[24rem] flex-col justify-end overflow-hidden rounded-[1.375rem] bg-sky-950 text-white md:min-h-[36rem] md:rounded-[1.75rem]">
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из public или хранилища */}
        <img src={photo ?? own.src} alt="" fetchPriority="high" className={`${FILL} -z-20 ${soft ? 'scale-125 blur-2xl' : photo ? 'object-[50%_35%]' : own.at}`} />
        <span className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,color-mix(in_srgb,var(--color-sky-950)_86%,transparent),color-mix(in_srgb,var(--color-sky-950)_38%,transparent)_45%,color-mix(in_srgb,var(--color-sky-950)_12%,transparent))]" aria-hidden />
        <div className="flex flex-col gap-6 px-5 pt-10 pb-6 md:px-10 md:pt-12 md:pb-9 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <div className="flex min-w-0 flex-col items-start gap-3">
            {kicker}
            <h1 className={`m-0 font-medium text-balance break-words ${long ? 'max-w-[60rem] text-[1.75rem] leading-[1.1] tracking-[-0.04em] md:text-[2.75rem]' : 'text-[2.375rem] leading-[1.04] tracking-[-0.05em] md:text-[4rem]'}`} data-testid="site-page-title"><T>{title}</T></h1>
            {note && <div className="text-[1rem] md:text-[1.125rem]"><T>{note}</T></div>}
          </div>
          {children}
        </div>
      </div>
    </section>
  );
}

/** Строка «назад» над заголовком. */
export function BackLink({ href, children, testId }: { href: string; children: ReactNode; testId?: string }) {
  return <Link href={href} className="inline-flex h-9 w-fit items-center rounded-full border border-white/70 bg-white/10 px-4 text-[0.875rem] font-medium text-white outline-offset-2 outline-white backdrop-blur-sm transition-colors hover:bg-white hover:text-sky-950 focus-visible:outline-2" data-testid={testId}><T>{children}</T></Link>;
}

/** Полоса поиска и отбора под снимком. */
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className={`${INNER} flex items-center gap-2 pt-4 md:flex-wrap md:pt-5`}>{children}</div>;
}

/** Поиск: обычная форма GET; `keep` — прочие параметры отбора, чтобы поиск их не сбросил. ✳ 25.12.2026 (просьба владельца продукта: «поиск
 *  выглядит неестественно») — спокойное поле в форме кнопок шапки: высота 48, углы 12, лупа слева, отправка — значком справа вместо крупной
 *  цветной «Найти»; рядом кнопки отбора (`SiteFilterMenu`) той же высоты и формы. */
export function HeroSearch({ action, q, placeholder, testId, submitTestId, keep = {} }: { action: string; q: string; placeholder: string; testId: string; submitTestId?: string; keep?: Record<string, string | undefined> }) {
  return (
    <SiteSearch action={action} method="get" submitTestId={submitTestId} input={{ name: 'q', defaultValue: q, placeholder, 'data-testid': testId }}>
      {Object.entries(keep).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
    </SiteSearch>
  );
}
