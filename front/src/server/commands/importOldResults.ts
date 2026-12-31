import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';

import { and, eq, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteDocument } from '../db/schema';
import { writeExact } from '../files/storage';
import { DOCUMENT_DIR } from '../site/documents';
import { decodeEntities } from '../site/html';
import { CommandError, flag, type Args, type Out } from './cli';
import { cached, fetchSlowly, type Fetcher } from './importLiveSite';

/* Протоколы страницы «Результаты» старого сайта ✳ (31.12.2026, просьба федерации: «мигрировать все файлы»; SITE.md «Файлы старого
   сайта») — в «Документы», папка «Протоколы».

   Запуск: `npm run manage -- import_old_results [--origin https://ttfrk.kz] [--cache <папка>] [--dry-run]`.

   - Каждый файл пишется сразу: прервали — повтор продолжит. Перенесённый раньше не трогается: правки в платформе целы.
   - Источник — свой (`ttfrk-results`): `import_live_site` снимает с сайта документы `ttfrk`, которых нет на странице «Документы».
   - Файл — как есть, в том числе xlsm, ppt и снимки: форма загрузки их не берёт, но у федерации протоколы лежат и такими.
   - Дата — со страницы; год — последний в названии («19–21 декабря 2025» выложен в январе 2026), без него — год даты. */

export const RESULTS = 'ttfrk-results';

export type OldResult = { sourceId: number; file: string; fileName: string; title: string; publishedOn: string; year: number };

/** Номер файла: отметка времени в имени; у файлов 2016 года (`wp-content/…`) её нет — число от адреса, меньше любой отметки. */
const idOf = (href: string) => Number(/^\/files\/(\d{10})\.\w+$/.exec(href)?.[1] ?? createHash('sha1').update(href).digest().readUInt32BE(0) % 1_000_000_000);

/** Карточки страницы; `total` — сколько их всего: не разобранная карточка останавливает перенос. */
export function resultsOf(html: string, origin: string): { results: OldResult[]; total: number } {
  const cards = [...html.matchAll(/<a\s[^>]*?href="([^"]+)"[^>]*\bdownload\b[^>]*>([\s\S]*?)<\/a>/g)];
  const results = cards.flatMap(([, href, body]) => {
    const date = /<div class="title">\s*(\d{2})\.(\d{2})\.(\d{4})\s*<\/div>/.exec(body);
    const title = decodeEntities(/<h4>([\s\S]*?)<\/h4>/.exec(body)?.[1] ?? '').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
    if (!/\.[a-z]{3,4}$/i.test(href) || !date || !title) return [];
    // «2009 г.р.», «2002 года рождения» — возраст, а не год соревнования.
    const years = [...title.matchAll(/\b(20\d\d)\b(?!\s*(?:г\.?\s*р|года? рожд))/g)].map((m) => Number(m[1]));
    return [{ sourceId: idOf(href), file: new URL(href, origin).href, fileName: path.basename(href), title, publishedOn: `${date[3]}-${date[2]}-${date[1]}`, year: years.at(-1) ?? Number(date[3]) }];
  });
  return { results, total: cards.length };
}

export async function importOldResults(x: Exec, args: Args, out: Out, fetcher: Fetcher = fetchSlowly) {
  const get = args.cache ? cached(path.resolve(args.cache), fetcher) : fetcher;
  const origin = (args.origin ?? 'https://ttfrk.kz').replace(/\/+$/, '');
  // Страница — всегда свежая: на неё добавляют.
  const { results, total } = resultsOf(await (await fetcher(`${origin}/ru/results`)).text(), origin);
  if (!total || results.length !== total) throw new CommandError(`Страница «Результаты»: карточек ${total}, разобрано ${results.length}. Ничего не записано.`);
  const known = new Set((await x.select({ id: siteDocument.sourceId }).from(siteDocument).where(eq(siteDocument.source, RESULTS))).map((r) => r.id));
  const fresh = results.filter((r) => !known.has(r.sourceId));
  out(`Протоколов на странице: ${total}, новых: ${fresh.length}`);
  if (flag(args, 'dry-run')) return;

  // Порядок — как на странице (новые первыми), после документов сайта.
  const [{ last }] = await x.select({ last: sql<number>`coalesce(max(${siteDocument.sort}) filter (where ${siteDocument.source} <> ${RESULTS}), 0)::int` }).from(siteDocument);
  const place = new Map(results.map((r, i) => [r.sourceId, last + i + 1]));
  for (const id of known) if (id !== null && place.has(id)) await x.update(siteDocument).set({ sort: place.get(id)! }).where(and(eq(siteDocument.source, RESULTS), eq(siteDocument.sourceId, id)));

  const lost: string[] = [];
  let added = 0;
  for (const r of fresh) {
    let data: Uint8Array;
    try {
      data = new Uint8Array(await (await get(r.file)).arrayBuffer());
    } catch (e) {
      if (!/ответ 404|ответ 410/.test((e as Error).message)) throw e;
      lost.push(r.title);
      continue;
    }
    if (!data.length || /^\s*<(!doctype|html)/i.test(new TextDecoder('latin1').decode(data.slice(0, 200)))) {
      lost.push(r.title);
      continue;
    }
    // Имя — от номера: прервали между файлом и строкой — повтор ляжет на то же место.
    const file = `${DOCUMENT_DIR}/old/${r.sourceId}${path.extname(r.fileName).toLowerCase()}`;
    await writeExact(file, data);
    await x.insert(siteDocument).values({
      id: randomUUID(), title: r.title, category: 'protocols', year: r.year, publishedOn: r.publishedOn, file,
      fileName: r.fileName, fileSize: data.length, sort: place.get(r.sourceId)!, isPublished: true, source: RESULTS, sourceId: r.sourceId,
    });
    added += 1;
  }
  out(`Перенесено: ${added}`);
  if (lost.length) out(`Файла на старом сайте нет: ${lost.join('; ')}`);
}
