import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import type { Exec } from '../db/client';
import { siteNews } from '../db/schema';
import { save } from '../files/storage';
import { sanitizeHtml } from '../site/html';
import { slugify } from '../site/news';
import { CommandError, flag, type Args, type Out } from './cli';

/* Перенос новостей старого сайта ✳ (30.11.2026, «ТЗ новый сайт» §13 «Перенос данных со старого сайта»;
   SITE.md «Перенос со старого сайта»). Источник — дамп базы старого сайта ttfrk.kz (Laravel, MariaDB;
   локальная копия — `C:\apps\ttfrk_kz\docker\initdb\dump.sql`), таблица `news`:
   `name_ru|kz|en` — заголовок, `desc_ru|kz|en` — текст HTML, `slug`, `picture` — обложка (`/images/…`),
   `published`, `created_at`.

   Запуск: `npm run manage -- import_old_news <dump.sql> [--origin https://ttfrk.kz] [--media <папка public
   старого сайта>] [--dry-run]`.

   - Новость старого сайта написана на одном языке: заполнен либо русский, либо казахский столбец. Берётся
     первый заполненный (ru → kz → en), язык записывается в `lang`.
   - Текст очищается так же, как набранный в платформе (`sanitizeHtml`); относительные адреса картинок и
     ссылок старого сайта становятся абсолютными от `--origin`: файлы пока живут там.
   - Обложка: с `--media` файл ищется в этой папке и кладётся в наше хранилище (`news/…`); без неё или без
     файла — остаётся адресом старого сайта. Заглушка старого сайта (`no-image.jpg`) обложкой не считается.
   - Дата публикации — `created_at` (у старого сайта отдельной даты нет). Опубликована — как была там.
   - Повторный перенос обновляет перенесённое (ключ — `source = 'ttfrk'` и `news.id`), а не дублирует; правка,
     сделанная в платформе после переноса, при этом перезаписывается. */

export type SqlValue = string | number | null;

/** Строки `INSERT INTO \`table\` (…) VALUES (…), (…);` дампа MySQL — объектами по именам колонок. */
export function parseMysqlInserts(dump: string, table: string): Record<string, SqlValue>[] {
  const out: Record<string, SqlValue>[] = [];
  const head = `INSERT INTO \`${table}\``;
  let at = dump.indexOf(head);
  while (at >= 0) {
    let i = at + head.length;
    const colsOpen = dump.indexOf('(', i);
    const colsClose = dump.indexOf(')', colsOpen);
    const columns = dump.slice(colsOpen + 1, colsClose).split(',').map((c) => c.trim().replace(/^`|`$/g, ''));
    i = dump.indexOf('VALUES', colsClose) + 'VALUES'.length;
    // Кортежи до `;` вне строки.
    for (;;) {
      while (/\s|,/.test(dump[i])) i++;
      if (dump[i] === ';' || i >= dump.length) break;
      if (dump[i] !== '(') throw new Error(`Дамп: ожидалась «(» на позиции ${i}`);
      i++;
      const row: SqlValue[] = [];
      for (;;) {
        while (/\s/.test(dump[i])) i++;
        if (dump[i] === "'") {
          i++;
          let s = '';
          for (;;) {
            const c = dump[i];
            if (c === undefined) throw new Error('Дамп: строка не закрыта');
            if (c === '\\') {
              const n = dump[i + 1];
              s += n === 'n' ? '\n' : n === 'r' ? '\r' : n === 't' ? '\t' : n === '0' ? '\0' : n === 'Z' ? '\x1a' : n === 'b' ? '\b' : n;
              i += 2;
            } else if (c === "'" && dump[i + 1] === "'") {
              s += "'";
              i += 2;
            } else if (c === "'") {
              i++;
              break;
            } else {
              s += c;
              i++;
            }
          }
          row.push(s);
        } else {
          let j = i;
          while (j < dump.length && dump[j] !== ',' && dump[j] !== ')') j++;
          const raw = dump.slice(i, j).trim();
          row.push(raw.toUpperCase() === 'NULL' ? null : Number.isNaN(Number(raw)) ? raw : Number(raw));
          i = j;
        }
        while (/\s/.test(dump[i])) i++;
        if (dump[i] === ',') { i++; continue; }
        if (dump[i] === ')') { i++; break; }
        throw new Error(`Дамп: ожидалась «,» или «)» на позиции ${i}`);
      }
      out.push(Object.fromEntries(columns.map((c, k) => [c, row[k] ?? null])));
    }
    at = dump.indexOf(head, i);
  }
  return out;
}

export type OldNews = {
  sourceId: number;
  slug: string;
  title: string;
  lang: 'ru' | 'kz' | 'en';
  body: string;
  /** Путь обложки на старом сайте (`/images/x.jpg`) или пусто. */
  picture: string;
  publishedOn: string;
  isPublished: boolean;
};

const PLACEHOLDER = /no-image/i;
const str = (v: SqlValue) => (v === null ? '' : String(v)).trim();

/** Строка таблицы `news` старого сайта → новость; без заголовка на всех языках — `null`. */
export function oldNewsOf(row: Record<string, SqlValue>, origin: string): OldNews | null {
  const lang = (['ru', 'kz', 'en'] as const).find((l) => str(row[`name_${l}`]));
  if (!lang) return null;
  const created = str(row.created_at) || str(row.updated_at);
  const day = /^\d{4}-\d{2}-\d{2}/.test(created) && !created.startsWith('0000') ? created.slice(0, 10) : '2017-01-01';
  const slug = str(row.slug).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-|-$/g, '').slice(0, 200);
  const title = str(row[`name_${lang}`]).replace(/\s+/g, ' ').slice(0, 300);
  const picture = str(row.picture);
  return {
    sourceId: Number(row.id),
    slug: slug || slugify(title),
    title,
    lang,
    body: sanitizeHtml(str(row[`desc_${lang}`]), { origin }),
    picture: picture && !PLACEHOLDER.test(picture) ? picture : '',
    publishedOn: day,
    isPublished: Number(row.published) === 1,
  };
}

const SOURCE = 'ttfrk';
const CHUNK = 200;

export async function importOldNews(x: Exec, args: Args, files: string[], out: Out) {
  const file = files[0];
  if (!file || !existsSync(file)) throw new CommandError('Укажите файл дампа: import_old_news <dump.sql>');
  const origin = (args.origin ?? 'https://ttfrk.kz').replace(/\/+$/, '');
  const media = args.media ? path.resolve(args.media) : null;
  if (media && !existsSync(media)) throw new CommandError(`Нет папки ${media}`);
  const rows = parseMysqlInserts(readFileSync(file, 'utf8'), 'news');
  const news = rows.map((r) => oldNewsOf(r, origin)).filter((n): n is OldNews => !!n);
  out(`В дампе новостей: ${rows.length}, с заголовком: ${news.length} (ru ${news.filter((n) => n.lang === 'ru').length}, kz ${news.filter((n) => n.lang === 'kz').length}, en ${news.filter((n) => n.lang === 'en').length}), опубликованных: ${news.filter((n) => n.isPublished).length}`);
  if (flag(args, 'dry-run')) return;

  // Адрес занят новостью платформы — перенесённая получает `-ttfrk`.
  const own = new Set((await x.select({ slug: siteNews.slug }).from(siteNews).where(ne(siteNews.source, SOURCE))).map((r) => r.slug));
  const seen = new Set<string>();
  let copied = 0;
  const values = [];
  for (const n of news) {
    let slug = own.has(n.slug) ? `${n.slug}-ttfrk` : n.slug;
    while (seen.has(slug)) slug = `${slug}-${n.sourceId}`;
    seen.add(slug);
    let cover = n.picture ? origin + (n.picture.startsWith('/') ? '' : '/') + n.picture : '';
    if (media && n.picture) {
      const local = path.join(media, ...n.picture.split('/').filter(Boolean));
      if (existsSync(local)) {
        cover = await save('news', path.basename(local), new Uint8Array(readFileSync(local)));
        copied++;
      }
    }
    values.push({
      id: randomUUID(), slug, title: n.title, lead: '', body: n.body, cover, lang: n.lang, publishedOn: n.publishedOn, isPublished: n.isPublished,
      authorId: null, authorName: '', source: SOURCE, sourceId: n.sourceId,
    });
  }
  // Перенесённые прежним запуском держат свои адреса: освобождаем их, чтобы адреса можно было переставить.
  const again = await x.select({ id: siteNews.sourceId }).from(siteNews).where(and(eq(siteNews.source, SOURCE), inArray(siteNews.sourceId, news.map((n) => n.sourceId).concat([-1]))));
  if (again.length) {
    await x.update(siteNews).set({ slug: sql`'tmp-' || ${siteNews.id}::text` })
      .where(and(eq(siteNews.source, SOURCE), inArray(siteNews.sourceId, again.map((r) => r.id!))));
  }
  for (let k = 0; k < values.length; k += CHUNK) {
    await x.insert(siteNews).values(values.slice(k, k + CHUNK)).onConflictDoUpdate({
      target: [siteNews.source, siteNews.sourceId],
      targetWhere: sql`source <> ''`,
      set: {
        slug: sql`excluded.slug`, title: sql`excluded.title`, body: sql`excluded.body`, cover: sql`excluded.cover`, lang: sql`excluded.lang`,
        publishedOn: sql`excluded.published_on`, isPublished: sql`excluded.is_published`, updatedAt: sql`now()`,
      },
    });
  }
  out(`Перенесено: ${values.length} (из них было раньше: ${again.length}); обложек скопировано в хранилище: ${copied}`);
}
