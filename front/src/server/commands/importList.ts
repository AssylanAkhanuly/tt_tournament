import 'server-only';

import { readFileSync } from 'node:fs';

import { and, eq, inArray, isNull, notExists, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { ratingRatingentry, ratingRatingprofile as profiles, tournamentsTournament, usersRole, usersUser } from '../db/schema';
import { readFirstSheet, type XCell } from '../files/xlsxRead';
import * as engine from '../rating/engine';
import { createAthlete } from '../rating/services';
import { CommandError, flag, type Args, type Out } from './cli';

/* Загрузка рейтинг-листа федерации из Excel ✳ (перенос rating/management/commands/import_rating_list.py —
   29.11.2026; RATING.md, разбор файлов — docs/refs/reyting-list-2026-09-02.md). Колонки — по шапке
   («Rж», «Rи», «Ф.И.О.», «Гр», «Город»), пол — по заголовку листа, регион — к закреплённому списку
   (зарубежные города — регионом становится город), тот же человек — без учёта регистра, казахских букв,
   «ё» и порядка слов, с датой рождения. Перенос прежнего рейтинга один к одному (п. 6.3). */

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

export interface ListRow { value: XCell; name: string; birth: string | null; city: string; sex: string }

export function readList(buf: Buffer, columnKey: 'rj' | 'ri'): ListRow[] {
  const rows = readFirstSheet(buf);
  const sex = sexOf(rows);
  const col = columnsOf(rows);
  return rows.filter((r) => r.length && isInt(r[0]) && r.length > col.city && r[col.name]).map((r) => ({
    value: r[col[columnKey]] ?? null, name: nameOf(r[col.name]), birth: birthOf(r[col.birth] ?? null), city: space(r[col.city]), sex,
  }));
}

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;

/** `import_rating_list файл.xlsx … [--column rj|ri] [--wipe] [--dry-run] [--update-regions]`. */
export async function importRatingList(x: Exec, a: Args, files: string[], out: Out) {
  if (!files.length) throw new CommandError('Нужен хотя бы один файл .xlsx');
  const columnKey = (a.column ?? 'rj') as 'rj' | 'ri';
  if (columnKey !== 'rj' && columnKey !== 'ri') throw new CommandError('--column: rj или ri');
  const rows: ListRow[] = [];
  for (const f of files) {
    try {
      rows.push(...readList(readFileSync(f), columnKey));
    } catch (e) {
      if (e instanceof TitleError) throw new CommandError(`Пол не понятен по заголовку листа: ${e.message} (${f})`);
      if (e instanceof LayoutError) throw new CommandError(`Лист не читается: ${e.message} (${f})`);
      if (e instanceof DateError) throw new CommandError(`Дата рождения не читается: ${e.message} (${f})`);
      throw e;
    }
  }
  const unknown = [...new Set(rows.filter((r) => regionOf(r.city) === null).map((r) => r.city))].sort();
  if (unknown.length) throw new CommandError(`Незнакомый регион: ${unknown.join(', ')} — добавьте в REGION или FOREIGN`);
  const wipe = flag(a, 'wipe');
  const dryRun = flag(a, 'dry-run');
  if (wipe && dryRun) throw new CommandError('--wipe и --dry-run вместе не бывают');
  if (wipe) await wipeAll(x, out);

  const existing = await x.select({ p: profiles, name: usersUser.name }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId)).where(isNull(profiles.removedAt));
  const byKey = new Map(existing.map((r) => [samePersonKey(r.name, r.p.birthDate), r]));
  const have = new Set(byKey.keys());
  if (flag(a, 'update-regions')) {
    let fixed = 0;
    for (const r of rows) {
      const found = byKey.get(samePersonKey(r.name, r.birth));
      const region = regionOf(r.city);
      if (!found || found.p.region || !region) continue;
      if (!dryRun) await x.update(profiles).set({ region }).where(eq(profiles.id, found.p.id));
      found.p.region = region;
      fixed += 1;
      out(`  ~ ${found.name}: ${region}`);
    }
    out(`Регион проставлен: ${fixed}${dryRun ? ' (ничего не записано)' : ''}`);
  }
  if (dryRun) {
    const keys = new Set(have);
    const fresh = rows.filter((r) => {
      const key = samePersonKey(r.name, r.birth);
      if (keys.has(key)) return false;
      keys.add(key);
      return true;
    });
    for (const r of fresh) out(`  + ${r.name}, ${r.birth ? dmy(r.birth) : 'дата не указана'}, ${regionOf(r.city)}, ${r.value}`);
    out(`Строк в листах: ${rows.length}, уже есть: ${rows.length - fresh.length}, будет заведено: ${fresh.length}. Ничего не записано.`);
    return;
  }
  let made = 0;
  for (const r of rows) {
    const key = samePersonKey(r.name, r.birth);
    if (have.has(key)) continue;
    await createAthlete(x, { name: r.name, region: regionOf(r.city), sex: r.sex, birthDate: r.birth, origin: engine.ORIGIN_LEGACY, legacy: r.value });
    have.add(key);
    made += 1;
  }
  out(`Строк в листах: ${rows.length}, заведено спортсменов: ${made}`);
}

/** `--wipe`: турниры, журнал и карточки рейтинга, учётки без ролей (кроме staff); коэффициенты не трогаются. */
async function wipeAll(x: Exec, out: Out) {
  const [{ n: tournaments }] = await x.select({ n: sql<number>`count(*)::int` }).from(tournamentsTournament);
  await x.delete(usersRole).where(eq(usersRole.scope, 'tournament'));
  await x.delete(tournamentsTournament);
  await x.delete(ratingRatingentry);
  await x.delete(profiles);
  const doomed = await x.select({ id: usersUser.id }).from(usersUser).where(and(
    eq(usersUser.isStaff, false), eq(usersUser.isSuperuser, false),
    notExists(x.select({ one: sql`1` }).from(usersRole).where(eq(usersRole.userId, usersUser.id))),
  ));
  if (doomed.length) await x.delete(usersUser).where(inArray(usersUser.id, doomed.map((d) => d.id)));
  out(`Снесено: турниров ${tournaments}, учёток без ролей ${doomed.length}`);
}
