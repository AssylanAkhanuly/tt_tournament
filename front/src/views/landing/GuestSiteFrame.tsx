'use client';

/* Рамка сайта для страниц, общих у гостя и кабинета ✳ (03.12.2026, SITE.md): публичный рейтинг `/rating` и карточка
   `/rating/<id>`. Гостю (и вошедшему без кабинета председателя) — шапка и подвал сайта, как у остальных страниц
   сайта; председателю ГСК — ничего: его экран рисует оболочку кабинета сам (`RatingShell`). Пока сессия не
   известна — тоже без рамки: экран в это время пуст, а рамка, мелькнувшая перед кабинетом, сбивала бы. */

import type { ReactNode } from 'react';

import { useSession } from '@/entities/session';
import type { SiteSettings } from '@/server/site/settings';
import { SiteFrameContext } from '@/shared/lib/siteFrame';

import { SiteChrome } from './SiteChrome';

export function GuestSiteFrame({ settings, children }: { settings: SiteSettings; children: ReactNode }) {
  const { loading, isGskChairman } = useSession();
  if (loading || isGskChairman) return <>{children}</>;
  return (
    <SiteFrameContext.Provider value>
      <SiteChrome settings={settings}>{children}</SiteChrome>
    </SiteFrameContext.Provider>
  );
}
