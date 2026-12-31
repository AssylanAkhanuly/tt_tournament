import 'server-only';

import path from 'node:path';

import { read } from './storage';

/* GET /media/<имя> ✳ (29.11.2026): отдача загруженного файла, как `static()` Django в разработке.
   Файлы рапортов сюда не относятся — их отдаёт ручка с проверкой прав (back/national). */

const TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.jfif': 'image/jpeg', '.jpe': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.pdf': 'application/pdf',
};

/** Открыто только то, что и так показывается всем: снимки людей и клубов, обложки новостей сайта
 *  (✳ 30.11.2026; обложку черновика тоже можно открыть по имени — она не секрет). Рапорты сборной лежат в
 *  том же хранилище, но по `/media` их не отдать — только ручкой с проверкой прав. */
const PUBLIC = ['avatars/', 'club_photos/', 'national/avatars/', 'national/figures/', 'news/',
  // Фото галереи сайта ✳ 03.12.2026 (SITE.md «Документы и галерея»); файлы документов отдаёт своя ручка.
  'site/gallery/',
  // Руководство, партнёры и баннеры сайта ✳ (03.12.2026, SITE.md) — картинки черновика тоже не секрет.
  'site/leaders/', 'site/coaches/', 'site/partners/', 'site/banners/'];

export async function mediaRoute(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const name = (await params).path.map(decodeURIComponent).join('/');
  const data = PUBLIC.some((dir) => name.startsWith(dir)) ? await read(name) : null;
  if (!data) return new Response('Not Found', { status: 404 });
  // Потоком ✳ 29.12.2026: целым ответом Vercel отдаёт не больше 4,5 МБ, а снимки старого сайта бывают крупнее.
  return new Response(new Blob([data as BlobPart]).stream(), {
    headers: {
      'Content-Length': String(data.length),
      'Content-Type': TYPES[path.extname(name).toLowerCase()] ?? 'application/octet-stream',
      // SVG и прочее чужое — только скачиванием, чтобы загруженный файл не исполнялся на нашем домене.
      'Content-Disposition': name.toLowerCase().endsWith('.svg') ? 'attachment' : 'inline',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
