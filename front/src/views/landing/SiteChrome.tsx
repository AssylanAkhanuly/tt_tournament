import type { ReactNode } from 'react';

import type { SiteChromeData } from '@/server/site/chrome';

import { CourtHeader } from './court/CourtHeader';
import { Footer } from './court/Footer';
import { LogoIntro } from './court/LogoIntro';
import { PagePartners } from './court/PagePartners';
import { THEMES, themeStyle } from './court/themes';

/* Рамка любой страницы сайта ✳ (03.12.2026; ✳ 20.12.2026 — новый вид, просьба владельца продукта: «остальные страницы — по
   образцу»): песочный фон, закреплённая шапка (`CourtHeader`), партнёры (`PagePartners`: «на каждой
   странице» — структура сайта от 19.12.2026) и подвал с контактами и соцсетями (`Footer`). Кладут её макет
   маршрутов сайта, страница «не найдено» и рамка рейтинга; данные — `siteChromeData` (сервер). Страница рисует только тело и
   начинает его с `PageHero` — снимка с «язычком», на нём лежит шапка. Цвета — первая схема `THEMES` (брендбук, стр. 10). */

export function SiteChrome({ chrome, children }: { chrome: SiteChromeData; children: ReactNode }) {
  return (
    <div className="site-palette flex min-h-screen flex-col overflow-x-clip bg-(--pv-page) py-2 text-sky-950 md:py-3" style={themeStyle(THEMES[0])} data-testid="site-chrome">
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-2 md:px-3">
        <LogoIntro />
        <CourtHeader />
        <main className="flex-1">{children}</main>
        <PagePartners partners={chrome.partners} />
        <Footer settings={chrome.settings} />
      </div>
    </div>
  );
}
