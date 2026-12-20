import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { db } from '@/server/db/client';
import { landingData } from '@/server/site/landing';
import { publishedPartners } from '@/server/site/partners';
import { siteSettings } from '@/server/site/settings';
import { CourtDesign } from '@/views/landing/preview/CourtDesign';
import { PanDesign } from '@/views/landing/preview/PanDesign';

/* Варианты главной на выбор ✳ (20.12.2026, просьба владельца продукта: «скопировать эти два образца»): `/preview/1` и
   `/preview/2`, на живых данных главной. На проде страниц нет: выбранный вариант станет главной, второй удаляется. */

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Вариант главной', robots: { index: false, follow: false } };

const DESIGNS = { '1': CourtDesign, '2': PanDesign };

export default async function Preview({ params }: { params: Promise<{ design: string }> }) {
  const { design } = await params;
  const View = DESIGNS[design as keyof typeof DESIGNS];
  if (!View || process.env.VERCEL_ENV === 'production') notFound();
  const [data, partners, settings] = await Promise.all([landingData(), publishedPartners(db()), siteSettings()]);
  return <View data={data} partners={partners} settings={settings} />;
}
