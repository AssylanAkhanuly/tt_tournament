import type { ReactNode } from 'react';

import type { SiteSettings } from '@/server/site/settings';

import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

/* Шапка и подвал вокруг любой страницы сайта ✳ (03.12.2026): их кладёт макет `app/(site)/layout.tsx` и страница
   «не найдено» (`app/not-found.tsx`), сами страницы сайта рисуют только тело. */

export function SiteChrome({ settings, children }: { settings: SiteSettings; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-neutral-900" data-testid="site-chrome">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter settings={settings} />
    </div>
  );
}
