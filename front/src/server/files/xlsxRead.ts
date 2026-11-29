import { inflateRawSync } from 'node:zlib';

/* Чтение первого листа .xlsx без библиотеки ✳ (29.11.2026, замена `openpyxl` у загрузки рейтинг-листа —
   MIGRATION.md). Распаковка zip (хранение и deflate), общие строки, числа, булевы, строки в ячейке и даты:
   число со стилем даты превращается в `Date` (UTC), как `datetime` у openpyxl с `data_only=True`. Формулы
   не считаются — берётся сохранённое значение. Чего нет: zip64, шифрования, нескольких листов. */

export type XCell = string | number | boolean | Date | null;

/** Файлы архива по именам. */
function unzip(buf: Buffer): Map<string, Buffer> {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Не .xlsx: нет оглавления архива');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  for (let k = 0; k < count; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Не .xlsx: повреждено оглавление');
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    const dataAt = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(dataAt, dataAt + size);
    out.set(name, method === 0 ? Buffer.from(raw) : method === 8 ? inflateRawSync(raw) : Buffer.alloc(0));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const unescape = (s: string) =>
  s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, e: string) =>
    e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'amp' ? '&' : e === 'quot' ? '"' : e === 'apos' ? "'"
      : String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)));

/** Текст из `<t>…</t>` внутри элемента (строка может быть разбита на куски `<r><t>`). */
const texts = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)].map((m) => unescape(m[1] ?? '')).join('');

function sharedStrings(xml: string | undefined): string[] {
  if (!xml) return [];
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
}

/** Какие номера стилей ячеек — даты: встроенные форматы 14–22, 45–47 и свои с d/m/y/h вне кавычек. */
function dateStyles(xml: string | undefined): Set<number> {
  const out = new Set<number>();
  if (!xml) return out;
  const custom = new Map<number, string>();
  for (const m of xml.matchAll(/<numFmt\s+[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)) custom.set(Number(m[1]), unescape(m[2]));
  const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)?.[1] ?? '';
  [...xfs.matchAll(/<xf\s[^>]*?numFmtId="(\d+)"[^>]*?\/?>/g)].forEach((m, i) => {
    const id = Number(m[1]);
    const code = (custom.get(id) ?? '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
    if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dmyh]/i.test(code)) out.add(i);
  });
  return out;
}

/** Номер колонки из адреса: «C7» → 2. */
function column(ref: string) {
  let n = 0;
  for (const ch of /^[A-Z]+/.exec(ref)![0]) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

/** Число Excel (1900, с ложным 29.02.1900) → дата UTC. */
const serialDate = (v: number) => new Date(Math.round((v - 25569) * 86400000));

/** Строки первого листа: массивы значений по колонкам, пустые ячейки — null; хвостовые пустые обрезаны. */
export function readFirstSheet(buf: Buffer): XCell[][] {
  const files = unzip(buf);
  const wb = files.get('xl/workbook.xml')?.toString('utf8') ?? '';
  const rels = files.get('xl/_rels/workbook.xml.rels')?.toString('utf8') ?? '';
  const firstId = /<sheet\s[^>]*r:id="([^"]+)"/.exec(wb)?.[1];
  const target = firstId ? new RegExp(`<Relationship\\s[^>]*Id="${firstId}"[^>]*Target="([^"]+)"`).exec(rels)?.[1]
    ?? new RegExp(`<Relationship\\s[^>]*Target="([^"]+)"[^>]*Id="${firstId}"`).exec(rels)?.[1] : undefined;
  const path = target ? (target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`) : 'xl/worksheets/sheet1.xml';
  const sheet = (files.get(path) ?? files.get('xl/worksheets/sheet1.xml'))?.toString('utf8');
  if (!sheet) throw new Error('В файле нет листа');
  const shared = sharedStrings(files.get('xl/sharedStrings.xml')?.toString('utf8'));
  const dates = dateStyles(files.get('xl/styles.xml')?.toString('utf8'));
  const rows: XCell[][] = [];
  for (const rm of sheet.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const index = Number(/\br="(\d+)"/.exec(rm[1])?.[1] ?? rows.length + 1) - 1;
    const row: XCell[] = [];
    let next = 0;
    for (const cm of (rm[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1];
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
      const col = ref ? column(ref) : next;
      next = col + 1;
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1] ?? 'n';
      const style = Number(/\bs="(\d+)"/.exec(attrs)?.[1] ?? -1);
      const body = cm[2] ?? '';
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value: XCell = null;
      if (type === 's') value = v !== undefined ? shared[Number(v)] ?? null : null;
      else if (type === 'inlineStr') value = texts(body);
      else if (type === 'str') value = v !== undefined ? unescape(v) : null;
      else if (type === 'b') value = v === '1';
      else if (type === 'e') value = v !== undefined ? unescape(v) : null;
      else if (v !== undefined && v !== '') {
        const n = Number(v);
        value = dates.has(style) ? serialDate(n) : n;
      }
      while (row.length < col) row.push(null);
      row[col] = value;
    }
    while (row.length && (row[row.length - 1] === null || row[row.length - 1] === '')) row.pop();
    while (rows.length < index) rows.push([]);
    rows[index] = row;
  }
  return rows;
}
