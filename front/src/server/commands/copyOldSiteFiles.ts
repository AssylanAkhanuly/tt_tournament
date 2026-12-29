import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { eq, like, or } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteAlbum, siteNews, sitePhoto } from '../db/schema';
import { writeExact } from '../files/storage';
import { CommandError, flag, type Args, type Out } from './cli';
import { cached, fetchSlowly, type Fetcher } from './importLiveSite';

/* Снимки и файлы старого сайта — в своё хранилище ✳ (29.12.2026, просьба федерации: «мигрировать все файлы и фото со старого
   сайта»; SITE.md «Файлы старого сайта»). Новости и альбомы уже перенесены, но их картинки открывались с ttfrk.kz.

   Запуск: `npm run manage -- copy_old_site_files [--limit 300] [--media <папка public старого сайта>] [--cache <папка>] [--dry-run]`.

   - **Порцией**: за запуск — не больше `--limit` файлов, повтор продолжает: у перенесённого адрес уже свой. Файлов около
     21 тысячи, поэтому запускают до «Осталось: 0».
   - `--media` — копия файлов с хостинга (быстро, сайт не нагружается); чего в ней нет, берётся с сайта с паузой 1,5 с.
   - Имя в хранилище — от адреса на старом сайте, поэтому один файл в двух новостях лежит один раз.
   - Файла на старом сайте нет (404 или страница вместо файла) — адрес остаётся прежним, файл назван в отчёте. */

const OLD = /^https?:\/\/(?:www\.)?ttfrk\.kz\/+/i;
const FILE = /\.[a-z0-9]{2,5}$/i;
const IN_TEXT = /\b(?:src|href)="(https?:\/\/(?:www\.)?ttfrk\.kz\/[^"]+)"/gi;

/** Путь файла на старом сайте; не файл старого сайта — `null`. */
export function oldPath(url: string): string | null {
  if (!OLD.test(url)) return null;
  let p: string;
  try {
    p = decodeURIComponent(url.replace(/&amp;/g, '&').replace(OLD, '').replace(/[?#].*$/, ''));
  } catch {
    return null;
  }
  return FILE.test(p) && !/^https?:/i.test(p) && !p.split('/').some((s) => s === '..' || s === '.') ? p : null;
}

/** Файлы старого сайта в тексте новости. */
export const filesInText = (body: string) => [...new Set([...body.matchAll(IN_TEXT)].map((m) => m[1]).filter((u) => oldPath(u)))];

const mediaUrl = (name: string) => '/media/' + name.split('/').map(encodeURIComponent).join('/');

export async function copyOldSiteFiles(x: Exec, args: Args, out: Out, fetcher: Fetcher = fetchSlowly) {
  const limit = Number(args.limit ?? 300);
  if (!Number.isInteger(limit) || limit < 1) throw new CommandError('--limit — целое число больше нуля.');
  const media = args.media ? path.resolve(args.media) : null;
  if (media && !existsSync(media)) throw new CommandError(`Нет папки ${media}`);
  const get = args.cache ? cached(path.resolve(args.cache), fetcher) : fetcher;

  const old = '%ttfrk.kz/%';
  const news = await x.select({ id: siteNews.id, cover: siteNews.cover, body: siteNews.body }).from(siteNews).where(or(like(siteNews.cover, old), like(siteNews.body, old))).orderBy(siteNews.publishedOn, siteNews.id);
  const albums = await x.select({ id: siteAlbum.id, cover: siteAlbum.cover }).from(siteAlbum).where(like(siteAlbum.cover, old)).orderBy(siteAlbum.id);
  const photos = await x.select({ id: sitePhoto.id, image: sitePhoto.image }).from(sitePhoto).where(like(sitePhoto.image, old)).orderBy(sitePhoto.albumId, sitePhoto.sort);
  const all = new Set([...news.flatMap((n) => [n.cover, ...filesInText(n.body)]), ...albums.map((a) => a.cover), ...photos.map((p) => p.image)].map(oldPath).filter((p) => p !== null));
  out(`Файлов на старом сайте: ${all.size}`);
  if (flag(args, 'dry-run')) return;

  // Чего на старом сайте нет, помнит папка `--cache`: повтор за такими файлами не ходит, и порцию они не занимают.
  const lostFile = args.cache ? path.resolve(args.cache, 'lost.json') : null;
  const lost = new Set<string>(lostFile && existsSync(lostFile) ? (JSON.parse(readFileSync(lostFile, 'utf8')) as string[]) : []);
  const done = new Map<string, string | null>([...lost].map((p) => [p, null]));
  let copied = 0;
  /** Имя файла в хранилище; `null` — на старом сайте его нет; `undefined` — порция кончилась. */
  async function take(url: string, dir: string): Promise<string | null | undefined> {
    const p = oldPath(url);
    if (!p) return null;
    const known = done.get(p);
    if (known !== undefined) return known;
    if (copied >= limit) return undefined;
    const data = await bytes(url, p);
    const name = data && `${dir}/old/${p}`;
    if (data && name) {
      await writeExact(name, data);
      copied += 1;
    } else lost.add(p);
    done.set(p, name);
    return name;
  }
  async function bytes(url: string, p: string): Promise<Uint8Array | null> {
    const local = media && path.join(media, ...p.split('/'));
    if (local && existsSync(local)) return new Uint8Array(readFileSync(local));
    try {
      const r = await get(url.replace(/&amp;/g, '&').replace(/^http:/i, 'https:'));
      const data = new Uint8Array(await r.arrayBuffer());
      const html = /text\/html/.test(r.headers.get('content-type') ?? '') || /^\s*<(!doctype|html)/i.test(new TextDecoder('latin1').decode(data.slice(0, 200)));
      return data.length && !html ? data : null;
    } catch (e) {
      // Защита от роботов (в том числе 403) — остановка всей команды; «нет файла» — только этот файл. Сбой сети — тоже остановка: повтор продолжит.
      if (/ответ 404|ответ 410/.test((e as Error).message)) return null;
      throw e;
    }
  }

  for (const n of news) {
    const cover = await take(n.cover, 'news');
    let body = n.body;
    for (const url of filesInText(n.body)) {
      const name = await take(url, 'news');
      if (name) body = body.split(`"${url}"`).join(`"${mediaUrl(name)}"`);
    }
    if (cover || body !== n.body) await x.update(siteNews).set({ ...(cover ? { cover } : {}), body }).where(eq(siteNews.id, n.id));
    if (copied >= limit) break;
  }
  for (const p of photos) {
    const image = await take(p.image, 'site/gallery');
    if (image === undefined) break;
    if (image) await x.update(sitePhoto).set({ image }).where(eq(sitePhoto.id, p.id));
  }
  for (const a of albums) {
    const cover = await take(a.cover, 'site/gallery');
    if (cover === undefined) break;
    if (cover) await x.update(siteAlbum).set({ cover }).where(eq(siteAlbum.id, a.id));
  }
  if (lostFile) writeFileSync(lostFile, JSON.stringify([...lost]));
  const missing = [...lost].filter((p) => all.has(p));
  out(`Скопировано: ${copied}. Осталось: ${all.size - copied - missing.length}`);
  if (missing.length) out(`Нет на старом сайте (${missing.length}): ${missing.slice(0, 20).join(', ')}${missing.length > 20 ? '…' : ''}`);
}
