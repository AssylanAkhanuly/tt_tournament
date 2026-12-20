import type { ReactNode } from 'react';

import type { SiteChromeData } from '@/server/site/chrome';

import { LandingDock } from './LandingDock';
import { LandingFooter } from './LandingSections';
import { SiteHeader } from './SiteHeader';

/* Рамка любой страницы сайта ✳ (03.12.2026; ✳ 16.12.2026 — тёмная): фон, шапка (`SiteHeader`), плавающая навигация на
   телефоне (`LandingDock`) и подвал (`LandingFooter`). Кладут её макет маршрутов сайта, страница «не найдено» и рамка
   рейтинга; данные — `siteChromeData` (сервер). Страница рисует только тело.

   ✳ 20.12.2026 (решение владельца продукта: «прежний фон, но этот цвет») страница с `data-sand` в теле — песочная, с
   прежним узором осколков и казахских орнаментов (`public/landing/pattern.svg`): он закреплён за содержимым и набран
   тёмно-синим, еле заметно; одна картинка на весь экран, без плитки: на стыках плиток осколки обрезались прямой.
   Пока это главная; остальные — тёмные, без узора. */

const ORNAMENT = '[mask-image:url(/landing/pattern.svg)] [mask-position:center] [mask-repeat:no-repeat] [mask-size:cover]';

export function SiteChrome({ chrome, children }: { chrome: SiteChromeData; children: ReactNode }) {
  return (
    <div className="group/site site-palette relative isolate flex min-h-screen flex-col overflow-x-clip bg-sky-950 text-white has-data-sand:bg-qtt-sand has-data-sand:text-sky-950" data-testid="site-chrome">
      <div className={`pointer-events-none fixed inset-0 -z-10 hidden bg-sky-950 opacity-[0.07] group-has-data-sand/site:block ${ORNAMENT}`} aria-hidden />
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <LandingFooter social={chrome.settings.social} />
      <LandingDock next={chrome.next} partners={chrome.partners} social={chrome.settings.social} />
    </div>
  );
}
