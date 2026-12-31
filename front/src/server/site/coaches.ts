import 'server-only';

import { asc, eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteCoach } from '../db/schema';
import { ContentError, fieldsOf, imageUrl, text, type Collection, type Errors } from './collection';

/* Тренеры на сайте ✳ (31.12.2026, просьба федерации: «тренеров пока собираем»; SITE.md «Тренеры»): карточки ведёт технический админ,
   порядок — его. Отдельно от ролей платформы: карточка на сайте не даёт человеку доступа. */

export type CoachRow = typeof siteCoach.$inferSelect;

function clean(data: Record<string, unknown>, partial: boolean): Partial<CoachRow> {
  const errors: Errors = {};
  const has = fieldsOf(data, partial);
  const out: Partial<CoachRow> = {};
  if (has('last_name')) out.lastName = text(data, 'last_name', { max: 100, required: 'Укажите фамилию.', label: 'Фамилия' }, errors);
  if (has('first_name')) out.firstName = text(data, 'first_name', { max: 150, label: 'Имя и отчество' }, errors);
  if (has('position')) out.position = text(data, 'position', { max: 200, label: 'Должность' }, errors);
  if (Object.keys(errors).length) throw new ContentError(errors);
  return out;
}

const nameOf = (r: CoachRow) => [r.lastName, r.firstName].filter(Boolean).join(' ');

export const coaches: Collection<CoachRow> = {
  objectType: 'site_coach',
  table: siteCoach,
  columns: { id: siteCoach.id, order: siteCoach.sort, createdAt: siteCoach.createdAt },
  orderKey: 'sort',
  imageKey: 'photo',
  dir: 'site/coaches',
  clean,
  label: nameOf,
  actions: { published: 'coach_published', unpublished: 'coach_unpublished', deleted: 'coach_deleted' },
};

/** Строка для кабинета. */
export const coachWire = (r: CoachRow) => ({
  id: r.id, last_name: r.lastName, first_name: r.firstName, position: r.position,
  image_url: imageUrl(r.photo), is_published: r.isPublished, order: r.sort, updated_at: new Date(r.updatedAt).toISOString(),
});

export type CoachCard = { id: string; name: string; position: string; photo: string | null };

/** Карточки сайта: только опубликованные, в порядке админа. */
export async function publishedCoaches(x: Exec): Promise<CoachCard[]> {
  const rows = await x.select().from(siteCoach).where(eq(siteCoach.isPublished, true)).orderBy(asc(siteCoach.sort), asc(siteCoach.createdAt));
  return rows.map((r) => ({ id: r.id, name: nameOf(r), position: r.position, photo: imageUrl(r.photo) }));
}
