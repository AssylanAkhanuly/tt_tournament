import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { siteAlbum, siteNews, sitePhoto } from '../db/schema';
import { read } from '../files/storage';
import { withTestDatabase } from '../testing/db';
import { copyOldSiteFiles, filesInText, oldPath } from './copyOldSiteFiles';
import type { Fetcher } from './importLiveSite';

/* Файлы старого сайта ✳ (29.12.2026, copyOldSiteFiles.ts): сеть подменена. */

withTestDatabase(['users_user', 'site_news', 'site_album', 'site_photo']);

const O = 'https://ttfrk.kz';
const asked: string[] = [];
const get: Fetcher = async (url) => {
  asked.push(url);
  if (url.endsWith('/net.jpg')) throw new Error(`${url}: ответ 404`);
  return new Response('файл ' + url.slice(O.length), { headers: { 'content-type': 'image/jpeg' } });
};

describe('copy_old_site_files', () => {
  it('knows a file from a page and never leaves the folder', () => {
    expect([`${O}/images/a.JPG`, 'http://www.ttfrk.kz/files/b.pdf?x=1', `${O}/ru/rules`, `${O}/images/%2e%2e/x.jpg`, 'https://other.kz/a.jpg', `${O}/http://www.olympic.kz/a.jpg`].map(oldPath))
      .toEqual(['images/a.JPG', 'files/b.pdf', null, null, null, null]);
    expect(filesInText(`<img src="${O}/a.jpg"><a href="${O}/ru/news">x</a><img src="${O}/a.jpg">`)).toEqual([`${O}/a.jpg`]);
  });

  it('copies in portions, rewrites addresses, keeps the address of a lost file', async () => {
    asked.length = 0;
    const [id, albumId] = [randomUUID(), randomUUID()];
    await db().insert(siteNews).values({ id, slug: 'n', title: 'Н', body: `<img src="${O}/images/b.jpg"><img src="${O}/images/net.jpg">`, cover: `${O}/images/a.jpg`, publishedOn: '2017-02-01' });
    await db().insert(siteAlbum).values({ id: albumId, slug: 'a', title: 'А', eventOn: '2017-02-01', cover: `${O}/files/1.jpg` });
    await db().insert(sitePhoto).values({ id: randomUUID(), albumId, image: `${O}/files/1.jpg` });
    const log: string[] = [];
    await copyOldSiteFiles(db(), { limit: '1' }, (l) => log.push(l), get);
    expect(log.join()).toContain('Скопировано: 1. Осталось: 3');
    await copyOldSiteFiles(db(), {}, (l) => log.push(l), get);
    const [n] = await db().select().from(siteNews).where(eq(siteNews.id, id));
    expect(n.cover).toBe('news/old/images/a.jpg');
    expect(n.body).toBe(`<img src="/media/news/old/images/b.jpg"><img src="${O}/images/net.jpg">`);
    expect(new TextDecoder().decode((await read(n.cover))!)).toBe('файл /images/a.jpg');
    expect((await db().select().from(siteAlbum))[0].cover).toBe('site/gallery/old/files/1.jpg');
    expect((await db().select().from(sitePhoto))[0].image).toBe('site/gallery/old/files/1.jpg');
    // Общий файл альбома и фото скачан один раз.
    expect(asked.filter((u) => u.endsWith('/1.jpg'))).toHaveLength(1);
    expect(log.join()).toContain('Нет на старом сайте (1): images/net.jpg');
  });
});
