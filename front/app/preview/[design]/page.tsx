import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { db } from '@/server/db/client';
import { localToday } from '@/server/http/drf';
import { publishedBanners } from '@/server/site/banners';
import { landingData } from '@/server/site/landing';
import { publishedPartners } from '@/server/site/partners';
import { siteSettings } from '@/server/site/settings';
import { CourtDesign } from '@/views/landing/court/CourtDesign';
import { PanDesign } from '@/views/landing/preview/PanDesign';

/* Варианты главной на выбор ✳ (20.12.2026, просьба владельца продукта: «скопировать эти два образца»): `/preview/1` и
   `/preview/2`, на живых данных главной; цвета первого — `?c=1…7` (`themes.ts`). На проде страниц нет: выбранный вариант станет главной, второй удаляется. */

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Вариант главной', robots: { index: false, follow: false } };

export default async function Preview({ params, searchParams }: { params: Promise<{ design: string }>; searchParams: Promise<{ c?: string }> }) {
  const { design } = await params;
  if (!['1', '2'].includes(design) || process.env.VERCEL_ENV === 'production') notFound();
  const [data, banners, partners, settings] = await Promise.all([landingData(), publishedBanners(db()), publishedPartners(db()), siteSettings()]);
  const props = { data, partners, settings };
  return design === '1' ? <CourtDesign {...props} banners={banners} color={Number((await searchParams).c) || 1} today={localToday()} /> : <PanDesign {...props} />;
}
