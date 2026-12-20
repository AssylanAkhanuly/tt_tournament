import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { publishedBanners } from '@/server/site/banners';
import { landingData } from '@/server/site/landing';
import { publishedPartners } from '@/server/site/partners';
import { siteSettings } from '@/server/site/settings';
import { localToday } from '@/server/http/drf';
import { CourtHome } from '@/views/landing/court/CourtDesign';

/* Корень — главная сайта федерации ✳ (30.11.2026; до того перенаправлял на /login). Данные — прямо из базы,
   страница пересобирается не чаще раза в пять минут: соревнования и рейтинг меняются по дням, а не по секундам. */

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Федерация настольного тенниса Республики Казахстан',
  description: 'Соревнования, рейтинг игроков и партнёры Федерации настольного тенниса Республики Казахстан.',
};

export default async function Home() {
  const [data, banners, partners, settings] = await Promise.all([landingData(), publishedBanners(db()), publishedPartners(db()), siteSettings()]);
  return <CourtHome data={data} banners={banners} partners={partners} settings={settings} today={localToday()} />;
}
