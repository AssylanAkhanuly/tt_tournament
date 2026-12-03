import 'server-only';

import { asc, eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteLeader } from '../db/schema';
import { ContentError, fieldsOf, imageUrl, text, type Collection, type Errors } from './collection';

/* Руководство федерации ✳ (03.12.2026, «ТЗ новый сайт» — «Руководство Федерации»: фото, имя и фамилия,
   должность, краткая биография; «администратор добавляет, редактирует и удаляет карточки»; SITE.md). Как у
   ttfrk.kz: фамилия отдельной строкой, под ней имя и отчество. Порядок на странице — порядок администратора
   (президент первым), а не алфавит. */

export type LeaderRow = typeof siteLeader.$inferSelect;

/** Предел биографии — наш (на карточке она краткая; ТЗ числа не даёт). */
const BIO_MAX = 2000;

function clean(data: Record<string, unknown>, partial: boolean): Partial<LeaderRow> {
  const errors: Errors = {};
  const has = fieldsOf(data, partial);
  const out: Partial<LeaderRow> = {};
  if (has('last_name')) out.lastName = text(data, 'last_name', { max: 100, required: 'Укажите фамилию.', label: 'Фамилия' }, errors);
  if (has('first_name')) out.firstName = text(data, 'first_name', { max: 150, label: 'Имя и отчество' }, errors);
  if (has('position')) out.position = text(data, 'position', { max: 200, label: 'Должность' }, errors);
  if (has('bio')) out.bio = text(data, 'bio', { max: BIO_MAX, label: 'Биография' }, errors);
  if (Object.keys(errors).length) throw new ContentError(errors);
  return out;
}

export const leaders: Collection<LeaderRow> = {
  objectType: 'site_leader',
  table: siteLeader,
  columns: { id: siteLeader.id, order: siteLeader.sort, createdAt: siteLeader.createdAt },
  orderKey: 'sort',
  imageKey: 'photo',
  dir: 'site/leaders',
  clean,
  label: (r) => [r.lastName, r.firstName].filter(Boolean).join(' '),
  actions: { published: 'leader_published', unpublished: 'leader_unpublished', deleted: 'leader_deleted' },
};

/** Строка для кабинета. */
export const leaderWire = (r: LeaderRow) => ({
  id: r.id, last_name: r.lastName, first_name: r.firstName, position: r.position, bio: r.bio,
  image_url: imageUrl(r.photo), is_published: r.isPublished, order: r.sort, updated_at: new Date(r.updatedAt).toISOString(),
});

export type LeaderCard = { id: string; lastName: string; firstName: string; position: string; bio: string; photo: string | null };

/** Карточки сайта: только опубликованные, в порядке администратора. */
export async function publishedLeaders(x: Exec): Promise<LeaderCard[]> {
  const rows = await x.select().from(siteLeader).where(eq(siteLeader.isPublished, true)).orderBy(asc(siteLeader.sort), asc(siteLeader.createdAt));
  return rows.map((r) => ({ id: r.id, lastName: r.lastName, firstName: r.firstName, position: r.position, bio: r.bio, photo: imageUrl(r.photo) }));
}
