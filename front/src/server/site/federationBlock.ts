import 'server-only';

import { db, type Exec } from '../db/client';
import { publishedBanners, type LandingBanner } from './banners';
import { publishedPartners, type PartnerGroup } from './partners';
import { siteSettings, type SiteSettings } from './settings';

/* Блоки главной о федерации ✳ (03.12.2026, «ТЗ новый сайт» §4: главный баннер, официальные партнёры,
   контактная информация; SITE.md). Данные — таблицы `site_banner`, `site_partner`, `site_setting` (миграция
   0014), только опубликованное. Контакты для подвала макет сайта читает сам (`settings.ts`). */

export type { LandingBanner } from './banners';

export type FederationBlock = {
  /** Опубликованные баннеры по порядку; нет — в баннере ближайший турнир (как до 03.12.2026). */
  banners: LandingBanner[];
  /** Опубликованные партнёры по категориям; пусто — блока нет. */
  partners: PartnerGroup[];
  /** Контакты и соцсети; пусто — блока контактов нет. */
  settings: SiteSettings;
};

export async function federationBlock(x: Exec = db()): Promise<FederationBlock> {
  const [banners, partners, settings] = await Promise.all([publishedBanners(x), publishedPartners(x), siteSettings(x)]);
  return { banners, partners, settings };
}
