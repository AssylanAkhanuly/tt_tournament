import 'server-only';

import path from 'node:path';

import type { User } from '../auth/session';
import { db, type Exec } from '../db/client';
import { json, noContent, notFound, readData } from '../http/drf';
import { remove, save } from '../files/storage';
import { siteAdminOnly } from '../users/admin';
import { ContentError, createRow, deleteRow, getRow, listRows, moveRow, publishRow, setImage, updateRow, type Collection, type ContentRow } from './collection';
import { refreshLanding } from './landing';

/* Ручки списков контента сайта ✳ (03.12.2026, SITE.md «Руководство, партнёры, баннер…»): одни на руководство,
   партнёров и баннеры — `collectionRoutes(вид, строка-наружу)` собирает набор, файлы `app/api/site/<вид>/…` только
   раскладывают его по адресам. Только администратору федерации: он один ведёт публичную часть сайта (ROLES.md
   §1). Гостю ручки не нужны — страницы сайта читают базу на сервере.

   GET/POST `…/`, GET/PATCH/DELETE `…/<id>/`, POST `…/<id>/publish/` `{published}`, POST/DELETE `…/<id>/image/`
   (форма, поле `image`), POST `…/<id>/move/` `{delta: -1|1}`. Изменение опубликованного пересобирает главную. */

type IdCtx = { params: Promise<{ id: string }> };

const IMAGE = new Set(['.jpg', '.jpeg', '.png', '.webp']);
/** Наш предел, подлежит утверждению: как у обложки новости — снимок с телефона помещается. */
const MAX_IMAGE = 8 * 1024 * 1024;

const tx = <T>(run: (x: Exec) => Promise<T>) => db().transaction((raw) => run(raw as unknown as Exec));

/** Загруженный нами файл (а не адрес старого сайта) — его можно удалять. */
const ownFile = (name: string, dir: string) => name.startsWith(dir + '/');

export function collectionRoutes<Row extends ContentRow>(c: Collection<Row>, wire: (row: Row) => unknown) {
  const failed = (e: unknown) => {
    if (e instanceof ContentError) return json(e.errors, { status: 400 });
    throw e;
  };
  const image = (row: Row) => String((row as Record<string, unknown>)[c.imageKey] ?? '');
  const withRow = (run: (row: Row, request: Request, user: User) => Promise<Response>) =>
    siteAdminOnly<IdCtx>(async (request, { params }, user) => {
      const row = await getRow(db(), c, (await params).id);
      return row ? run(row, request, user) : notFound();
    });

  return {
    list: siteAdminOnly(async () => json({ results: (await listRows(db(), c)).map(wire) })),

    create: siteAdminOnly(async (request) => {
      try {
        return json(wire(await createRow(db(), c, await readData(request))), { status: 201 });
      } catch (e) {
        return failed(e);
      }
    }),

    detail: withRow(async (row) => json(wire(row))),

    update: withRow(async (row, request) => {
      try {
        const saved = await updateRow(db(), c, row, await readData(request));
        if (saved.isPublished) refreshLanding();
        return json(wire(saved));
      } catch (e) {
        return failed(e);
      }
    }),

    remove: withRow(async (row, _request, user) => {
      await tx((x) => deleteRow(x, c, user, row));
      if (ownFile(image(row), c.dir)) await remove(image(row));
      refreshLanding();
      return noContent();
    }),

    publish: withRow(async (row, request, user) => {
      const on = (await readData(request)).published;
      if (typeof on !== 'boolean') return json({ published: ['Укажите true или false.'] }, { status: 400 });
      const saved = await tx((x) => publishRow(x, c, user, row, on));
      refreshLanding();
      return json(wire(saved));
    }),

    move: withRow(async (row, request) => {
      const delta = (await readData(request)).delta;
      if (delta !== 1 && delta !== -1) return json({ delta: ['Укажите -1 или 1.'] }, { status: 400 });
      const all = await tx((x) => moveRow(x, c, row, delta));
      if (row.isPublished) refreshLanding();
      return json({ results: all.map(wire) });
    }),

    imagePost: withRow(async (row, request) => {
      const file = await request.formData().then((f) => f.get('image'), () => null);
      if (!(file instanceof File)) return json({ image: ['Файл не передан.'] }, { status: 400 });
      if (!IMAGE.has(path.extname(file.name).toLowerCase())) return json({ image: ['Изображение — JPG, PNG или WebP.'] }, { status: 400 });
      if (file.size > MAX_IMAGE) return json({ image: ['Изображение — не больше 8 МБ.'] }, { status: 400 });
      const name = await save(c.dir, file.name, new Uint8Array(await file.arrayBuffer()));
      if (ownFile(image(row), c.dir)) await remove(image(row));
      const saved = await setImage(db(), c, row, name);
      if (saved.isPublished) refreshLanding();
      return json(wire(saved));
    }),

    imageDelete: withRow(async (row) => {
      if (ownFile(image(row), c.dir)) await remove(image(row));
      const saved = await setImage(db(), c, row, '');
      if (saved.isPublished) refreshLanding();
      return json(wire(saved));
    }),
  };
}
