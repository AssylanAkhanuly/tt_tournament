import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { asc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { siteAlbum, siteDocument, sitePhoto } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { parseMysqlInserts } from './importOldNews';
import { absoluteUrl, categoryOf, importOldSiteMedia, oldAlbumsOf, oldDocumentsOf, sourceIdOf } from './importOldSiteMedia';

/* Перенос галереи и документов старого сайта ✳ (03.12.2026, importOldSiteMedia.ts). Дамп — в виде Adminer старого
   сайта: табуляции между значениями, экранирование MySQL. */

withTestDatabase(['users_user', 'site_album', 'site_photo', 'site_document', 'site_document_version']);

const SECTIONS = `INSERT INTO \`sections\` (\`id\`, \`parent_id\`, \`type\`, \`name_ru\`, \`name_kz\`, \`name_en\`, \`desc_ru\`, \`desc_kz\`, \`desc_en\`, \`slug\`, \`picture\`, \`published\`, \`created_at\`, \`updated_at\`) VALUES
(4,\tNULL,\t'Page',\t'Федерация',\t'Федерация',\tNULL,\tNULL,\tNULL,\tNULL,\t'federation',\tNULL,\t1,\t'2017-02-03 12:36:01',\tNULL),
(10,\tNULL,\t'Page',\t'Галерея',\t'Галерея',\tNULL,\tNULL,\tNULL,\tNULL,\t'gallery',\tNULL,\t1,\t'2017-02-03 12:37:56',\tNULL),
(11,\t4,\t'Page',\t'Документы',\t'Құжаттар',\tNULL,\t'<ol>\\r\\n<li><a href=\\"/files/1593667893.pdf\\" target=\\"_blank\\">Правила по виду спорта &laquo;Настольный теннис&raquo;</a></li>\\r\\n<li><a href=\\"/files/antidoping-list2026.pdf\\">Запрещённый список 2026</a></li>\\r\\n<li><a href=\\"/files/1593667893.pdf\\">Повтор</a></li>\\r\\n<li><a href=\\"http://ttfrk.kz/files/x.docx\\"></a><a href=\\"/news/abc\\">Новость</a></li>\\r\\n</ol>',\t'<a href=\\"/files/kz.pdf\\">Ережелер</a>',\tNULL,\t'rules',\tNULL,\t1,\t'2017-02-03 12:38:06',\t'2025-11-18 14:53:23'),
(48,\t10,\t'Page',\t'Чемпионат РК',\t'Чемпионат РК',\tNULL,\tNULL,\tNULL,\tNULL,\t'chempionat-rk',\tNULL,\t1,\t'2017-02-10 02:20:45',\tNULL),
(49,\t10,\t'Page',\t'Пустой',\t'Пустой',\tNULL,\tNULL,\tNULL,\tNULL,\t'empty',\tNULL,\t1,\t'2017-02-10 02:21:03',\tNULL),
(50,\t10,\t'Page',\t'Скрытый',\t'Скрытый',\tNULL,\tNULL,\tNULL,\tNULL,\t'hidden',\tNULL,\t0,\t'2017-02-10 02:21:03',\tNULL);
`;

const FILES = (extra = '') => `INSERT INTO \`files\` (\`id\`, \`path\`, \`name_ru\`, \`name_kz\`, \`name_en\`, \`parent_id\`, \`created_at\`, \`updated_at\`) VALUES
(301,\t'/files/b.jpg',\t'Финал',\tNULL,\tNULL,\t48,\t'2017-03-02 10:00:00',\tNULL),
(300,\t'/files/a.JPG',\t'изображение галереи',\tNULL,\tNULL,\t48,\t'2017-03-01 10:00:00',\tNULL),
(302,\t'/files/скан.jpg',\t'фотогалерея',\tNULL,\tNULL,\t50,\t'2017-03-01 10:00:00',\tNULL)${extra};
`;

const dump = (extra = '') => SECTIONS + FILES(extra);

describe('mapping', () => {
  it('albums: published direct children with photos, cover is the first photo, generic captions dropped', () => {
    const scan = oldAlbumsOf(parseMysqlInserts(dump(), 'sections'), parseMysqlInserts(dump(), 'files'), 'https://ttfrk.kz');
    expect({ total: scan.total, unpublished: scan.unpublished, empty: scan.empty }).toEqual({ total: 3, unpublished: 1, empty: 1 });
    expect(scan.albums).toEqual([{
      sourceId: 48, slug: 'chempionat-rk', title: 'Чемпионат РК', description: '', eventOn: '2017-03-01',
      photos: [
        { sourceId: 300, image: 'https://ttfrk.kz/files/a.JPG', caption: '' },
        { sourceId: 301, image: 'https://ttfrk.kz/files/b.jpg', caption: 'Финал' },
      ],
    }]);
  });

  it('documents: links of the page list, deduplicated, with a derived category, year and date', () => {
    const [page] = parseMysqlInserts(dump(), 'sections').filter((s) => s.slug === 'rules');
    const { documents, skipped } = oldDocumentsOf(String(page.desc_ru), page.updated_at, 'https://ttfrk.kz');
    expect(skipped).toBe(2);
    expect(documents).toEqual([
      // Имя файла — отметка времени Unix: 1593667893 — 02.07.2020.
      { sourceId: sourceIdOf('/files/1593667893.pdf'), title: 'Правила по виду спорта «Настольный теннис»', category: 'regulations', year: 2020, publishedOn: '2020-07-02', file: 'https://ttfrk.kz/files/1593667893.pdf', fileName: '1593667893.pdf' },
      { sourceId: sourceIdOf('/files/antidoping-list2026.pdf'), title: 'Запрещённый список 2026', category: 'antidoping', year: 2026, publishedOn: '2026-01-01', file: 'https://ttfrk.kz/files/antidoping-list2026.pdf', fileName: 'antidoping-list2026.pdf' },
    ]);
  });

  it('categories and addresses', () => {
    expect(categoryOf('Устав ОО «ФНТ РК»')).toBe('charter');
    expect(categoryOf('Положение о проведении Кубка РК')).toBe('competition_rules');
    expect(categoryOf('Программа мониторинга 2025')).toBe('antidoping');
    expect(categoryOf('Приказ № 5')).toBe('orders');
    expect(categoryOf('Обзор изменений')).toBe('other');
    expect(absoluteUrl('/files/скан 1.jpg', 'https://ttfrk.kz')).toBe('https://ttfrk.kz/files/%D1%81%D0%BA%D0%B0%D0%BD%201.jpg');
    expect(absoluteUrl('/files/%D1%81.jpg', 'https://ttfrk.kz')).toBe('https://ttfrk.kz/files/%D1%81.jpg');
    expect(absoluteUrl('http://ttfrk.kz/files/x.pdf', 'https://ttfrk.kz')).toBe('https://ttfrk.kz/files/x.pdf');
  });
});

describe('import_old_site_media', () => {
  it('loads albums, photos and documents; a second run updates, keeps platform edits of files and drops vanished photos', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'old-media-'));
    const file = path.join(dir, 'dump.sql');
    writeFileSync(file, dump());
    const lines: string[] = [];
    await importOldSiteMedia(db(), {}, [file], (l) => lines.push(l));
    const [album] = await db().select().from(siteAlbum);
    expect(album).toMatchObject({ slug: 'chempionat-rk', isPublished: true, cover: 'https://ttfrk.kz/files/a.JPG', source: 'ttfrk', sourceId: 48 });
    expect((await db().select().from(siteDocument)).map((d) => d.title).sort()).toEqual(['Запрещённый список 2026', 'Правила по виду спорта «Настольный теннис»']);

    // В платформе: своя обложка, «можно скачать», свой файл документа.
    await db().update(siteAlbum).set({ cover: 'site/gallery/own.jpg' }).where(eq(siteAlbum.id, album.id));
    await db().update(sitePhoto).set({ downloadable: true }).where(eq(sitePhoto.sourceId, 301));
    await db().update(siteDocument).set({ file: 'site/documents/new.pdf', fileName: 'new.pdf' }).where(eq(siteDocument.title, 'Запрещённый список 2026'));

    // Второй запуск: фото 300 из дампа пропало, появилось 303.
    writeFileSync(file, dump().replace(/\(300,[^\n]*\n/, '').replace(/\);\n$/, `),\n(303,\t'/files/c.jpg',\tNULL,\tNULL,\tNULL,\t48,\t'2017-03-03 10:00:00',\tNULL);\n`));
    await importOldSiteMedia(db(), {}, [file], (l) => lines.push(l));
    expect(await db().select().from(siteAlbum)).toHaveLength(1);
    const photos = await db().select().from(sitePhoto).orderBy(asc(sitePhoto.sort));
    expect(photos.map((p) => [p.sourceId, p.downloadable])).toEqual([[301, true], [303, false]]);
    expect((await db().select().from(siteAlbum))[0].cover).toBe('site/gallery/own.jpg');
    const docs = await db().select().from(siteDocument);
    expect(docs).toHaveLength(2);
    expect(docs.find((d) => d.title === 'Запрещённый список 2026')?.file).toBe('site/documents/new.pdf');
    expect(lines.at(-1)).toBe('Документов перенесено: 2 (из них было раньше: 2)');
  });
});
