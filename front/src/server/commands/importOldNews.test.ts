import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { asc } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { siteNews } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { importOldNews, oldNewsOf, parseMysqlInserts } from './importOldNews';

/* Перенос новостей старого сайта ✳ (30.11.2026, importOldNews.ts). Дамп — в том виде, в каком его выгружает
   Adminer старого сайта: табуляции между значениями, экранирование MySQL. */

withTestDatabase(['users_user', 'site_news']);

const DUMP = `DROP TABLE IF EXISTS \`news\`;
INSERT INTO \`news\` (\`id\`, \`name_ru\`, \`name_kz\`, \`name_en\`, \`desc_ru\`, \`desc_kz\`, \`desc_en\`, \`slug\`, \`picture\`, \`published\`, \`created_at\`, \`updated_at\`) VALUES
(1,\t'Кубок \\'Алматы\\'',\tNULL,\tNULL,\t'<p>Текст<br>\\r\\nс <img src=\\"/images/a.jpg\\"><script>x()</script></p>',\tNULL,\tNULL,\t'kubok-almaty',\t'/images/1486.jpg',\t1,\t'2017-02-08 10:19:23',\tNULL),
(2,\tNULL,\t'Қазақша жаңалық',\tNULL,\tNULL,\t'<p>Мәтін; (с запятой, и скобкой)</p>',\tNULL,\t'kazaksha',\t'/assets/img/news/no-image.jpg',\t0,\t'2020-05-01 00:00:00',\tNULL),
(3,\tNULL,\tNULL,\tNULL,\tNULL,\tNULL,\tNULL,\t'empty',\tNULL,\t1,\tNULL,\tNULL);

INSERT INTO \`sections\` (\`id\`) VALUES (1);
`;

describe('parseMysqlInserts', () => {
  it('reads tuples with escapes, NULLs and numbers of one table only', () => {
    const rows = parseMysqlInserts(DUMP, 'news');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ id: 1, name_ru: "Кубок 'Алматы'", name_kz: null, published: 1, slug: 'kubok-almaty' });
    expect(rows[0].desc_ru).toBe('<p>Текст<br>\r\nс <img src="/images/a.jpg"><script>x()</script></p>');
    expect(rows[1].desc_kz).toBe('<p>Мәтін; (с запятой, и скобкой)</p>');
  });
});

describe('oldNewsOf', () => {
  it('takes the first filled language, cleans the body and drops the placeholder cover', () => {
    const [ru, kz, none] = parseMysqlInserts(DUMP, 'news').map((r) => oldNewsOf(r, 'https://ttfrk.kz'));
    expect(ru).toMatchObject({ sourceId: 1, lang: 'ru', title: "Кубок 'Алматы'", picture: '/images/1486.jpg', publishedOn: '2017-02-08', isPublished: true });
    expect(ru!.body).toBe('<p>Текст<br>\nс <img src="https://ttfrk.kz/images/a.jpg" alt="" loading="lazy"></p>');
    expect(kz).toMatchObject({ lang: 'kz', title: 'Қазақша жаңалық', picture: '', isPublished: false });
    expect(none).toBeNull();
  });
});

describe('import_old_news', () => {
  it('loads news and a second run updates instead of duplicating', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'old-news-'));
    const file = path.join(dir, 'dump.sql');
    writeFileSync(file, DUMP);
    const lines: string[] = [];
    await importOldNews(db(), {}, [file], (l) => lines.push(l));
    await importOldNews(db(), {}, [file], (l) => lines.push(l));
    const rows = await db().select().from(siteNews).orderBy(asc(siteNews.sourceId));
    expect(rows.map((r) => [r.slug, r.lang, r.isPublished, r.cover])).toEqual([
      ['kubok-almaty', 'ru', true, 'https://ttfrk.kz/images/1486.jpg'],
      ['kazaksha', 'kz', false, ''],
    ]);
    expect(lines.at(-1)).toBe('Перенесено: 2 (из них было раньше: 2); обложек скопировано в хранилище: 0');
  });
});
