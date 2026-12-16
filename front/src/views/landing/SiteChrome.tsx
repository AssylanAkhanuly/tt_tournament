import type { ReactNode } from 'react';

import type { SiteSettings } from '@/server/site/settings';

import { HideOnHome } from './HideOnHome';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

/* Шапка и подвал вокруг любой страницы сайта ✳ (03.12.2026): их кладёт макет `app/(site)/layout.tsx` и страница
   «не найдено» (`app/not-found.tsx`), сами страницы сайта рисуют только тело. ✳ 16.12.2026 — на главной их нет: у
   неё свои по образцу toulousefc.com (шапка прячется сама в `SiteHeader`, подвал — `HideOnHome`). */

export function SiteChrome({ settings, children }: { settings: SiteSettings; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-neutral-900" data-testid="site-chrome">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <HideOnHome>
        <SiteFooter settings={settings} />
      </HideOnHome>
    </div>
  );
}
