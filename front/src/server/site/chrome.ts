import 'server-only';

import { db } from '../db/client';
import { publishedPartners, type PartnerGroup } from './partners';
import { siteSettings, type SiteSettings } from './settings';

/* Данные рамки сайта ✳ (16.12.2026; ✳ 20.12.2026 — новый вид сайта): настройки (контакты и соцсети подвала)
   и партнёры — ряд над подвалом каждой страницы. Собирают макеты маршрутов сайта
   и страница «не найдено»; рамка (`SiteChrome`) сама в базу не ходит — она бывает и в клиентской обёртке рейтинга. */

export type SiteChromeData = { settings: SiteSettings; partners: PartnerGroup[] };

export async function siteChromeData(): Promise<SiteChromeData> {
  const [settings, partners] = await Promise.all([siteSettings(), publishedPartners(db())]);
  return { settings, partners };
}
