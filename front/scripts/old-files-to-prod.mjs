/* Файлы старого сайта с превью на прод ✳ (02.01.2027, MIGRATION.md «Содержимое сайта — на прод»).

   На превью их уже скопировал `copy_old_site_files` (часы: каждый файл качался с ttfrk.kz). Хранилище Blob у превью и прода
   одно, поэтому на прод файл копируется внутри хранилища, из папки `preview/` в корень, а в базе прода меняются только
   адреса ttfrk.kz у новостей, фото и альбомов — остальное в строке, в том числе правки федерации, не трогается.
   Файла на превью нет (его не было и на старом сайте) — адрес остаётся прежним. Повтор безопасен.

   Запуск из front/: STAGE_DATABASE_URL=… DATABASE_URL=… BLOB_READ_WRITE_TOKEN=… node scripts/old-files-to-prod.mjs [--dry-run] */

import { copy, list } from '@vercel/blob';
import pg from 'pg';

const DIRS = ['news/old/', 'site/gallery/old/'];
const OLD = /^https?:\/\/(?:www\.)?ttfrk\.kz\/+/i;
const IN_TEXT = /\b(src|href)="(https?:\/\/(?:www\.)?ttfrk\.kz\/[^"]+)"/gi;
const OURS = /\/media\/((?:news|site\/gallery)\/old\/[^"]+)/g;

const dry = process.argv.includes('--dry-run');
const { STAGE_DATABASE_URL: from, DATABASE_URL: to } = process.env;
if (!from || !to || from === to) { console.error('Нужны две разные базы: STAGE_DATABASE_URL и DATABASE_URL'); process.exit(1); }

const decode = (s) => { try { return decodeURIComponent(s); } catch { return null; } };
/** Путь файла на старом сайте — так же, как в `copyOldSiteFiles.ts`. */
const oldPath = (url) => (OLD.test(url) ? decode(url.replace(/&amp;/g, '&').replace(OLD, '').replace(/[?#].*$/, '')) : null);
const mediaUrl = (name) => '/media/' + name.split('/').map(encodeURIComponent).join('/');

async function query(url, work) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try { return await work(c); } finally { await c.end(); }
}

/** Путь на старом сайте → имя файла в нашем хранилище, по базе превью. */
const names = await query(from, async (c) => {
  const found = new Map();
  const add = (name) => { const dir = name && DIRS.find((d) => name.startsWith(d)); if (dir) found.set(name.slice(dir.length), name); };
  for (const r of (await c.query('select cover f from site_news union select image from site_photo union select cover from site_album')).rows) add(r.f);
  for (const r of (await c.query("select body from site_news where body like '%/old/%'")).rows) for (const m of r.body.matchAll(OURS)) add(decode(m[1]));
  return found;
});
const ours = (url) => names.get(oldPath(url));

const edits = await query(to, async (c) => {
  const q = async (sql) => (await c.query(sql)).rows;
  const field = (rows) => rows.map((r) => ({ id: r.id, was: r.f, now: ours(r.f) })).filter((e) => e.now);
  return {
    'site_photo.image': field(await q("select id, image f from site_photo where image like '%ttfrk.kz/%'")),
    'site_album.cover': field(await q("select id, cover f from site_album where cover like '%ttfrk.kz/%'")),
    'site_news.cover': field(await q("select id, cover f from site_news where cover like '%ttfrk.kz/%'")),
    'site_news.body': (await q("select id, body f from site_news where body like '%ttfrk.kz/%'"))
      .map((r) => ({ id: r.id, was: r.f, now: r.f.replace(IN_TEXT, (all, attr, url) => (ours(url) ? `${attr}="${mediaUrl(ours(url))}"` : all)) }))
      .filter((e) => e.now !== e.was),
  };
});
for (const [what, list_] of Object.entries(edits)) console.log(`${what}: сменить адрес у ${list_.length}`);

const have = new Set();
const preview = new Set();
for (const prefix of [...DIRS, ...DIRS.map((d) => `preview/${d}`)]) {
  let cursor;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    for (const b of page.blobs) (prefix.startsWith('preview/') ? preview : have).add(b.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
}
const todo = [...new Set(names.values())].filter((f) => !have.has(f));
const absent = todo.filter((f) => !preview.has(`preview/${f}`));
console.log(`Файлов: ${names.size}, на проде уже есть: ${names.size - todo.length}, скопировать: ${todo.length}, нет на превью: ${absent.length}`);
if (absent.length) { console.error(absent.slice(0, 10).join('\n')); process.exit(1); }
if (dry) { console.log('Проба: ничего не записано'); process.exit(0); }

const failed = [];
let done = 0;
async function copyOne(f, tries = 5) {
  try {
    await copy(`preview/${f}`, f, { access: 'private', addRandomSuffix: false, allowOverwrite: true });
    done += 1;
    if (done % 1000 === 0) console.log(`Скопировано: ${done}`);
  } catch (e) {
    if (tries <= 1) { failed.push(`${f}: ${e.message}`); return; }
    await new Promise((r) => setTimeout(r, (6 - tries) * 5000));
    await copyOne(f, tries - 1);
  }
}
await Promise.all(Array.from({ length: 12 }, async () => { for (let f = todo.pop(); f; f = todo.pop()) await copyOne(f); }));
console.log(`Скопировано файлов: ${done}, не вышло: ${failed.length}`);
// Адреса меняются, только когда все файлы на месте: иначе на сайте открылись бы пустые картинки.
if (failed.length) { console.error(failed.slice(0, 10).join('\n')); process.exit(1); }

await query(to, async (c) => {
  await c.query('begin');
  for (const [what, rows] of Object.entries(edits)) {
    const [table, column] = what.split('.');
    let changed = 0;
    for (let i = 0; i < rows.length; i += 200) {
      // Строку успели поправить, пока шло копирование, — она не меняется, её возьмёт повтор.
      const r = await c.query(
        `update ${table} t set ${column} = e.now from jsonb_to_recordset($1::jsonb) as e(id text, was text, now text) where t.id::text = e.id and t.${column} = e.was`,
        [JSON.stringify(rows.slice(i, i + 200).map((e) => ({ ...e, id: String(e.id) })))],
      );
      changed += r.rowCount;
    }
    console.log(`${what}: сменён адрес у ${changed}`);
  }
  await c.query('commit');
});
console.log('Готово');
