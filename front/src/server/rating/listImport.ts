import 'server-only';

import { eq, isNull } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { ratingRatingprofile as profiles, usersUser } from '../db/schema';
import { readFirstSheet, type XCell } from '../files/xlsxRead';
import * as engine from './engine';
import { createAthlete, RatingError } from './services';

/* Загрузка рейтинг-листа федерации из Excel ✳ (перенос rating/management/commands/import_rating_list.py —
   29.11.2026; RATING.md, разбор файлов — docs/refs/reyting-list-2026-09-02.md). Колонки — по шапке
   («Rж», «Rи», «Ф.И.О.», «Гр», «Город»), пол — по заголовку листа, регион — к закреплённому списку
   (зарубежные города — регионом становится город), тот же человек — без учёта регистра, казахских букв,
   «ё» и порядка слов, с датой рождения. Перенос прежнего рейтинга один к одному (п. 6.3).

   Разделено на «план» и «применение» ✳ (30.11.2026): команда `import_rating_list` и экран загрузки в
   кабинете председателя ГСК (`POST /api/rating/import/`) зовут одно и то же — сначала `planImport`
   (ничего не пишет: кого заведёт, кому проставит регион), потом `applyImport`. Правило одно, двух
   копий нет. Снос базы (`--wipe`) остаётся только у команды. */

export class ListImportError extends RatingError {}

/** Написания региона в листах → закреплённый список. «ЮКО» — прежнее название Туркестанской области (наше прочтение). */
const REGION: Record<string, string> = {
  'г. Астана': 'Астана', 'г. Алматы': 'Алматы', 'г. Шымкент': 'Шымкент', 'Абайская обл.': 'Абайская область', 'Акмолинск. обл.': 'Акмолинская область',
  'Актюбинск. обл.': 'Актюбинская область', 'Алматинск. обл.': 'Алматинская область', 'Атырауская обл.': 'Атырауская область', 'ВКО': 'Восточно-Казахстанская область',
  'Жамбылск. обл.': 'Жамбылская область', 'Жетисуская обл.': 'Жетысуская область', 'ЗКО': 'Западно-Казахстанская область', 'Карагандин. обл.': 'Карагандинская область',
  'Костанайск. обл': 'Костанайская область', 'Костанайск. обл.': 'Костанайская область', 'Кызылорд. обл.': 'Кызылординская область', 'Мангистау. обл.': 'Мангистауская область',
  'Павлодар. обл.': 'Павлодарская область', 'СКО': 'Северо-Казахстанская область', 'Туркестан. обл.': 'Туркестанская область', 'ЮКО': 'Туркестанская область',
  'Улытау. обл.': 'Улытауская область',
};

/** Зарубежные города в листах → регион спортсмена (`regions.FOREIGN`). */
const FOREIGN: Record<string, string> = {
  'г. Ташкент': 'Ташкент', 'г. Андижан': 'Андижан', 'г. Самарканд': 'Самарканд', 'г. Фергана': 'Фергана', 'г. Бишкек': 'Бишкек', 'г. Баку': 'Баку', 'г. Пекин': 'Пекин',
  'г. Москва': 'Москва', 'г. Санкт- Петербург': 'Санкт-Петербург', 'г. Санкт-Петербург': 'Санкт-Петербург', 'г. Екатеринбург': 'Екатеринбург', 'г. Краснодар': 'Краснодар',
  'г. Казань': 'Казань', 'г. Оренбург': 'Оренбург', 'г. Архангельск': 'Архангельск', 'г. Нижный-Новгород': 'Нижний Новгород', 'г. Нижний Новгород': 'Нижний Новгород',
  'г.Н-Новгород': 'Нижний Новгород',
};

export const regionOf = (city: string) => REGION[city] ?? FOREIGN[city] ?? null;

const space = (s: unknown) => (s === null || s === undefined ? '' : s instanceof Date ? s.toISOString() : String(s)).split(/\s+/).filter(Boolean).join(' ');

/** «ГЕРАСИМЕНКО Кирилл» → «Герасименко Кирилл»; дефисы сохраняются. */
const cap = (p: string) => (p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p);
export const nameOf = (raw: unknown) => space(raw).split(' ').map((w) => w.split('-').map(cap).join('-')).join(' ');

const KAZ: Record<string, string> = { ә: 'а', ғ: 'г', қ: 'к', ң: 'н', ө: 'о', ұ: 'у', ү: 'у', һ: 'х', і: 'и', ё: 'е', й: 'и' };

/** Ключ «тот же человек»: ФИО без регистра, казахские буквы как русские, «ё» как «е», слова в любом порядке — и дата рождения. */
export function samePersonKey(name: string, birth: string | null) {
  const words = space(name).toLowerCase().replace(/[әғқңөұүһіёй]/g, (ch) => KAZ[ch]).replace(/-/g, ' ').split(' ').filter(Boolean);
  return `${words.sort().join(' ')}|${birth ?? ''}`;
}

/** Раньше этого года дата в листе — заглушка «неизвестно» (01.01.1900). */
const UNKNOWN_BEFORE = 1920;

class DateError extends Error {}

function birthOf(raw: XCell): string | null {
  let d: string;
  if (raw instanceof Date) d = raw.toISOString().slice(0, 10);
  else {
    const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(space(raw));
    if (!m) throw new DateError(String(raw));
    const dt = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
    if (dt.getUTCDate() !== Number(m[1]) || dt.getUTCMonth() !== Number(m[2]) - 1) throw new DateError(String(raw));
    d = `${m[3]}-${m[2]}-${m[1]}`;
  }
  return Number(d.slice(0, 4)) < UNKNOWN_BEFORE ? null : d;
}

/** Заголовок листа → пол (первое слово, как в листах федерации). */
const SEX_BY_TITLE: Record<string, string> = { мужчины: 'm', юноши: 'm', мальчики: 'm', женщины: 'f', девушки: 'f', девочки: 'f' };

class TitleError extends Error {}
class LayoutError extends Error {}

const isInt = (v: XCell) => typeof v === 'number' && Number.isInteger(v);

/** Пол по заголовку над таблицей — любая ячейка строк до первой строки данных. */
function sexOf(rows: XCell[][]) {
  const titles: string[] = [];
  for (const r of rows) {
    if (r.length && isInt(r[0])) break;
    for (const cell of r) {
      const head = space(cell).toLowerCase();
      if (!head) continue;
      titles.push(head);
      const sex = SEX_BY_TITLE[head.split(' ')[0]];
      if (sex) return sex;
    }
  }
  throw new TitleError(titles.join(' / ') || 'заголовка нет');
}

/** Номера колонок по шапке. */
function columnsOf(rows: XCell[][]) {
  const want = { rj: 'rж', ri: 'rи', name: 'ф.и.о.', birth: 'гр', city: 'город' } as const;
  for (const r of rows) {
    const cells = r.map((c) => space(c).toLowerCase());
    if (cells.includes('ф.и.о.')) {
      const missing = Object.values(want).filter((h) => !cells.includes(h));
      if (missing.length) throw new LayoutError(`в шапке нет колонок: ${missing.join(', ')}`);
      return Object.fromEntries(Object.entries(want).map(([k, h]) => [k, cells.indexOf(h)])) as Record<keyof typeof want, number>;
    }
  }
  throw new LayoutError('шапки с «Ф.И.О.» нет');
}

export type ListColumn = 'rj' | 'ri';

export interface ListRow { value: XCell; name: string; birth: string | null; city: string; sex: string }

export function readList(buf: Buffer, columnKey: ListColumn): ListRow[] {
  const rows = readFirstSheet(buf);
  const sex = sexOf(rows);
  const col = columnsOf(rows);
  return rows.filter((r) => r.length && isInt(r[0]) && r.length > col.city && r[col.name]).map((r) => ({
    value: r[col[columnKey]] ?? null, name: nameOf(r[col.name]), birth: birthOf(r[col.birth] ?? null), city: space(r[col.city]), sex,
  }));
}

/** Прежний рейтинг из ячейки: число или текст «12,5»; пусто и не число — null. */
function legacyOf(v: XCell): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  const s = space(v).replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export interface ListFile { name: string; data: Buffer }

/** Кто будет заведён. */
export interface PlannedAthlete { name: string; birthDate: string | null; region: string; sex: string; value: number }

/** Кому проставится регион (`updateRegions`): карточка есть, региона у неё нет. */
export interface PlannedRegion { profileId: number; userId: string; name: string; region: string }

export interface ImportPlan {
  /** Строк в листах — всего, с повторами. */
  rows: number;
  /** Из них уже есть в рейтинге (или повтор внутри загрузки). */
  existing: number;
  fresh: PlannedAthlete[];
  regions: PlannedRegion[];
}

/** Прочитать листы и решить, что изменится. Ничего не пишет. Отказ — `ListImportError` с текстом для человека:
 *  непонятный пол, шапка, дата, незнакомый регион, рейтинг не число. Отказ по любому листу — отказ всей загрузке. */
export async function planImport(x: Exec, files: ListFile[], o: { column?: ListColumn; updateRegions?: boolean } = {}): Promise<ImportPlan> {
  if (!files.length) throw new ListImportError('Нужен хотя бы один файл .xlsx');
  const columnKey = o.column ?? 'rj';
  if (columnKey !== 'rj' && columnKey !== 'ri') throw new ListImportError('Колонка рейтинга — rj или ri');
  const rows: ListRow[] = [];
  for (const f of files) {
    try {
      rows.push(...readList(f.data, columnKey));
    } catch (e) {
      if (e instanceof TitleError) throw new ListImportError(`Пол не понятен по заголовку листа: ${e.message} (${f.name})`);
      if (e instanceof LayoutError) throw new ListImportError(`Лист не читается: ${e.message} (${f.name})`);
      if (e instanceof DateError) throw new ListImportError(`Дата рождения не читается: ${e.message} (${f.name})`);
      // Не xlsx вовсе (не zip, нет листа) — тоже отказ, а не падение сервера.
      throw new ListImportError(`Файл не читается как Excel .xlsx (${f.name})`);
    }
  }
  const unknown = [...new Set(rows.filter((r) => regionOf(r.city) === null).map((r) => r.city))].sort();
  if (unknown.length) throw new ListImportError(`Незнакомый регион: ${unknown.join(', ')} — добавьте в REGION или FOREIGN`);

  const existing = await x.select({ p: profiles, name: usersUser.name }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId)).where(isNull(profiles.removedAt));
  const byKey = new Map(existing.map((r) => [samePersonKey(r.name, r.p.birthDate), r]));

  const regions: PlannedRegion[] = [];
  if (o.updateRegions) {
    const filled = new Set<number>();
    for (const r of rows) {
      const found = byKey.get(samePersonKey(r.name, r.birth));
      const region = regionOf(r.city);
      if (!found || found.p.region || !region || filled.has(found.p.id)) continue;
      filled.add(found.p.id);
      regions.push({ profileId: found.p.id, userId: found.p.userId, name: found.name, region });
    }
  }

  const keys = new Set(byKey.keys());
  const fresh: PlannedAthlete[] = [];
  for (const r of rows) {
    const key = samePersonKey(r.name, r.birth);
    if (keys.has(key)) continue;
    keys.add(key);
    const value = legacyOf(r.value);
    if (value === null) throw new ListImportError(`Рейтинг не число: ${r.name} — «${space(r.value)}»`);
    fresh.push({ name: r.name, birthDate: r.birth, region: regionOf(r.city)!, sex: r.sex, value });
  }
  return { rows: rows.length, existing: rows.length - fresh.length, fresh, regions };
}

/** Применить план: регионы, затем новые карточки переносом один к одному (п. 6.3). Возвращает id заведённых. */
export async function applyImport(x: Exec, plan: ImportPlan): Promise<string[]> {
  for (const r of plan.regions) await x.update(profiles).set({ region: r.region }).where(eq(profiles.id, r.profileId));
  const made: string[] = [];
  for (const a of plan.fresh) {
    made.push(await createAthlete(x, { name: a.name, region: a.region, sex: a.sex, birthDate: a.birthDate, origin: engine.ORIGIN_LEGACY, legacy: a.value }));
  }
  return made;
}

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;

/** Строка «кто будет заведён» — как её печатает команда. */
export const plannedLine = (a: PlannedAthlete) => `  + ${a.name}, ${a.birthDate ? dmy(a.birthDate) : 'дата не указана'}, ${a.region}, ${a.value}`;
