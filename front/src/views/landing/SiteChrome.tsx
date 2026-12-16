import type { ReactNode } from 'react';

import type { SiteChromeData } from '@/server/site/chrome';

import { LandingDock } from './LandingDock';
import { LandingFooter } from './LandingSections';
import { LandingTopBar } from './LandingTopBar';
import { SiteTopStrip } from './SiteTopStrip';

/* Рамка любой страницы сайта ✳ (03.12.2026; ✳ 16.12.2026 — по образцу toulousefc.com, как у главной, на всех страницах):
   тёмная страница с узором осколков и казахских орнаментов (`public/landing/pattern.svg`, закреплён за содержимым,
   сверху темнее), тонкая полоса (`SiteTopStrip`), закреплённые партнёры, знак и вход (`LandingTopBar`), плавающая
   навигация с ближайшим турниром (`LandingDock`) и подвал (`LandingFooter`). Прежние белая шапка (`SiteHeader`) и
   тёмный подвал (`SiteFooter`) сняты. Кладут её макет маршрутов сайта, страница «не найдено» и рамка рейтинга; данные
   — `siteChromeData` (сервер). Страница рисует только тело. */

export function SiteChrome({ chrome, children }: { chrome: SiteChromeData; children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-x-clip bg-sky-950 text-white" data-testid="site-chrome">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[url('/landing/pattern.svg')] bg-[length:70%_auto] bg-center bg-repeat opacity-[0.13] max-md:bg-[length:180%_auto]" aria-hidden />
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[150svh] bg-[linear-gradient(to_bottom,var(--color-sky-950)_0%,var(--color-sky-950)_20%,color-mix(in_srgb,var(--color-sky-950)_40%,transparent)_40%,transparent_60%)]" aria-hidden />
      <SiteTopStrip />
      <LandingTopBar partners={chrome.partners} />
      <main className="flex-1">{children}</main>
      <LandingFooter social={chrome.settings.social} />
      <LandingDock next={chrome.next} partners={chrome.partners} social={chrome.settings.social} />
    </div>
  );
}
