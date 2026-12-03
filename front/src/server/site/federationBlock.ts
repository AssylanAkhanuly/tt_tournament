import 'server-only';

import { db } from '../db/client';

/* Блоки главной о федерации ✳ (03.12.2026, «ТЗ новый сайт» §4: главный баннер, официальные партнёры,
   контактная информация; SITE.md). Данные — таблицы `site_banner`, `site_partner`, `site_setting`
   (миграция 0014). Контакты для подвала читает макет сайта сам (`settings.ts`). */

export type LandingBanner = { id: string; title: string; description: string; image: string; linkUrl: string; linkLabel: string };

export type FederationBlock = {
  /** Опубликованные баннеры по порядку; нет — в баннере ближайший турнир (как до 03.12.2026). */
  banners: LandingBanner[];
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- блок наполняется своей частью сайта
export async function federationBlock(x = db()): Promise<FederationBlock> {
  return { banners: [] };
}
