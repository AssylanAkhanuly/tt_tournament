import 'server-only';

import { and, gte, inArray, isNull, lte, or, type SQL } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { ratingRatingprofile as profiles } from '../db/schema';

/* Возраст спортсмена против возрастной категории соревнования ✳ (15.09.2026; перенос back/rating/ages.py).
   Категория — диапазон дат рождения, границы включительно. Без даты рождения — по году (наше допущение,
   QUESTIONS 5.17); нет ни даты, ни года — в категорию не попадает. Правило одно, запросом к базе. */

export interface AgeCategory { id: number; name: string; bornFrom: string; bornTo: string }

/** «2009-01-01» → та же строка, если это настоящий день; иначе null. */
export function parseDate(value: unknown): string | null {
  const s = String(value ?? '').trim();
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${m[1]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function bornBetween(bornFrom: string, bornTo: string): SQL {
  return or(
    and(gte(profiles.birthDate, bornFrom), lte(profiles.birthDate, bornTo)),
    and(isNull(profiles.birthDate), gte(profiles.birthYear, Number(bornFrom.slice(0, 4))), lte(profiles.birthYear, Number(bornTo.slice(0, 4)))),
  )!;
}

export const anyCategory = (categories: AgeCategory[]) => or(...categories.map((c) => bornBetween(c.bornFrom, c.bornTo)))!;

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;

/** Подпись категории без названия: «01.01.1977 — 31.12.1986». */
export const ageLabel = (bornFrom: string, bornTo: string) => `${dmy(bornFrom)} — ${dmy(bornTo)}`;

export const categoryLabel = (c: AgeCategory) => c.name || ageLabel(c.bornFrom, c.bornTo);

/** В какие категории турнира попадает каждый спортсмен: {user_id: [id категории]}. */
export async function membership(x: Exec, categories: AgeCategory[], userIds: string[]): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  if (!userIds.length) return out;
  for (const c of categories) {
    const fits = await x.select({ userId: profiles.userId }).from(profiles)
      .where(and(inArray(profiles.userId, userIds), bornBetween(c.bornFrom, c.bornTo)));
    for (const { userId } of fits) out.set(userId, [...(out.get(userId) ?? []), c.id]);
  }
  return out;
}
