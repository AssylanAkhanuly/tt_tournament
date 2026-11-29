import 'server-only';

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { eq, like } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { ratingRatingprofile as profiles, usersUser } from '../db/schema';
import { nowMicro } from '../http/drf';
import * as engine from '../rating/engine';
import { getOrCreateProfile } from '../rating/services';
import type { Args, Out } from './cli';

/* Загрузка состава сборной РК в рейтинговые карточки ✳ (перенос rating/management/commands/import_roster.py —
   29.11.2026). Список федерации — СОСТАВ, а не рейтинг-лист: значений и матчей в нём нет, есть звание. По
   таблице п. 6 Положения опора только у двух званий (КМС = 40,00, МС = 50,00; в файле — поле `start`), все
   остальные входят новыми со старта 1,00 (п. 6.1) — это следствие документа, а не наш выбор. Исходник
   обезличен (ИИН в нём нет). */

const PREFIX = '+7798000';
const FILE = path.resolve(process.cwd(), '..', 'docs', 'refs', 'sostav-sbornoy-rk-2026.json');

interface Row { n: number; surname: string; name: string; patronymic: string; sex: string; birth_year: number | null; title: string; start: number | null; place: number; region: string }

/** `import_roster [--file путь.json] [--reset]`. */
export async function importRoster(x: Exec, a: Args, out: Out) {
  const roster = JSON.parse(readFileSync(a.file ?? FILE, 'utf8')) as Row[];
  if (a.reset === 'true') await x.delete(usersUser).where(like(usersUser.phone, `${PREFIX}%`));
  const noStart: [string, string, number][] = [];
  for (const row of roster) {
    const fio = [row.surname, row.name, row.patronymic].filter(Boolean).join(' ');
    const phone = PREFIX + String(row.n).padStart(3, '0');
    let [user] = await x.select().from(usersUser).where(eq(usersUser.phone, phone));
    if (!user) {
      [user] = await x.insert(usersUser).values({
        id: crypto.randomUUID(), phone, name: fio, email: null, password: '', isActive: true, isStaff: false, isSuperuser: false, createdAt: nowMicro(), avatar: null,
      }).returning();
    }
    if ((await x.select({ id: profiles.id }).from(profiles).where(eq(profiles.userId, user.id))).length) continue;
    const common = { region: row.region, sex: row.sex, birthYear: row.birth_year ?? undefined };
    if (row.start !== null) await getOrCreateProfile(x, user.id, { origin: engine.ORIGIN_LEGACY, legacy: row.start, ...common });
    else {
      // Звания нет в таблице п. 6 — значит и значения нет: новый со старта 1,00 (п. 6.1).
      await getOrCreateProfile(x, user.id, { origin: engine.ORIGIN_NEW, ...common });
      noStart.push([fio, row.title, row.place]);
    }
  }
  const loaded = (await x.select({ id: profiles.id }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId)).where(like(usersUser.phone, `${PREFIX}%`))).length;
  out(`Загружено карточек: ${loaded}`);
  out(`Со стартом по п. 6 (МС или КМС): ${loaded - noStart.length}`);
  out(`Без опоры в Положении — вошли с 1,00: ${noStart.length}`);
  for (const [fio, title, place] of noStart) out(`  ${fio.padEnd(34)} ${title.padEnd(20)} чемпионат РК: ${place} место`);
}
