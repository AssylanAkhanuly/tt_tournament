import 'server-only';

import { readFileSync } from 'node:fs';

import { and, eq, inArray, notExists, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { ratingRatingentry, ratingRatingprofile as profiles, tournamentsTournament, usersRole, usersUser } from '../db/schema';
import { applyImport, ListImportError, planImport, plannedLine, type ListColumn } from '../rating/listImport';
import { CommandError, flag, type Args, type Out } from './cli';

/* Команда `import_rating_list` ✳ (перенос rating/management/commands/import_rating_list.py — 29.11.2026).
   Чтение листов, сверка «тот же человек» и заведение живут в `rating/listImport.ts` ✳ (30.11.2026) — их же
   зовёт экран загрузки в кабинете председателя ГСК; здесь только разбор флагов, вывод и снос базы `--wipe`. */

export { nameOf, regionOf, samePersonKey } from '../rating/listImport';

/** `import_rating_list файл.xlsx … [--column rj|ri] [--wipe] [--dry-run] [--update-regions]`. */
export async function importRatingList(x: Exec, a: Args, files: string[], out: Out) {
  if (!files.length) throw new CommandError('Нужен хотя бы один файл .xlsx');
  const columnKey = (a.column ?? 'rj') as ListColumn;
  if (columnKey !== 'rj' && columnKey !== 'ri') throw new CommandError('--column: rj или ri');
  const wipe = flag(a, 'wipe');
  const dryRun = flag(a, 'dry-run');
  const updateRegions = flag(a, 'update-regions');
  const plan = () => planImport(x, files.map((f) => ({ name: f, data: readFileSync(f) })), { column: columnKey, updateRegions });
  // Листы читаются до сноса: битый файл не должен оставить пустую базу.
  const checked = await asCommand(plan);
  if (wipe && dryRun) throw new CommandError('--wipe и --dry-run вместе не бывают');
  if (wipe) await wipeAll(x, out);
  const p = wipe ? await asCommand(plan) : checked;
  if (updateRegions) {
    for (const r of p.regions) out(`  ~ ${r.name}: ${r.region}`);
    out(`Регион проставлен: ${p.regions.length}${dryRun ? ' (ничего не записано)' : ''}`);
  }
  if (dryRun) {
    for (const f of p.fresh) out(plannedLine(f));
    out(`Строк в листах: ${p.rows}, уже есть: ${p.existing}, будет заведено: ${p.fresh.length}. Ничего не записано.`);
    return;
  }
  const made = await applyImport(x, p);
  out(`Строк в листах: ${p.rows}, заведено спортсменов: ${made.length}`);
}

/** Отказ загрузки — ошибкой команды с тем же текстом. */
async function asCommand<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof ListImportError) throw new CommandError(e.message);
    throw e;
  }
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
