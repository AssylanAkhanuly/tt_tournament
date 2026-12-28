import { asc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { siteDocument, siteNews } from '../db/schema';
import { read } from '../files/storage';
import { withTestDatabase } from '../testing/db';
import { importLiveSite, isChallenge, newsLinks, newsOfPage, type Fetcher } from './importLiveSite';

/* Перенос с живого старого сайта ✳ (28.12.2026, importLiveSite.ts): сеть подменена страницами в разметке ttfrk.kz. */

withTestDatabase(['users_user', 'site_news', 'site_document']);

const O = 'https://ttfrk.kz';
const page = (title: string, date: string, body: string) => `<div class="image"><img src="/logo.png"></div><div class="single-new-inner inner-page">
  <h3>${title}</h3><div class="date"> ${date} </div><div class="image"><img src="/images/9.jpeg"></div>
  <div class="content"><div>${body}</div></div></div><div class="comments"><script>x()</script></div>`;
const PAGES: Record<string, string> = {
  '/ru/news?page=1': '<a href="/ru/news/novaya-12">a</a><a href="/ru/news/novaya-12">b</a><a href="/ru/news/staraya-10">c</a>',
  '/ru/news?page=2': '<a href="/ru/news/staraya-9">c</a>',
  '/kz/news?page=1': '<a href="/kz/news/zhana-11">a</a>',
  '/kz/news?page=2': '',
  '/ru/news/novaya-12': page('Кубок &laquo;Алматы&raquo;', '27.12.2026', '<p>Текст <img src="/images/a.jpg"></p>'),
  '/kz/news/zhana-11': page('Жаңалық', '26.12.2026', '<p>Мәтін</p>'),
  '/ru/rules': '<a href="/files/b.pdf">Правила 2026</a><a href="/files/a.pdf">Мониторинг 2026</a>',
  '/files/a.pdf': 'pdf-a',
  '/files/b.pdf': 'pdf-b',
};
const get: Fetcher = async (url) => new Response(PAGES[url.slice(O.length)] ?? '', { headers: { 'Last-Modified': 'Fri, 10 Jul 2026 08:00:00 GMT' } });

describe('pages of the old site', () => {
  it('reads links once and the article without the comments block', () => {
    expect(newsLinks(PAGES['/ru/news?page=1'])).toEqual([{ id: 12, slug: 'novaya-12' }, { id: 10, slug: 'staraya-10' }]);
    const n = newsOfPage(PAGES['/ru/news/novaya-12'], { id: 12, slug: 'novaya-12' }, 'ru', O)!;
    expect(n).toMatchObject({ title: 'Кубок «Алматы»', publishedOn: '2026-12-27', picture: '/images/9.jpeg', lang: 'ru', isPublished: true });
    expect(n.body).toContain('https://ttfrk.kz/images/a.jpg');
    expect(n.body).not.toContain('x()');
    expect(newsOfPage(PAGES['/kz/news/zhana-11'], { id: 11, slug: 'zhana-11' }, 'kz', O)).toMatchObject({ title: 'Жаңалық', lang: 'kz', body: '<div><p>Мәтін</p></div>' });
    expect(newsOfPage('<h3>Ошибка</h3>', { id: 1, slug: 'x-1' }, 'ru', O)).toBeNull();
  });
});

describe('import_live_site', () => {
  it('recognises the robot check and writes nothing when an article cannot be read', async () => {
    expect(isChallenge('<script>(function(){ setTimeout(function(){ window.location.reload(); }, 5000);')).toBe(true);
    expect(isChallenge(PAGES['/ru/news/novaya-12'])).toBe(false);
    await db().insert(siteNews).values({ id: randomUUID(), slug: 'staraya-10', title: 'Старая', lead: '', body: '', cover: '', lang: 'ru', publishedOn: '2026-07-20', isPublished: true, authorId: null, authorName: '', source: 'ttfrk', sourceId: 10 });
    await expect(importLiveSite(db(), {}, () => {}, async (url) => (url.includes('novaya-12') ? new Response('<p>') : get(url)))).rejects.toThrow('novaya-12');
    expect(await db().select().from(siteNews)).toHaveLength(1);
  });

  it('adds only newer news and mirrors the documents; a second run adds nothing', async () => {
    const news = { lead: '', body: '', cover: '', lang: 'ru', publishedOn: '2026-07-20', isPublished: true, authorId: null, authorName: '', source: 'ttfrk' };
    await db().insert(siteNews).values({ ...news, id: randomUUID(), slug: 'staraya-10', title: 'Старая', sourceId: 10 });
    await db().insert(siteDocument).values({ id: randomUUID(), title: 'Мониторинг 2025', category: 'antidoping', year: 2025, publishedOn: '2025-01-01', file: `${O}/files/old.pdf`, fileName: 'old.pdf', fileSize: 0, isPublished: true, source: 'ttfrk', sourceId: 5 });
    await importLiveSite(db(), {}, () => {}, get);
    const lines: string[] = [];
    await importLiveSite(db(), {}, (l) => lines.push(l), get);
    expect((await db().select().from(siteNews).orderBy(asc(siteNews.sourceId))).map((n) => [n.sourceId, n.lang])).toEqual([[10, 'ru'], [11, 'kz'], [12, 'ru']]);
    const docs = await db().select().from(siteDocument).where(eq(siteDocument.isPublished, true)).orderBy(asc(siteDocument.sort));
    expect(docs.map((d) => d.title)).toEqual(['Правила 2026', 'Мониторинг 2026']);
    expect(docs.map((d) => [d.year, d.publishedOn])).toEqual([[2026, '2026-07-10'], [2026, '2026-07-10']]);
    expect(new TextDecoder().decode((await read(docs[0].file))!)).toBe('pdf-b');
    expect(lines).toContain('Новостей добавлено: 0');
    expect(lines).toContain('Документов перенесено: 2 (новых 0), файлов скопировано: 0');
  });
});
