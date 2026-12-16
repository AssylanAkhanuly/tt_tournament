import type { ReactNode } from 'react';

import { siteChromeData } from '@/server/site/chrome';
import { SiteChrome } from '@/views/landing/SiteChrome';

/* Макет страниц сайта федерации ✳ (03.12.2026, SITE.md): шапка с разделами и подвал с контактами — один раз на
   все страницы сайта. Новая страница сайта — папка в `app/(site)/`; адрес группы в путь не входит. */

export default async function SiteLayout({ children }: { children: ReactNode }) {
  return <SiteChrome chrome={await siteChromeData()}>{children}</SiteChrome>;
}
