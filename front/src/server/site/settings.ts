import 'server-only';

import { inArray } from 'drizzle-orm';

import { db } from '../db/client';
import { siteSetting } from '../db/schema';

/* Настройки сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Контакты», «ссылки на социальные сети», «youtube канал»;
   SITE.md). Хранятся строками `site_setting` (ключ → JSON), правит администратор федерации. Здесь — форма
   значений и чтение для шапки, подвала и страниц сайта. Пустое значение — блока на сайте нет: выдумывать
   адрес и телефон нельзя. */

export type SiteContacts = {
  address: string;
  phones: string[];
  email: string;
  /** Точка на карте; нет — карты нет. */
  lat: number | null;
  lng: number | null;
};

export type SiteSocial = { facebook: string; instagram: string; youtube: string; telegram: string; tiktok: string };

export type SiteSettings = { contacts: SiteContacts; social: SiteSocial };

export const EMPTY_CONTACTS: SiteContacts = { address: '', phones: [], email: '', lat: null, lng: null };
export const EMPTY_SOCIAL: SiteSocial = { facebook: '', instagram: '', youtube: '', telegram: '', tiktok: '' };

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const coord = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function contactsOf(v: unknown): SiteContacts {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    address: str(o.address),
    phones: Array.isArray(o.phones) ? o.phones.map(str).filter(Boolean) : [],
    email: str(o.email),
    lat: coord(o.lat),
    lng: coord(o.lng),
  };
}

export function socialOf(v: unknown): SiteSocial {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return { facebook: str(o.facebook), instagram: str(o.instagram), youtube: str(o.youtube), telegram: str(o.telegram), tiktok: str(o.tiktok) };
}

export async function siteSettings(x = db()): Promise<SiteSettings> {
  const rows = await x.select().from(siteSetting).where(inArray(siteSetting.key, ['contacts', 'social']));
  const by = new Map(rows.map((r) => [r.key, r.value]));
  return { contacts: contactsOf(by.get('contacts')), social: socialOf(by.get('social')) };
}
