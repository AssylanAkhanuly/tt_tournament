import { inflateRawSync } from 'node:zlib';

/* Чтение книги из ответа ручки в тесте ✳ (30.11.2026): строки первого листа значениями ячеек — число, текст
   или null, — все колонки по порядку букв. Без библиотеки, как `e2e/xlsx.ts`: zip читается по центральному
   каталогу. Заголовок `Content-Disposition` разбирает `attachmentName`. */

function entry(file: Buffer, name: string): string {
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let at = file.readUInt32LE(end + 16);
  for (let i = file.readUInt16LE(end + 10); i > 0; i--) {
    const len = file.readUInt16LE(at + 28);
    if (file.toString('utf8', at + 46, at + 46 + len) === name) {
      const local = file.readUInt32LE(at + 42);
      const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
      return inflateRawSync(file.subarray(start, start + file.readUInt32LE(at + 20))).toString('utf8');
    }
    at += 46 + len + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
  }
  throw new Error('no ' + name);
}

const unesc = (t: string) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const colIndex = (ref: string) => [...ref].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

export function readSheet(file: Buffer): (string | number | null)[][] {
  const xml = entry(file, 'xl/worksheets/sheet1.xml');
  const rows = [...xml.matchAll(/<row r="(\d+)">([\s\S]*?)<\/row>/g)].map(([, , body]) => {
    const row: (string | number | null)[] = [];
    for (const [, ref, inner] of body.matchAll(/<c r="([A-Z]+)\d+"[^>]*>([\s\S]*?)<\/c>/g)) {
      const v = /<v>([^<]*)<\/v>/.exec(inner);
      const t = /<t[^>]*>([^<]*)<\/t>/.exec(inner);
      row[colIndex(ref)] = v ? Number(v[1]) : unesc(t ? t[1] : '');
    }
    return row;
  });
  // Пустые ячейки в файле не пишутся — строки добиваются до ширины заголовка.
  const width = rows[0]?.length ?? 0;
  return rows.map((row) => Array.from({ length: Math.max(width, row.length) }, (_, i) => row[i] ?? null));
}

/** Имя файла из `Content-Disposition`: `filename*=UTF-8''…` — раскодированное, иначе `filename="…"`. */
export function attachmentName(header: string | null): { ascii: string | null; utf8: string | null } {
  const ascii = /filename="([^"]*)"/.exec(header ?? '')?.[1] ?? null;
  const star = /filename\*=UTF-8''([^;]*)/.exec(header ?? '')?.[1];
  return { ascii, utf8: star ? decodeURIComponent(star) : null };
}
