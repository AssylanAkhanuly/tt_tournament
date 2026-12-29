import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { and, eq, ne, notInArray, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteDocument, siteNews } from '../db/schema';
import { save } from '../files/storage';
import { decodeEntities } from '../site/html';
import { CommandError, flag, type Args, type Out } from './cli';
import { oldNewsOf, type OldNews } from './importOldNews';
import { oldDocumentsOf } from './importOldSiteMedia';

/* Перенос с живого старого сайта ✳ (28.12.2026, просьба владельца продукта: «перенести все новости и документы»;
   SITE.md «Перенос с живого сайта»). Дамп старого сайта кончается 21.07.2026, а сайт ведут до сих пор: команда добирает то,
   чего в дампе нет, прямо со страниц ttfrk.kz.

   Запуск: `npm run manage -- import_live_site [--origin https://ttfrk.kz] [--cache <папка>] [--dry-run]`.

   - **Новости** — с номером больше последнего перенесённого (номер стоит в конце адреса). Язык — список, в котором новость
     стоит: русский, иначе казахский. Черновиков на живом сайте не видно, поэтому всё перенесённое опубликовано. Уже
     заведённая новость не меняется: правки, сделанные в платформе, целы.
   - **Документы** — список страницы «Документы», в её порядке. Файл копируется в наше хранилище; документ, чей файл уже наш,
     своё сохраняет. Перенесённый раньше документ, которого на странице больше нет, уходит в черновики, а не удаляется.
   - Всё скачивается до первой записи, и не разобранная страница останавливает команду: пропущенная новость больше не
     попала бы в перенос — номера идут от последнего перенесённого.
   - Старый сайт защищён от роботов: страницы берутся по одной с паузой, а на странице защиты команда останавливается —
     обходить её нельзя. `--cache` складывает скачанное в папку: повтор и перенос в другую базу сайт не нагружают. */

const SOURCE = 'ttfrk';
/** Пауза между страницами старого сайта (наше значение: при шести разом защита сработала после двух прогонов). */
const PAUSE_MS = 1500;

export type Fetcher = (url: string) => Promise<Response>;

/** Страница защиты от роботов вместо содержимого: ответ 200, сама себя перезагружает. */
export const isChallenge = (html: string) => /setTimeout\(function\(\)\s*\{\s*window\.location\.reload\(\)/.test(html);

export const fetchSlowly: Fetcher = async (url) => {
  await new Promise((done) => setTimeout(done, PAUSE_MS));
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`ответ ${r.status}`);
      if (/text\/html/.test(r.headers.get('content-type') ?? '') && isChallenge(await r.clone().text())) throw new CommandError(`${url}: старый сайт включил защиту от роботов, повторите позже`);
      return r;
    } catch (e) {
      if (e instanceof CommandError) throw e;
      if (attempt === 3) throw new CommandError(`${url}: ${(e as Error).message}`);
    }
  }
};

/** Скачанное — в папку и из неё: содержимое и дата файла. */
export function cached(dir: string, get: Fetcher): Fetcher {
  mkdirSync(dir, { recursive: true });
  return async (url) => {
    const file = path.join(dir, createHash('sha1').update(url).digest('hex'));
    if (!existsSync(file + '.json')) {
      const r = await get(url);
      writeFileSync(file, new Uint8Array(await r.arrayBuffer()));
      writeFileSync(file + '.json', JSON.stringify({ url, 'last-modified': r.headers.get('last-modified') ?? '' }));
    }
    return new Response(new Uint8Array(readFileSync(file)), { headers: { 'last-modified': JSON.parse(readFileSync(file + '.json', 'utf8'))['last-modified'] } });
  };
}

async function oneByOne<T, R>(items: T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (const item of items) out.push(await run(item));
  return out;
}

/** Адреса новостей на странице списка: номер — в конце адреса. */
export function newsLinks(html: string): { id: number; slug: string }[] {
  const found = new Map<number, string>();
  for (const m of html.matchAll(/href="[^"]*\/(?:ru|kz)\/news\/([a-z0-9_-]+-(\d+))"/gi)) found.set(Number(m[2]), m[1]);
  return [...found].map(([id, slug]) => ({ id, slug }));
}

const between = (html: string, open: RegExp, close: string) => {
  const m = open.exec(html);
  if (!m) return null;
  const from = m.index + m[0].length;
  const to = html.indexOf(close, from);
  return to < 0 ? null : html.slice(from, to);
};

/** Страница новости старого сайта → новость; разметка не та — `null`. */
export function newsOfPage(html: string, link: { id: number; slug: string }, lang: 'ru' | 'kz', origin: string): OldNews | null {
  const at = html.indexOf('single-new-inner');
  if (at < 0) return null;
  const page = html.slice(at);
  const title = decodeEntities((between(page, /<h3[^>]*>/i, '</h3>') ?? '').replace(/<[^>]*>/g, '')).trim();
  const date = /<div class="date">\s*(\d{2})\.(\d{2})\.(\d{4})/.exec(page);
  // Текст кончается перед блоком комментариев: внутри него бывают свои `div`.
  const body = between(page, /<div class="content">/i, '<div class="comments">')?.replace(/(\s*<\/div>)+\s*$/i, '');
  if (!title || !date || body === undefined) return null;
  const head = page.slice(0, page.search(/<div class="content">/i));
  const picture = /<div class="image">\s*<img[^>]*\bsrc="([^"]*)"/i.exec(head)?.[1] ?? '';
  return oldNewsOf({
    id: link.id, slug: link.slug, name_ru: null, name_kz: null, name_en: null, desc_ru: null, desc_kz: null, desc_en: null,
    [`name_${lang}`]: title, [`desc_${lang}`]: body, picture: picture.replace(origin, ''),
    created_at: `${date[3]}-${date[2]}-${date[1]}`, published: 1,
  }, origin);
}

/** Новые новости языка: страницы списка, пока на них есть номера больше `after`. */
async function freshLinks(get: Fetcher, origin: string, lang: 'ru' | 'kz', after: number) {
  const out = new Map<number, string>();
  for (let page = 1; ; page++) {
    const fresh = newsLinks(await (await get(`${origin}/${lang}/news?page=${page}`)).text()).filter((l) => l.id > after && !out.has(l.id));
    if (!fresh.length) return out;
    for (const l of fresh) out.set(l.id, l.slug);
  }
}

export async function importLiveSite(x: Exec, args: Args, out: Out, fetcher: Fetcher = fetchSlowly) {
  const get = args.cache ? cached(path.resolve(args.cache), fetcher) : fetcher;
  const origin = (args.origin ?? 'https://ttfrk.kz').replace(/\/+$/, '');

  // ── Скачать.
  const [{ last }] = await x.select({ last: sql<number>`coalesce(max(${siteNews.sourceId}), 0)::int` }).from(siteNews).where(eq(siteNews.source, SOURCE));
  if (!last) throw new CommandError('Сначала перенесите дамп: import_old_news <dump.sql>');
  const ru = await freshLinks(get, origin, 'ru', last);
  const kz = await freshLinks(get, origin, 'kz', last);
  const links = [...new Map([...kz, ...ru])].map(([id, slug]) => ({ id, slug })).sort((a, b) => a.id - b.id);
  const broken: string[] = [];
  const news = (await oneByOne(links, async (link) => {
    const lang = ru.has(link.id) ? 'ru' : 'kz';
    const n = newsOfPage(await (await get(`${origin}/${lang}/news/${link.slug}`)).text(), link, lang, origin);
    if (!n) broken.push(link.slug);
    return n;
  })).filter((n): n is OldNews => !!n);
  out(`Новости: после ${last} на сайте ${links.length} (ru ${news.filter((n) => n.lang === 'ru').length}, kz ${news.filter((n) => n.lang === 'kz').length})`);
  if (broken.length) throw new CommandError(`Не разобраны, перенос остановлен: ${broken.join(', ')}`);

  const rules = await (await get(`${origin}/ru/rules`)).text();
  const { documents } = oldDocumentsOf(rules, null, origin);
  if (!documents.length) throw new CommandError('На странице «Документы» старого сайта нет ни одного файла.');
  out(`Документы: на странице ${documents.length}`);
  if (flag(args, 'dry-run')) return;

  const stored = new Map((await x.select({ id: siteDocument.sourceId, file: siteDocument.file }).from(siteDocument).where(eq(siteDocument.source, SOURCE))).map((d) => [d.id, d.file]));
  const isOurs = (file: string | undefined) => !!file && !/^https?:/i.test(file);
  const files = new Map<number, Uint8Array>();
  const uploaded = new Map<number, string>();
  await oneByOne(documents.filter((d) => !isOurs(stored.get(d.sourceId))), async (d) => {
    const r = await get(d.file);
    // Дата документа: отметка в имени файла, а где её нет — когда файл положили на старый сайт.
    const at = Date.parse(r.headers.get('last-modified') ?? '');
    if (!/^\d{10}\./.test(d.fileName) && at) uploaded.set(d.sourceId, new Date(at).toISOString().slice(0, 10));
    const data = new Uint8Array(await r.arrayBuffer());
    if (!data.length) throw new CommandError(`${d.file}: пустой файл`);
    files.set(d.sourceId, data);
  });

  // ── Записать новости.
  const own = new Set((await x.select({ slug: siteNews.slug }).from(siteNews)).map((r) => r.slug));
  let added = 0;
  for (const n of news) {
    const slug = own.has(n.slug) ? `${n.slug}-ttfrk` : n.slug;
    own.add(slug);
    const rows = await x.insert(siteNews).values({
      id: randomUUID(), slug, title: n.title, lead: '', body: n.body, cover: n.picture ? new URL(n.picture, origin).href : '', lang: n.lang,
      publishedOn: n.publishedOn, isPublished: true, authorId: null, authorName: '', source: SOURCE, sourceId: n.sourceId,
    }).onConflictDoNothing().returning({ id: siteNews.id });
    added += rows.length;
  }
  out(`Новостей добавлено: ${added}`);

  // ── Записать документы: порядок — как на странице, свои документы платформы — после них.
  const live = documents.map((d) => d.sourceId);
  await x.update(siteDocument).set({ sort: sql`${siteDocument.sort} + ${documents.length}` }).where(sql`not (${siteDocument.source} = ${SOURCE} and ${siteDocument.sourceId} in (${sql.join(live.map((id) => sql`${id}`), sql`, `)}))`);
  for (const [i, d] of documents.entries()) {
    const day = uploaded.get(d.sourceId);
    const publishedOn = day ?? d.publishedOn;
    const year = day && !/\b(19|20)\d\d\b/.test(d.title) ? Number(day.slice(0, 4)) : d.year;
    const data = files.get(d.sourceId);
    const file = data ? { file: await save('site/documents', d.fileName, data), fileName: d.fileName, fileSize: data.length } : {};
    const known = stored.has(d.sourceId);
    if (known) await x.update(siteDocument).set({ ...file, title: d.title, sort: i + 1, isPublished: true, updatedAt: sql`now()` }).where(and(eq(siteDocument.source, SOURCE), eq(siteDocument.sourceId, d.sourceId)));
    else await x.insert(siteDocument).values({ id: randomUUID(), title: d.title, category: d.category, year, publishedOn, file: d.file, fileName: d.fileName, fileSize: 0, ...file, sort: i + 1, isPublished: true, source: SOURCE, sourceId: d.sourceId });
  }
  const gone = await x.update(siteDocument).set({ isPublished: false, updatedAt: sql`now()` })
    .where(and(eq(siteDocument.source, SOURCE), ne(siteDocument.isPublished, false), notInArray(siteDocument.sourceId, live))).returning({ title: siteDocument.title });
  out(`Документов перенесено: ${documents.length} (новых ${live.filter((id) => !stored.has(id)).length}), файлов скопировано: ${files.size}`);
  if (gone.length) out(`В черновики — на старом сайте их больше нет: ${gone.map((g) => g.title).join('; ')}`);
}
