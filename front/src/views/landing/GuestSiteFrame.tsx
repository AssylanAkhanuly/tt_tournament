'use client';

/* Рамка сайта для публичного рейтинга `/rating` и карточки `/rating/<id>` ✳ (03.12.2026, SITE.md): шапка и подвал
   сайта, как у остальных его страниц. ✳ 04.12.2026 (решение владельца продукта: «гость платформы не видит, в неё —
   только через вход») — для всех, и для вошедшего председателя ГСК тоже: его лист и карточка — в кабинете, `/gsk`
   и `/gsk/rating/<id>`. Маршрут не в группе `(site)` только потому, что экраны рейтинга общие с кабинетом. */

import type { ReactNode } from 'react';

import type { SiteSettings } from '@/server/site/settings';
import { SiteFrameContext } from '@/shared/lib/siteFrame';

import { SiteChrome } from './SiteChrome';

export function GuestSiteFrame({ settings, children }: { settings: SiteSettings; children: ReactNode }) {
  return (
    <SiteFrameContext.Provider value>
      <SiteChrome settings={settings}>{children}</SiteChrome>
    </SiteFrameContext.Provider>
  );
}
