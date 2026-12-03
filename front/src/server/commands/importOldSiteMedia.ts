import { existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

import { and, eq, inArray, ne, notInArray, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteAlbum, siteDocument, sitePhoto } from '../db/schema';
import { decodeEntities, htmlToText } from '../site/html';
import { slugify } from '../site/news';
import type { DocumentCategory } from '../../shared/lib/siteMedia';
import { CommandError, flag, type Args, type Out } from './cli';
import { parseMysqlInserts, type SqlValue } from './importOldNews';

/* Перенос галереи и документов старого сайта ✳ (03.12.2026, «ТЗ новый сайт» §13; SITE.md «Документы и галерея»).
   Источник — тот же дамп старого сайта ttfrk.kz, что у новостей (`C:\apps\ttfrk_kz\docker\initdb\dump.sql`):
   таблица `sections` (дерево страниц) и `files` (файлы страниц, `parent_id` → `sections`).

   Запуск: `npm run manage -- import_old_site_media <dump.sql> [--origin https://ttfrk.kz] [--dry-run]`.

   **Галерея.** Раздел «Галерея» — страница `sections` со slug `gallery`; альбом — её прямая дочерняя страница,
   фото — строки `files` альбома. Переносятся опубликованные альбомы с фото (неопубликованный старый сайт в
   список выводит, но открыть не даёт; пустой не показывает). Как у старого сайта: обложка — первое фото
   (наименьший id), дата альбома — дата загрузки первого фото (её старый сайт и писал под плиткой). Подпись
   фото — `name_ru`, кроме служебных «изображение галереи», «фотогалерея». Скачивание — запрещено: разрешений
   старый сайт не хранил.

   **Документы.** Раздел «Документы» (slug `rules`) у старого сайта — одна страница, список ссылок в её тексте
   (`desc_ru`); строк `files` у него нет. Документ — ссылка этого списка: название — текст ссылки, файл — её
   адрес. Категории, года и даты у старого сайта нет — они выводятся (значения наши, подлежат проверке
   администратором): категория — по словам названия (`categoryOf`), год — последний год в названии, иначе год
   из имени файла, если имя — отметка времени Unix (`1593667893.pdf` — 02.07.2020), иначе год правки страницы;
   дата — та отметка времени, иначе 1 января года. Казахский список (`desc_kz`) не переносится: сайт пока
   русский (SITE.md «Языки»).

   **Файлы** на старом сайте и остаются: фото и документы ссылаются на `--origin` (в локальной копии старого
   сайта самих файлов почти нет — как с картинками новостей).

   Повторный запуск обновляет перенесённое (ключ — `source = 'ttfrk'` и id старой базы; у документа — число
   от адреса файла, `sourceIdOf`), а не дублирует. Правка, сделанная в платформе, перезаписывается, кроме
   файлов, которые администратор уже заменил своими: документ с загруженным файлом и альбом с загруженной
   обложкой своё сохраняют; «можно скачать» у фото остаётся, как поставили. */

const SOURCE = 'ttfrk';
const IMAGE = /\.(jpe?g|png|gif|webp|jfif)$/i;
const GENERIC_CAPTION = /^(изображение( галереи)?|фотогалерея|фото|image|photo)$/i;

const str = (v: SqlValue) => (v === null ? '' : String(v)).trim();
const dayOf = (v: SqlValue) => {
  const s = str(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) && !s.startsWith('0000') ? s.slice(0, 10) : null;
};

/** Адрес файла старого сайта: относительный — от `origin`, кириллица и пробелы — закодированы один раз. */
export function absoluteUrl(href: string, origin: string): string {
  const raw = href.trim();
  let decoded = raw;
  try {
    decoded = decodeURI(raw);
  } catch {
    // уже битая кодировка — кодируем как есть
  }
  const encoded = encodeURI(decoded);
  if (/^https?:\/\//i.test(encoded)) return encoded.replace(/^http:\/\/(www\.)?ttfrk\.kz/i, origin);
  return origin + (encoded.startsWith('/') ? '' : '/') + encoded;
}

// ── Галерея ──────────────────────────────────────────────────────────

export type OldPhoto = { sourceId: number; image: string; caption: string };
export type OldAlbum = { sourceId: number; slug: string; title: string; description: string; eventOn: string; photos: OldPhoto[] };

export type GalleryScan = { albums: OldAlbum[]; total: number; unpublished: number; empty: number; nonImage: number };

/** Альбомы галереи старого сайта из строк `sections` и `files`. */
export function oldAlbumsOf(sections: Record<string, SqlValue>[], files: Record<string, SqlValue>[], origin: string): GalleryScan {
  const root = sections.find((s) => str(s.slug) === 'gallery' && str(s.type) === 'Page');
  if (!root) return { albums: [], total: 0, unpublished: 0, empty: 0, nonImage: 0 };
  const children = sections.filter((s) => Number(s.parent_id) === Number(root.id));
  const byParent = new Map<number, Record<string, SqlValue>[]>();
  for (const f of files) {
    const p = Number(f.parent_id);
    if (p) byParent.set(p, [...(byParent.get(p) ?? []), f]);
  }
  let unpublished = 0;
  let empty = 0;
  let nonImage = 0;
  const albums: OldAlbum[] = [];
  for (const s of children) {
    if (Number(s.published) !== 1) {
      unpublished++;
      continue;
    }
    const own = (byParent.get(Number(s.id)) ?? []).sort((a, b) => Number(a.id) - Number(b.id));
    const images = own.filter((f) => IMAGE.test(str(f.path)));
    nonImage += own.length - images.length;
    if (!images.length) {
      empty++;
      continue;
    }
    const title = (str(s.name_ru) || str(s.name_kz)).replace(/\s+/g, ' ').slice(0, 500);
    const slug = str(s.slug).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-|-$/g, '').slice(0, 200);
    albums.push({
      sourceId: Number(s.id),
      slug: slug || slugify(title),
      title,
      description: htmlToText(str(s.desc_ru)).trim().slice(0, 5000),
      eventOn: dayOf(images[0].created_at) ?? dayOf(s.created_at) ?? '2017-01-01',
      photos: images.map((f) => {
        const caption = str(f.name_ru).replace(/\s+/g, ' ');
        return { sourceId: Number(f.id), image: absoluteUrl(str(f.path), origin), caption: GENERIC_CAPTION.test(caption) || caption === title ? '' : caption.slice(0, 500) };
      }),
    });
  }
  return { albums, total: children.length, unpublished, empty, nonImage };
}

// ── Документы ────────────────────────────────────────────────────────

/** Категория документа по словам названия (значение наше: у старого сайта категорий нет). */
export function categoryOf(title: string): DocumentCategory {
  const t = title.toLowerCase();
  if (/допинг|запрещ[её]нный список|мониторинг/.test(t)) return 'antidoping';
  if (/устав/.test(t)) return 'charter';
  if (/аккредитац/.test(t)) return 'accreditation';
  if (/протокол/.test(t)) return 'protocols';
  if (/приказ/.test(t)) return 'orders';
  if (/отч[её]т/.test(t)) return 'reports';
  if (/методическ/.test(t)) return 'methodical';
  if (/положение о (проведении|соревнован)|положение о чемпионат|положение о турнир/.test(t)) return 'competition_rules';
  if (/регламент|правила|положение|критерии/.test(t)) return 'regulations';
  return 'other';
}

/** Число-ключ документа от адреса файла (FNV-1a, 31 бит): у ссылки в тексте страницы своего id нет. */
export function sourceIdOf(href: string): number {
  let h = 0x811c9dc5;
  for (const c of href.trim().toLowerCase()) {
    h ^= c.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h & 0x7fffffff;
}

export type OldDocument = { sourceId: number; title: string; category: DocumentCategory; year: number; publishedOn: string; file: string; fileName: string };

const DOC_FILE = /\.(pdf|docx?|xlsx?)$/i;

/** Ссылки списка документов страницы (`desc_ru`) → документы; ссылки без текста и не на файл — мимо. */
export function oldDocumentsOf(html: string, pageUpdatedAt: SqlValue, origin: string): { documents: OldDocument[]; skipped: number } {
  const documents: OldDocument[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  const fallbackDay = dayOf(pageUpdatedAt) ?? '2017-01-01';
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = decodeEntities(m[1]).trim();
    const title = decodeEntities(m[2].replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!title || !DOC_FILE.test(href.split(/[?#]/)[0])) {
      skipped++;
      continue;
    }
    const file = absoluteUrl(href, origin);
    if (seen.has(file)) continue;
    seen.add(file);
    const base = decodeURIComponent(file.split('/').pop()!.split(/[?#]/)[0]);
    const stamp = /^(1[3-9]\d{8})\./.exec(base);
    const stampDay = stamp ? new Date(Number(stamp[1]) * 1000).toISOString().slice(0, 10) : null;
    const titleYears = [...title.matchAll(/\b(19[89]\d|20\d\d)\b/g)].map((y) => Number(y[1]));
    const year = titleYears.at(-1) ?? Number((stampDay ?? fallbackDay).slice(0, 4));
    documents.push({
      sourceId: sourceIdOf(file.replace(/^https?:\/\/[^/]+/, '')),
      title,
      category: categoryOf(title),
      year,
      publishedOn: stampDay ?? (titleYears.length ? `${year}-01-01` : fallbackDay),
      file,
      fileName: base.slice(0, 255),
    });
  }
  return { documents, skipped };
}

// ── Команда ──────────────────────────────────────────────────────────

const linksIn = (html: string) => [...html.matchAll(/<a\b[^>]*href/gi)].length;

export async function importOldSiteMedia(x: Exec, args: Args, files: string[], out: Out) {
  const file = files[0];
  if (!file || !existsSync(file)) throw new CommandError('Укажите файл дампа: import_old_site_media <dump.sql>');
  const origin = (args.origin ?? 'https://ttfrk.kz').replace(/\/+$/, '');
  const dump = readFileSync(file, 'utf8');
  const sections = parseMysqlInserts(dump, 'sections');
  const fileRows = parseMysqlInserts(dump, 'files');

  const gallery = oldAlbumsOf(sections, fileRows, origin);
  const photos = gallery.albums.reduce((n, a) => n + a.photos.length, 0);
  out(`Галерея: альбомов в разделе ${gallery.total}; к переносу ${gallery.albums.length} (фото ${photos}); не опубликованы ${gallery.unpublished}, без фото ${gallery.empty}; файлов-не-снимков в альбомах ${gallery.nonImage}`);

  const page = sections.find((s) => str(s.slug) === 'rules');
  const docs = page ? oldDocumentsOf(str(page.desc_ru), page.updated_at, origin) : { documents: [], skipped: 0 };
  const hidden = page ? sections.filter((s) => Number(s.parent_id) === Number(page.id)).length : 0;
  out(`Документы: ссылок в списке ${docs.documents.length + docs.skipped}; к переносу ${docs.documents.length}; пропущено ${docs.skipped}; казахский список (не переносится) — ссылок ${page ? linksIn(str(page.desc_kz)) : 0}; вложенных страниц раздела (не переносятся) ${hidden}`);
  if (flag(args, 'dry-run')) return;

  // ── Альбомы.
  const own = new Set((await x.select({ slug: siteAlbum.slug }).from(siteAlbum).where(ne(siteAlbum.source, SOURCE))).map((r) => r.slug));
  const seen = new Set<string>();
  const ids = gallery.albums.map((a) => a.sourceId).concat([-1]);
  const before = await x.select({ id: siteAlbum.sourceId }).from(siteAlbum).where(and(eq(siteAlbum.source, SOURCE), inArray(siteAlbum.sourceId, ids)));
  // Адреса прежнего запуска освобождаются, чтобы их можно было переставить (как у новостей).
  if (before.length) {
    await x.update(siteAlbum).set({ slug: sql`'tmp-' || ${siteAlbum.id}::text` }).where(and(eq(siteAlbum.source, SOURCE), inArray(siteAlbum.sourceId, before.map((r) => r.id!))));
  }
  let added = 0;
  let updated = 0;
  for (const a of gallery.albums) {
    let slug = own.has(a.slug) ? `${a.slug}-ttfrk` : a.slug;
    while (seen.has(slug)) slug = `${slug}-${a.sourceId}`;
    seen.add(slug);
    const cover = a.photos[0].image;
    const [album] = await x.insert(siteAlbum).values({
      id: randomUUID(), slug, title: a.title, description: a.description, eventOn: a.eventOn, cover, isPublished: true, source: SOURCE, sourceId: a.sourceId,
    }).onConflictDoUpdate({
      target: [siteAlbum.source, siteAlbum.sourceId],
      targetWhere: sql`source <> ''`,
      set: {
        slug: sql`excluded.slug`, title: sql`excluded.title`, description: sql`excluded.description`, eventOn: sql`excluded.event_on`,
        // Обложку, загруженную в платформе, не трогаем.
        cover: sql`CASE WHEN ${siteAlbum.cover} = '' OR ${siteAlbum.cover} ~* '^https?://' THEN excluded.cover ELSE ${siteAlbum.cover} END`,
        isPublished: sql`excluded.is_published`, updatedAt: sql`now()`,
      },
    }).returning();
    // Фото: по id старой базы — новые добавить, бывшие обновить, пропавшие из дампа убрать.
    const existing = new Map((await x.select({ id: sitePhoto.id, sourceId: sitePhoto.sourceId }).from(sitePhoto).where(eq(sitePhoto.albumId, album.id))).map((p) => [p.sourceId, p.id]));
    const fresh = [];
    for (const [i, p] of a.photos.entries()) {
      const id = existing.get(p.sourceId);
      if (id) {
        await x.update(sitePhoto).set({ image: p.image, caption: p.caption, sort: i }).where(eq(sitePhoto.id, id));
        updated++;
      } else fresh.push({ id: randomUUID(), albumId: album.id, image: p.image, caption: p.caption, sort: i, sourceId: p.sourceId });
    }
    if (fresh.length) await x.insert(sitePhoto).values(fresh);
    added += fresh.length;
    await x.delete(sitePhoto).where(and(eq(sitePhoto.albumId, album.id), sql`${sitePhoto.sourceId} IS NOT NULL`, notInArray(sitePhoto.sourceId, a.photos.map((p) => p.sourceId))));
  }
  out(`Альбомов перенесено: ${gallery.albums.length} (из них было раньше: ${before.length}); фото добавлено ${added}, обновлено ${updated}`);

  // ── Документы.
  const docIds = docs.documents.map((d) => d.sourceId).concat([-1]);
  const docBefore = await x.select({ id: siteDocument.sourceId }).from(siteDocument).where(and(eq(siteDocument.source, SOURCE), inArray(siteDocument.sourceId, docIds)));
  for (const d of docs.documents) {
    await x.insert(siteDocument).values({
      id: randomUUID(), title: d.title, category: d.category, year: d.year, publishedOn: d.publishedOn, file: d.file, fileName: d.fileName, fileSize: 0,
      isPublished: true, source: SOURCE, sourceId: d.sourceId,
    }).onConflictDoUpdate({
      target: [siteDocument.source, siteDocument.sourceId],
      targetWhere: sql`source <> ''`,
      set: {
        title: sql`excluded.title`, category: sql`excluded.category`, year: sql`excluded.year`, publishedOn: sql`excluded.published_on`, isPublished: sql`excluded.is_published`,
        // Файл, заменённый в платформе своим, остаётся.
        file: sql`CASE WHEN ${siteDocument.file} ~* '^https?://' OR ${siteDocument.file} = '' THEN excluded.file ELSE ${siteDocument.file} END`,
        fileName: sql`CASE WHEN ${siteDocument.file} ~* '^https?://' OR ${siteDocument.file} = '' THEN excluded.file_name ELSE ${siteDocument.fileName} END`,
        updatedAt: sql`now()`,
      },
    });
  }
  out(`Документов перенесено: ${docs.documents.length} (из них было раньше: ${docBefore.length})`);
}
