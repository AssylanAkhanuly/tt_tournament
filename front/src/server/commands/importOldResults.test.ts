import { asc } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { siteDocument } from '../db/schema';
import { read } from '../files/storage';
import { withTestDatabase } from '../testing/db';
import type { Fetcher } from './importLiveSite';
import { importOldResults, resultsOf } from './importOldResults';

/* Протоколы старого сайта ✳ (31.12.2026, importOldResults.ts): сеть подменена страницей в разметке ttfrk.kz. */

withTestDatabase(['site_document']);

const card = (file: string, date: string, title: string) => `<a href="/files/${file}" class="col-md-8 col-sm-8" download>
  <div class="title"> ${date} </div><h4>${title}</h4><div class="download t-table">Скачать</div></a>`;
const PAGE = card('1798433871.pdf', '28.12.2026', 'ЕЛНТ, IV тур, 24-27 декабря 2026 г., Астана')
  + card('1767852883.jpeg', '08.01.2026', 'ОКЧРК, 2-я лига, 19-21 декабря 2025')
  + card('1491278669.xlsm', '04.04.2017', 'Чемпионат &laquo;РК&raquo; среди 2002 г.р. и моложе')
  + card('1491278000.pdf', '03.04.2017', 'Потерян');
const site = (html: string): Fetcher => async (url) => {
  if (url.endsWith('/ru/results')) return new Response(html);
  if (url.includes('1491278000')) throw new Error(`${url}: ответ 404`);
  return new Response('file ' + url.slice(-15));
};
const quiet = () => undefined;

describe('import_old_results', () => {
  it('year is the year of the competition, not of birth or upload', () => {
    expect(resultsOf(PAGE, 'https://ttfrk.kz').results.map((r) => [r.title, r.year, r.publishedOn])).toEqual([
      ['ЕЛНТ, IV тур, 24-27 декабря 2026 г., Астана', 2026, '2026-12-28'],
      ['ОКЧРК, 2-я лига, 19-21 декабря 2025', 2025, '2026-01-08'],
      ['Чемпионат «РК» среди 2002 г.р. и моложе', 2017, '2017-04-04'],
      ['Потерян', 2017, '2017-04-03'],
    ]);
  });

  it('files of 2016 have no number in the name', () => {
    const old = (name: string) => card('x', '07.06.2016', 'Кубок').replace('/files/x', `/wp-content/uploads/2016/06/${name}.docx`);
    const { results, total } = resultsOf(old('Итоговая-таблица') + old('Первенство'), 'https://ttfrk.kz');
    expect([total, results.length, new Set(results.map((r) => r.sourceId)).size]).toEqual([2, 2, 2]);
    expect(results[0]).toMatchObject({ fileName: 'Итоговая-таблица.docx', year: 2016 });
    expect(results.every((r) => r.sourceId < 1_000_000_000)).toBe(true);
  });

  it('files go to protocols after the own documents; a repeat adds nothing', async () => {
    await db().insert(siteDocument).values({ id: randomUUID(), title: 'Устав', category: 'charter', publishedOn: '2026-01-01', sort: 5, isPublished: true });
    const said: string[] = [];
    await importOldResults(db(), {}, (l) => said.push(l), site(PAGE));
    await importOldResults(db(), {}, quiet, site(PAGE));
    const rows = await db().select().from(siteDocument).orderBy(asc(siteDocument.sort));
    expect(rows.map((r) => [r.category, r.sort, r.fileName])).toEqual([
      ['charter', 5, ''], ['protocols', 6, '1798433871.pdf'], ['protocols', 7, '1767852883.jpeg'], ['protocols', 8, '1491278669.xlsm'],
    ]);
    expect(new TextDecoder().decode((await read(rows[1].file))!)).toBe('file /1798433871.pdf');
    expect(said.at(-1)).toContain('Потерян');
  });

  it('a card that cannot be read stops everything', async () => {
    await expect(importOldResults(db(), {}, quiet, site(PAGE + card('1700000000.pdf', 'скоро', 'Кубок')))).rejects.toThrow('карточек 5, разобрано 4');
    expect(await db().select().from(siteDocument)).toHaveLength(0);
  });
});
