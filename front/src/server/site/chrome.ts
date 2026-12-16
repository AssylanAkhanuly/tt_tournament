import 'server-only';

import { db } from '../db/client';
import { publishedPartners, type PartnerGroup } from './partners';
import { siteSettings, type SiteSettings } from './settings';
import { nextTournament, type LandingTournament } from './sportBlock';

/* Данные рамки сайта ✳ (16.12.2026, рамка по образцу toulousefc.com на всех страницах сайта): настройки (соцсети),
   партнёры для плиток закреплённой полосы и ближайший турнир для плавающей навигации. Собирают макеты маршрутов сайта
   и страница «не найдено»; рамка (`SiteChrome`) сама в базу не ходит — она бывает и в клиентской обёртке рейтинга. */

export type SiteChromeData = { settings: SiteSettings; partners: PartnerGroup[]; next: LandingTournament | null };

export async function siteChromeData(): Promise<SiteChromeData> {
  const [settings, partners, next] = await Promise.all([siteSettings(), publishedPartners(db()), nextTournament()]);
  return { settings, partners, next };
}
