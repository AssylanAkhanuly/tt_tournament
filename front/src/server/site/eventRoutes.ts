import 'server-only';

import { db, type Exec } from '../db/client';
import { json, noContent, notFound, readData } from '../http/drf';
import { adminOnly } from '../users/admin';
import {
  adminEvents, adminTournamentCategories, CategoryError, createEvent, deleteEvent, EventError, eventRow, eventWire, setEventPublished,
  setTournamentCategory, updateEvent,
} from './events';
import { refreshLanding } from './landing';

/* Ручки «Календаря сайта» ✳ (03.12.2026; SITE.md). Только администратору федерации. Гостю ручки не нужны —
   страницы `/calendar`, `/competitions`, `/results` читают базу на сервере. После каждого изменения главная
   пересобирается сразу (`refreshLanding`): на ней «Спортивные мероприятия». */

type IdCtx = { params: Promise<{ id: string }> };

const failed = (e: unknown) => {
  if (e instanceof EventError) return json(e.errors, { status: 400 });
  throw e;
};

const tx = <T>(run: (x: Exec) => Promise<T>) => db().transaction((raw) => run(raw as unknown as Exec));

/** GET /api/site/events/ — все события, свежие первыми. */
export const listRoute = adminOnly(async () => json((await adminEvents(db())).map(eventWire)));

/** POST /api/site/events/ — новое событие (черновик). */
export const createRoute = adminOnly(async (request, _ctx, user) => {
  try {
    const data = await readData(request);
    const row = await tx((x) => createEvent(x, user, data));
    return json(eventWire(row), { status: 201 });
  } catch (e) {
    return failed(e);
  }
});

/** PATCH /api/site/events/<id>/ — правка присланных полей. */
export const updateRoute = adminOnly<IdCtx>(async (request, { params }, user) => {
  const row = await eventRow(db(), (await params).id);
  if (!row) return notFound();
  try {
    const data = await readData(request);
    const saved = await tx((x) => updateEvent(x, user, row, data));
    if (saved.isPublished) refreshLanding();
    return json(eventWire(saved));
  } catch (e) {
    return failed(e);
  }
});

/** DELETE /api/site/events/<id>/ */
export const deleteRoute = adminOnly<IdCtx>(async (_request, { params }, user) => {
  const row = await eventRow(db(), (await params).id);
  if (!row) return notFound();
  await tx((x) => deleteEvent(x, user, row));
  refreshLanding();
  return noContent();
});

/** POST /api/site/events/<id>/publish/ `{published: true|false}` */
export const publishRoute = adminOnly<IdCtx>(async (request, { params }, user) => {
  const row = await eventRow(db(), (await params).id);
  if (!row) return notFound();
  const on = (await readData(request)).published;
  if (typeof on !== 'boolean') return json({ published: ['Укажите true или false.'] }, { status: 400 });
  const saved = await tx((x) => setEventPublished(x, user, row, on));
  refreshLanding();
  return json(eventWire(saved));
});

/** GET /api/site/tournament-categories/ — турниры платформы с категорией сайта (выбранной или выведенной). */
export const categoriesRoute = adminOnly(async () => json(await adminTournamentCategories(db())));

/** PUT /api/site/tournament-categories/<id>/ `{category: "cup" | null}` — null возвращает «Авто». */
export const categorySetRoute = adminOnly<IdCtx>(async (request, { params }, user) => {
  const id = (await params).id;
  const category = (await readData(request)).category ?? null;
  try {
    const done = await tx((x) => setTournamentCategory(x, user, id, category));
    if (!done) return notFound();
    refreshLanding();
    return json({ id, category: done.category });
  } catch (e) {
    if (e instanceof CategoryError) return json({ category: [e.message] }, { status: 400 });
    throw e;
  }
});
