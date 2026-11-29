import 'server-only';

import { randomBytes } from 'node:crypto';
import { mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

/* Хранилище загруженных файлов ✳ (29.11.2026, MIGRATION.md) — замена `FileSystemStorage` Django:
   аватары, снимки сборной, файлы рапортов. В базе лежит имя относительно корня (`avatars/x.jpg`), как
   у `FileField`, и наружу файл отдаётся по `/media/<имя>`. Корень — `MEDIA_ROOT`; пока Django жив,
   локально он указывает на `back/media`, чтобы обе стороны видели одни файлы. Облачное хранилище для
   прода — шаг переключения (MIGRATION.md, шаг 9). */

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
  return base.replace(/[^-\w.]/gu, '') || 'file';
}

/** Сохранить под каталогом `dir`; занято — к имени добавляется `_<7 знаков>`, как у Django. */
export async function save(dir: string, filename: string, data: Uint8Array): Promise<string> {
  const clean = validName(filename);
  const ext = path.extname(clean);
  const stem = clean.slice(0, clean.length - ext.length);
  let name = `${dir}/${clean}`;
  while (await exists(inside(name)!)) {
    name = `${dir}/${stem}_${randomBytes(6).toString('base64url').replace(/[-_]/g, 'x').slice(0, 7)}${ext}`;
  }
  const full = inside(name)!;
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
  return name;
}

export async function read(name: string): Promise<Uint8Array | null> {
  const full = inside(name);
  if (!full) return null;
  try {
    return new Uint8Array(await readFile(full));
  } catch {
    return null;
  }
}

export async function remove(name: string | null) {
  const full = name ? inside(name) : null;
  if (full) await unlink(full).catch(() => undefined);
}

/** Адрес файла для ответа: абсолютный от адреса запроса, как `build_absolute_uri` у Django. */
export const fileUrl = (name: string | null, request?: Request) =>
  !name ? null : request ? new URL(`/media/${name}`, request.url).toString() : `/media/${name}`;
