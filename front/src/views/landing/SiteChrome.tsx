import type { ReactNode } from 'react';

import type { SiteChromeData } from '@/server/site/chrome';

import { LandingDock } from './LandingDock';
import { LandingFooter } from './LandingSections';
import { SiteHeader } from './SiteHeader';

/* Рамка любой страницы сайта ✳ (03.12.2026; ✳ 16.12.2026 — тёмная): фон, шапка (`SiteHeader`), плавающая навигация на
   телефоне (`LandingDock`) и подвал (`LandingFooter`). Кладут её макет маршрутов сайта, страница «не найдено» и рамка
   рейтинга; данные — `siteChromeData` (сервер). Страница рисует только тело.

   ✳ 20.12.2026 (решения владельца продукта) страница с `data-sand` в теле — песочная с линиями высот: один узор на всю
   страницу, от первого экрана до подвала, где песок переходит в тёмно-синий. Пока это главная; остальные — тёмные. */

const SAND = 'has-data-sand:bg-qtt-sand has-data-sand:bg-[url(/landing/contours.svg)] has-data-sand:bg-[length:2400px_2400px] has-data-sand:bg-[position:right_-720px_top_-372px] has-data-sand:text-sky-950';

export function SiteChrome({ chrome, children }: { chrome: SiteChromeData; children: ReactNode }) {
  return (
    <div className={`group/site site-palette relative isolate flex min-h-screen flex-col overflow-x-clip bg-sky-950 text-white ${SAND}`} data-testid="site-chrome">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <LandingFooter social={chrome.settings.social} />
      <LandingDock next={chrome.next} partners={chrome.partners} social={chrome.settings.social} />
    </div>
  );
}
