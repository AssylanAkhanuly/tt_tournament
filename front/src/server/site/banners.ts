import 'server-only';

import { asc, eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteBanner } from '../db/schema';
import { ContentError, fieldsOf, imageUrl, link, text, type Collection, type Errors } from './collection';

/* Главный баннер ✳ (03.12.2026, «ТЗ новый сайт» — «Главный баннер»: «администратор самостоятельно изменяет баннер,
   изображение, заголовок, описание и ссылку на соответствующую страницу»; SITE.md). Опубликованных может быть
   несколько — на главной они листаются по порядку администратора. Нет ни одного — в баннере ближайший турнир. */

export type BannerRow = typeof siteBanner.$inferSelect;

function clean(data: Record<string, unknown>, partial: boolean): Partial<BannerRow> {
  const errors: Errors = {};
  const has = fieldsOf(data, partial);
  const out: Partial<BannerRow> = {};
  if (has('title')) out.title = text(data, 'title', { max: 300, required: 'Укажите заголовок.', label: 'Заголовок' }, errors);
  if (has('description')) out.description = text(data, 'description', { max: 1000, label: 'Описание' }, errors);
  if (has('link_url')) out.linkUrl = link(data, 'link_url', { internal: true, label: 'Ссылка' }, errors);
  if (has('link_label')) out.linkLabel = text(data, 'link_label', { max: 100, label: 'Подпись ссылки' }, errors);
  if (Object.keys(errors).length) throw new ContentError(errors);
  return out;
}

export const banners: Collection<BannerRow> = {
  objectType: 'site_banner',
  table: siteBanner,
  columns: { id: siteBanner.id, order: siteBanner.position, createdAt: siteBanner.createdAt },
  orderKey: 'position',
  imageKey: 'image',
  dir: 'site/banners',
  clean,
  label: (r) => r.title,
  actions: { published: 'banner_published', unpublished: 'banner_unpublished', deleted: 'banner_deleted' },
};

export const bannerWire = (r: BannerRow) => ({
  id: r.id, title: r.title, description: r.description, link_url: r.linkUrl, link_label: r.linkLabel,
  image_url: imageUrl(r.image), is_published: r.isPublished, order: r.position, updated_at: new Date(r.updatedAt).toISOString(),
});

export type LandingBanner = { id: string; title: string; description: string; image: string | null; linkUrl: string; linkLabel: string };

/** Опубликованные баннеры по порядку. */
export async function publishedBanners(x: Exec): Promise<LandingBanner[]> {
  const rows = await x.select().from(siteBanner).where(eq(siteBanner.isPublished, true)).orderBy(asc(siteBanner.position), asc(siteBanner.createdAt));
  return rows.map((r) => ({ id: r.id, title: r.title, description: r.description, image: imageUrl(r.image), linkUrl: r.linkUrl, linkLabel: r.linkLabel }));
}
