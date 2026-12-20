import type { ReactNode } from 'react';

import type { SiteChromeData } from '@/server/site/chrome';

import { LandingDock } from './LandingDock';
import { LandingFooter } from './LandingSections';
import { SiteHeader } from './SiteHeader';

/* Рамка любой страницы сайта ✳ (03.12.2026; ✳ 16.12.2026 — тёмная): ровный тёмный фон, плавающая навигация с ближайшим
   турниром и входом в «Ещё» (`LandingDock`) и подвал (`LandingFooter`). Кладут её макет маршрутов сайта, страница «не
   найдено» и рамка рейтинга; данные — `siteChromeData` (сервер). Страница рисует только тело.

   ✳ 20.12.2026 (решения владельца продукта) сняты тонкая полоса, знак по центру со входом и узор осколков на фоне; шапка —
   по образцу ijf.org (`SiteHeader`). */

export function SiteChrome({ chrome, children }: { chrome: SiteChromeData; children: ReactNode }) {
  return (
    <div className="site-palette relative isolate flex min-h-screen flex-col overflow-x-clip bg-sky-950 text-white" data-testid="site-chrome">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <LandingFooter social={chrome.settings.social} />
      <LandingDock next={chrome.next} partners={chrome.partners} social={chrome.settings.social} />
    </div>
  );
}
