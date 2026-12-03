import 'server-only';

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { and, eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteEvent } from '../db/schema';
import { REGIONS } from '../rating/regions';
import { inferCategory, type SiteCategory } from '../site/calendarModel';
import { CommandError, flag, type Args, type Out } from './cli';
import { parseMysqlInserts, type SqlValue } from './importOldNews';

/* `import_old_site_events <dump.sql> [--dry-run]` ✳ (03.12.2026, «ТЗ новый сайт» §13 «Перенос данных»; SITE.md) —
   календарь старого сайта (таблица `events` дампа Laravel) в события календаря сайта (`site_event`).

   В дампе 599 строк: 2017–2018 и 2025–2026 годы, у 12 нет даты начала — они не переносятся. Строка старого сайта —
   название (ru), даты, место (`desc_ru` — JSON `{"location": …}`), опубликована ли. Категория — правило
   `inferCategory` по названию и «юношеские / г.р. / кадеты / юниоры» → «Молодёжные»; регион — регион Казахстана,
   если место его называет («г. Алматы» → «Алматы»), иначе место как есть (страна). Ключа источника у `site_event`
   нет, поэтому повторный запуск узнаёт перенесённое по названию и дате начала и обновляет, а не дублирует. Турниры,
   которые ведёт платформа, в старом календаре тоже есть — дубли с ними команда не ищет: снять лишнее —
   администратору («Календарь сайта»). */

type OldEvent = { title: string; startsOn: string; endsOn: string | null; place: string; region: string; category: SiteCategory; published: boolean };

const day = (v: SqlValue) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v !== '0000-00-00' ? v : null);

/** Областные центры → область (список наш, по делению после 2022 года): старый календарь пишет город. */
const CENTERS: Record<string, string> = {
  кокшетау: 'Акмолинская область', актобе: 'Актюбинская область', конаев: 'Алматинская область', атырау: 'Атырауская область',
  'усть-каменогорск': 'Восточно-Казахстанская область', тараз: 'Жамбылская область', талдыкорган: 'Жетысуская область',
  уральск: 'Западно-Казахстанская область', караганда: 'Карагандинская область', костанай: 'Костанайская область',
  кызылорда: 'Кызылординская область', актау: 'Мангистауская область', павлодар: 'Павлодарская область',
  петропавловск: 'Северо-Казахстанская область', туркестан: 'Туркестанская область', жезказган: 'Улытауская область', семей: 'Абайская область',
};

/** Регион Казахстана по месту старого сайта: «г. Алматы», «г.Астана», «г. Кызылорда», «Карагандинская обл.». */
export function regionOf(place: string): string | null {
  const p = place.replace(/^г\.\s*/i, '').replace(/\s+обл\.?$/i, ' область').trim().toLowerCase();
  return REGIONS.find((r) => r.toLowerCase() === p) ?? CENTERS[p] ?? null;
}

export function oldEventOf(row: Record<string, SqlValue>): OldEvent | null {
  const title = String(row.name_ru ?? '').trim().replace(/\s+/g, ' ');
  const startsOn = day(row.begin);
  if (!title || !startsOn) return null;
  let place = '';
  try {
    place = String((JSON.parse(String(row.desc_ru ?? '{}')) as { location?: string }).location ?? '').trim();
  } catch {
    place = '';
  }
  const endsOn = day(row.ending);
  const youth = /юнош|кадет|юниор|г\.\s?р\.|года рождения|молод/i.test(title);
  const inferred = inferCategory(title, null);
  return {
    title: title.slice(0, 500), startsOn, endsOn: endsOn && endsOn >= startsOn ? endsOn : null, place: place.slice(0, 200),
    region: (regionOf(place) ?? place).slice(0, 100), category: inferred === 'other' && youth ? 'youth' : inferred, published: Number(row.published) === 1,
  };
}

export async function importOldEvents(x: Exec, args: Args, files: string[], out: Out) {
  if (files.length !== 1) throw new CommandError('Укажите файл дампа: import_old_site_events dump.sql');
  const rows = parseMysqlInserts(readFileSync(files[0], 'utf8'), 'events');
  const events = rows.map(oldEventOf).filter((e): e is OldEvent => !!e);
  out(`Строк в дампе: ${rows.length}, с датой и названием: ${events.length}`);
  if (flag(args, 'dry-run')) {
    const by: Record<string, number> = {};
    for (const e of events) by[e.category] = (by[e.category] ?? 0) + 1;
    out(`По категориям: ${JSON.stringify(by)}`);
    return;
  }
  let created = 0;
  let updated = 0;
  for (const e of events) {
    const [same] = await x.select({ id: siteEvent.id }).from(siteEvent).where(and(eq(siteEvent.title, e.title), eq(siteEvent.startsOn, e.startsOn)));
    const values = { endsOn: e.endsOn, place: e.place, region: e.region, category: e.category, isPublished: e.published, updatedAt: new Date().toISOString() };
    if (same) {
      await x.update(siteEvent).set(values).where(eq(siteEvent.id, same.id));
      updated += 1;
    } else {
      await x.insert(siteEvent).values({ id: randomUUID(), title: e.title, startsOn: e.startsOn, ...values });
      created += 1;
    }
  }
  out(`Заведено: ${created}, обновлено: ${updated}`);
}
