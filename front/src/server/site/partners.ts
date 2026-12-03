import 'server-only';

import { asc, eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { sitePartner } from '../db/schema';
import { ContentError, fieldsOf, imageUrl, link, text, type Collection, type Errors } from './collection';

/* Партнёры ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел Партнёры»: категории, карточка — логотип, название,
   описание, категория, ссылка на официальный сайт; SITE.md). Пять категорий ТЗ и шестая — «Сотрудничество»
   (министерство, ITTF, ATTU, НОК): она есть на нынешнем ttfrk.kz, значение наше (миграция 0014). Порядок
   категорий на странице — как в ТЗ, «Сотрудничество» последней; внутри — порядок администратора. */

export type PartnerRow = typeof sitePartner.$inferSelect;

export const PARTNER_CATEGORIES = ['general', 'official', 'sponsor', 'media', 'organizational', 'cooperation'] as const;
export type PartnerCategory = (typeof PARTNER_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<PartnerCategory, string> = {
  general: 'Генеральный партнёр',
  official: 'Официальные партнёры',
  sponsor: 'Спонсоры',
  media: 'Информационные партнёры',
  organizational: 'Организационные партнёры',
  cooperation: 'Сотрудничество',
};

const isCategory = (v: unknown): v is PartnerCategory => PARTNER_CATEGORIES.includes(v as PartnerCategory);

function clean(data: Record<string, unknown>, partial: boolean): Partial<PartnerRow> {
  const errors: Errors = {};
  const has = fieldsOf(data, partial);
  const out: Partial<PartnerRow> = {};
  if (has('name')) out.name = text(data, 'name', { max: 200, required: 'Укажите название.', label: 'Название' }, errors);
  if (has('category')) {
    if (isCategory(data.category)) out.category = data.category;
    else errors.category = ['Выберите категорию.'];
  }
  if (has('description')) out.description = text(data, 'description', { max: 1000, label: 'Описание' }, errors);
  if (has('url')) out.url = link(data, 'url', { label: 'Ссылка' }, errors);
  if (Object.keys(errors).length) throw new ContentError(errors);
  return out;
}

export const partners: Collection<PartnerRow> = {
  objectType: 'site_partner',
  table: sitePartner,
  columns: { id: sitePartner.id, order: sitePartner.sort, createdAt: sitePartner.createdAt },
  orderKey: 'sort',
  imageKey: 'logo',
  dir: 'site/partners',
  clean,
  label: (r) => r.name,
  group: (r) => r.category,
  actions: { published: 'partner_published', unpublished: 'partner_unpublished', deleted: 'partner_deleted' },
};

export const partnerWire = (r: PartnerRow) => ({
  id: r.id, name: r.name, category: r.category, description: r.description, url: r.url,
  image_url: imageUrl(r.logo), is_published: r.isPublished, order: r.sort, updated_at: new Date(r.updatedAt).toISOString(),
});

export type PartnerCard = { id: string; name: string; description: string; url: string; logo: string | null };
export type PartnerGroup = { category: PartnerCategory; label: string; partners: PartnerCard[] };

/** Опубликованные партнёры по категориям в порядке ТЗ; пустых категорий нет. */
export async function publishedPartners(x: Exec): Promise<PartnerGroup[]> {
  const rows = await x.select().from(sitePartner).where(eq(sitePartner.isPublished, true)).orderBy(asc(sitePartner.sort), asc(sitePartner.createdAt));
  return PARTNER_CATEGORIES.flatMap((category) => {
    const list = rows.filter((r) => r.category === category);
    return list.length
      ? [{ category, label: CATEGORY_LABEL[category], partners: list.map((r) => ({ id: r.id, name: r.name, description: r.description, url: r.url, logo: imageUrl(r.logo) })) }]
      : [];
  });
}
