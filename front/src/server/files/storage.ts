import 'server-only';

import { randomBytes } from 'node:crypto';
import { mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { BlobNotFoundError, del, get, head, put } from '@vercel/blob';

/* Хранилище загруженных файлов ✳ (29.11.2026, MIGRATION.md) — замена `FileSystemStorage` Django:
   аватары, снимки сборной, файлы рапортов. В базе лежит имя относительно корня (`avatars/x.jpg`), как
   у `FileField`, и наружу файл отдаётся по `/media/<имя>`. Где лежат байты — два места ✳ (29.11.2026):
   - на Vercel (есть `BLOB_READ_WRITE_TOKEN`) — закрытое хранилище Vercel Blob `tt-tournament-media`: у функций
     нет постоянного диска. Хранилище закрытое: файл отдаёт только своя ручка (`/media` — аватары и снимки,
     файлы рапортов — с проверкой прав), прямых ссылок наружу нет;
   - локально и в тестах — папка `MEDIA_ROOT` (по умолчанию `media/` рядом с приложением), даже если токен
     хранилища попал в окружение (`vercel env pull`): иначе проверки писали бы в боевое хранилище.
   Имя файла в базе одно и то же, поэтому смена места хранения записей не трогает.
   Превью (`stage`) пишет в то же хранилище, но в свою папку `preview/` ✳ (30.11.2026): у превью своя база —
   копия прода, и без папки удаление файла на превью стёрло бы файл прода с тем же именем. */

const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN && process.env.VERCEL_ENV);

/** Путь в хранилище: у прода — само имя, у остальных окружений Vercel — под папкой окружения. */
const blobPath = (name: string) => (process.env.VERCEL_ENV === 'production' ? name : `${process.env.VERCEL_ENV}/${name}`);

const blobExists = (name: string) => head(blobPath(name)).then(() => true, (e) => {
  if (e instanceof BlobNotFoundError) return false;
  throw e;
});

const root = () => path.resolve(process.env.MEDIA_ROOT || path.join(process.cwd(), 'media'));

/** Путь внутри корня; попытка выйти за него (`..`) — `null`. */
function inside(name: string): string | null {
  const full = path.resolve(root(), name);
  return full.startsWith(root() + path.sep) ? full : null;
}

/** Полный путь файла под корнем (кеш, служебные файлы); выход за корень — `null`. */
export const mediaPath = (name: string) => inside(name);

const exists = (p: string) => stat(p).then(() => true, () => false);

/** Имя без пути и опасных знаков — как `get_valid_name` Django. */
export function validName(name: string): string {
  const base = path.basename(name.split('\\').join('/')).trim().replace(/ /g, '_');
  // `\w` Python в Юникоде — любые буквы и цифры (кириллица тоже); в JS `\w` только ASCII, поэтому классы явно.
  return base.replace(/[^-\p{L}\p{N}\p{M}_.]/gu, '') || 'file';
}

/** Сохранить под каталогом `dir`; занято — к имени добавляется `_<7 знаков>`, как у Django. */
export async function save(dir: string, filename: string, data: Uint8Array): Promise<string> {
  const clean = validName(filename);
  const ext = path.extname(clean);
  const stem = clean.slice(0, clean.length - ext.length);
  let name = `${dir}/${clean}`;
  const taken = (n: string) => (useBlob() ? blobExists(n) : exists(inside(n)!));
  while (await taken(name)) {
    name = `${dir}/${stem}_${randomBytes(6).toString('base64url').replace(/[-_]/g, 'x').slice(0, 7)}${ext}`;
  }
  if (useBlob()) {
    await put(blobPath(name), Buffer.from(data), { access: 'private', addRandomSuffix: false });
    return name;
  }
  const full = inside(name)!;
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
  return name;
}

/** Записать под точным именем, заменяя прежнее (служебные файлы — кеш озвучки). */
export async function writeExact(name: string, data: Uint8Array) {
  if (!inside(name)) throw new Error(`Имя вне хранилища: ${name}`);
  if (useBlob()) {
    await put(blobPath(name), Buffer.from(data), { access: 'private', addRandomSuffix: false, allowOverwrite: true });
    return;
  }
  const full = inside(name)!;
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
}

export async function read(name: string): Promise<Uint8Array | null> {
  if (useBlob()) {
    if (!inside(name)) return null;
    const got = await get(blobPath(name), { access: 'private' });
    if (!got || got.statusCode !== 200 || !got.stream) return null;
    return new Uint8Array(await new Response(got.stream).arrayBuffer());
  }
  const full = inside(name);
  if (!full) return null;
  try {
    return new Uint8Array(await readFile(full));
  } catch {
    return null;
  }
}

export async function remove(name: string | null) {
  if (useBlob()) {
    if (name && inside(name)) await del(blobPath(name)).catch(() => undefined);
    return;
  }
  const full = name ? inside(name) : null;
  if (full) await unlink(full).catch(() => undefined);
}

/** Адрес файла для ответа: абсолютный от адреса запроса, как `build_absolute_uri` у Django. Сервер, открытый для сети
 *  (`next dev -H 0.0.0.0`), видит себя как `0.0.0.0` — браузеру такой адрес не открыть, берём `Host` запроса. */
export const fileUrl = (name: string | null, request?: Request) => {
  if (!name) return null;
  if (!request) return `/media/${name}`;
  const url = new URL(`/media/${name}`, request.url);
  const host = request.headers.get('host');
  if (url.hostname === '0.0.0.0' && host) url.host = host;
  return url.toString();
};
