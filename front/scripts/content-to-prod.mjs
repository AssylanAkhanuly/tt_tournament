/* Содержимое сайта с превью на прод ✳ (31.12.2026, MIGRATION.md «Содержимое сайта — на прод»).

   Переносится только наполнение: новости, альбомы, документы, календарь, партнёры, руководство, тренеры, контакты и
   «История», состав сборной. Спортсмены, рейтинг, турниры, Лига, учётки и роли прода не читаются и не меняются.
   Строка, которая на проде уже есть, остаётся как есть — повтор безопасен и правок федерации не затирает.

   Запуск из front/: STAGE_DATABASE_URL=… DATABASE_URL=… node scripts/content-to-prod.mjs [--files] [--dry-run]
   `--files` — сначала скопировать файлы в хранилище Blob из папки `preview/` в корень (нужен BLOB_READ_WRITE_TOKEN). */

import { copy, list } from '@vercel/blob';
import pg from 'pg';

const TABLES = [
  ['site_setting'], ['site_leader'], ['site_coach'], ['site_partner'],
  ['site_event', "where title not like '[e2e]%'"],
  ['site_document'], ['site_album'], ['site_photo'], ['site_news'],
  ['national_nationalteammember'],
];
/** Имена файлов нашего хранилища внутри строки: поле с путём или `/media/…` в тексте новости. */
const FILE = /(?:\/media\/|")((?:site|news|national)\/[^"\\?#\s<>()]+\.[A-Za-z0-9]{2,5})(?=["\\?#\s<>)])/g;

const dry = process.argv.includes('--dry-run');
const withFiles = process.argv.includes('--files');
const { STAGE_DATABASE_URL: from, DATABASE_URL: to } = process.env;
if (!from || !to || from === to) { console.error('Нужны две разные базы: STAGE_DATABASE_URL и DATABASE_URL'); process.exit(1); }

const src = new pg.Client({ connectionString: from });
const dst = new pg.Client({ connectionString: to });
await Promise.all([src.connect(), dst.connect()]);
await src.query('begin transaction isolation level repeatable read read only');

const data = new Map();
const files = new Set();
for (const [table, where = ''] of TABLES) {
  const rows = (await src.query(`select to_jsonb(t)::text j from ${table} t ${where}`)).rows.map((r) => r.j);
  data.set(table, rows);
  for (const j of rows) for (const m of j.matchAll(FILE)) files.add(decodeURI(m[1]));
}
await src.query('commit');
console.log('Файлов в нашем хранилище:', files.size);

if (withFiles) {
  const have = new Set();
  for (const dir of ['site/', 'news/', 'national/']) {
    let cursor;
    do {
      const page = await list({ prefix: dir, cursor, limit: 1000 });
      for (const b of page.blobs) have.add(b.pathname);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }
  const todo = [...files].filter((f) => !have.has(f));
  const failed = [];
  let done = 0;
  const worker = async () => {
    for (let f = todo.pop(); f; f = todo.pop()) {
      if (!dry) await copy(`preview/${f}`, f, { access: 'private', addRandomSuffix: false }).catch((e) => failed.push(`${f}: ${e.message}`));
      done += 1;
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  console.log(`Скопировано файлов: ${done - failed.length}, уже были: ${files.size - done}, не вышло: ${failed.length}`);
  if (failed.length) { console.error(failed.slice(0, 10).join('\n')); process.exit(1); }
}

await dst.query('begin');
try {
  for (const [table, rows] of data) {
    let added = 0;
    for (let i = 0; i < rows.length; i += 200) {
      let batch = rows.slice(i, i + 200);
      if (table === 'national_nationalteammember') {
        // Кто добавил — учётка превью, на проде её нет; спортсмена нет на проде — внешний ключ остановит перенос.
        batch = batch.map((j) => JSON.stringify({ ...JSON.parse(j), added_by_id: null, personal_coach_id: null }));
      }
      const res = await dst.query(`insert into ${table} select * from jsonb_populate_recordset(null::${table}, $1::jsonb) on conflict do nothing`, [`[${batch.join(',')}]`]);
      added += res.rowCount;
    }
    console.log(`${table}: на превью ${rows.length}, добавлено ${added}`);
  }
  await dst.query(dry ? 'rollback' : 'commit');
  console.log(dry ? 'Проба: ничего не записано' : 'Готово');
} catch (e) {
  await dst.query('rollback');
  throw e;
} finally {
  await Promise.all([src.end(), dst.end()]);
}
