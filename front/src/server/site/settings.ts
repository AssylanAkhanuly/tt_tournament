import 'server-only';

import { inArray, sql } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { siteSetting } from '../db/schema';
import type { User } from '../auth/session';
import { actingRole, audit, type Change } from '../audit/log';
import { SITE_ROLES } from '../users/admin';
import { ContentError, link, text, type Errors } from './collection';

/* Настройки сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Контакты», «ссылки на социальные сети», «youtube канал»;
   SITE.md). Хранятся строками `site_setting` (ключ → JSON), правит администратор федерации (`/dashboard/site/
   contacts`). Здесь — форма значений, проверка, чтение для шапки, подвала и страниц сайта. Пустое значение —
   блока на сайте нет: выдумывать адрес и телефон нельзя. */

export type SiteContacts = {
  address: string;
  phones: string[];
  email: string;
  /** Точка на карте; нет — карты нет. */
  lat: number | null;
  lng: number | null;
};

export type SiteSocial = { facebook: string; instagram: string; youtube: string; telegram: string; tiktok: string };

/** «История / О нас» ✳ 24.12.2026 (структура сайта федерации: «История создания федерации») — текст абзацами (пустая
 *  строка между ними), без разметки. Пусто — страница говорит «Текст готовится»; писать историю за федерацию нельзя. */
export type SiteSettings = { contacts: SiteContacts; social: SiteSocial; history: string };

export const EMPTY_CONTACTS: SiteContacts = { address: '', phones: [], email: '', lat: null, lng: null };
export const EMPTY_SOCIAL: SiteSocial = { facebook: '', instagram: '', youtube: '', telegram: '', tiktok: '' };

export const SOCIAL_KEYS = ['facebook', 'instagram', 'youtube', 'telegram', 'tiktok'] as const satisfies readonly (keyof SiteSocial)[];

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

export const historyOf = (v: unknown): string => str((v as { text?: unknown } | null)?.text);

export async function siteSettings(x: Exec = db()): Promise<SiteSettings> {
  const rows = await x.select().from(siteSetting).where(inArray(siteSetting.key, ['contacts', 'social', 'history']));
  const by = new Map(rows.map((r) => [r.key, r.value]));
  return { contacts: contactsOf(by.get('contacts')), social: socialOf(by.get('social')), history: historyOf(by.get('history')) };
}

// ── Правка ───────────────────────────────────────────────────────────

/** Пределы наши: телефонов на сайте больше пяти не бывает, адрес — одна строка. */
const MAX_PHONES = 5;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const number = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : null);

/** Присланные контакты → значение настройки. Точка на карте — обе координаты или ни одной. */
export function cleanContacts(data: Record<string, unknown>): SiteContacts {
  const errors: Errors = {};
  const address = text(data, 'address', { max: 300, label: 'Адрес' }, errors) ?? '';
  const rawPhones = Array.isArray(data.phones) ? data.phones : String(data.phones ?? '').split('\n');
  const phones = rawPhones.map(str).filter(Boolean);
  if (phones.length > MAX_PHONES) errors.phones = [`Телефонов — не больше ${MAX_PHONES}.`];
  else if (phones.some((p) => p.length > 32 || !/^[+\d][\d\s()+-]*$/.test(p))) errors.phones = ['Телефон — цифры, пробелы, скобки, + и -.'];
  const email = str(data.email);
  if (email && (email.length > 254 || !EMAIL_RE.test(email))) errors.email = ['Почта — адрес вида name@site.kz.'];
  const lat = number(data.lat);
  const lng = number(data.lng);
  if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) errors.lat = ['Широта — число от -90 до 90.'];
  if (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180)) errors.lng = ['Долгота — число от -180 до 180.'];
  if ((lat === null) !== (lng === null) && !errors.lat && !errors.lng) errors[lat === null ? 'lat' : 'lng'] = ['Укажите обе координаты или ни одной.'];
  if (Object.keys(errors).length) throw new ContentError(errors);
  return { address, phones, email, lat, lng };
}

export function cleanSocial(data: Record<string, unknown>): SiteSocial {
  const errors: Errors = {};
  const out = { ...EMPTY_SOCIAL };
  for (const k of SOCIAL_KEYS) out[k] = link(data, k, { label: 'Ссылка' }, errors) ?? '';
  if (Object.keys(errors).length) throw new ContentError(errors);
  return out;
}

/** Предел наш: история федерации — несколько страниц текста. */
const HISTORY_MAX = 20000;

export function cleanHistory(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '';
  if (s.length > HISTORY_MAX) throw new ContentError({ history: [`История — не длиннее ${HISTORY_MAX} знаков.`] });
  return s;
}

const LABELS: Record<string, string> = {
  history: 'История',
  address: 'Адрес', phones: 'Телефоны', email: 'Почта', point: 'Точка на карте',
  facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', telegram: 'Telegram', tiktok: 'TikTok',
};

function changes(before: SiteSettings, after: SiteSettings): Change[] {
  const flat = (s: SiteSettings): Record<string, string> => ({
    history: s.history.length > 60 ? s.history.slice(0, 59) + '…' : s.history,
    address: s.contacts.address,
    phones: s.contacts.phones.join(', '),
    email: s.contacts.email,
    point: s.contacts.lat === null ? '' : `${s.contacts.lat}, ${s.contacts.lng}`,
    ...s.social,
  });
  const a = flat(before);
  const b = flat(after);
  return Object.keys(LABELS).filter((k) => a[k] !== b[k]).map((k) => ({ label: LABELS[k], before: a[k] || null, after: b[k] || null }));
}

/** Сохранить контакты и соцсети целиком; изменилось что-то — строка журнала «было → стало». */
export async function saveSettings(x: Exec, user: User, data: Record<string, unknown>): Promise<SiteSettings> {
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  const errors: Errors = {};
  const attempt = <T>(run: () => T, prefix: string): T | null => {
    try {
      return run();
    } catch (e) {
      if (!(e instanceof ContentError)) throw e;
      for (const [k, v] of Object.entries(e.errors)) errors[`${prefix}.${k}`] = v;
      return null;
    }
  };
  const contacts = attempt(() => cleanContacts(obj(data.contacts)), 'contacts');
  const social = attempt(() => cleanSocial(obj(data.social)), 'social');
  let history: string | null = null;
  try {
    history = 'history' in data ? cleanHistory(data.history) : null;
  } catch (e) {
    if (!(e instanceof ContentError)) throw e;
    Object.assign(errors, e.errors);
  }
  if (!contacts || !social || Object.keys(errors).length) throw new ContentError(errors);
  const before = await siteSettings(x);
  // История не прислана (старый клиент) — остаётся прежней.
  const after = { contacts, social, history: history ?? before.history };
  const diff = changes(before, after);
  if (!diff.length) return before;
  const values: Record<string, unknown> = { contacts, social, history: { text: after.history } };
  for (const [key, value] of Object.entries(values)) {
    await x.insert(siteSetting).values({ key, value }).onConflictDoUpdate({ target: siteSetting.key, set: { value, updatedAt: sql`now()` } });
  }
  await audit(x, { actor: user, role: await actingRole(x, user, SITE_ROLES), action: 'site_contacts_changed', object: { type: 'site_setting', id: 'contacts', label: 'Контакты сайта' }, details: diff });
  return after;
}
