import type { Metadata } from 'next';

import { siteSettings } from '@/server/site/settings';
import { NotFoundView } from '@/views/landing/NotFoundView';
import { SiteChrome } from '@/views/landing/SiteChrome';

/* Страница 404 ✳ (03.12.2026, «ТЗ новый сайт» — «Страница 404»): любой несуществующий адрес и `notFound()` со
   страниц — в рамке сайта. */

export const metadata: Metadata = { title: 'Страница не найдена — ФНТ РК', robots: { index: false } };

export default async function NotFound() {
  return (
    <SiteChrome settings={await siteSettings()}>
      <NotFoundView />
    </SiteChrome>
  );
}
