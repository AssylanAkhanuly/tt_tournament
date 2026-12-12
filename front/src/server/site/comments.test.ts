import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { siteComment } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import * as routes from './commentRoutes';
import * as news from './newsRoutes';

/* Комментарии к материалам сайта ✳ (12.12.2026, comments.ts; SITE.md «Новости»). */

withTestDatabase(['users_user', 'users_role', 'site_news', 'site_comment', 'audit_entry']);

async function world() {
  const admin = await makeUser({ name: 'Администратор', roles: ['federation_admin'] });
  const other = await makeUser({ name: 'Второй администратор', roles: ['federation_admin'] });
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const id = (await callJson(news.createRoute, { user: admin.id, body: { title: 'Кубок РК', published_on: '2026-12-12' } })).data.id as string;
  const add = (who: string, text: string, parent: string | null = null) => callJson(routes.createRoute, { user: who, body: { type: 'news', id, text, parent } });
  const list = (who: string | null) => callJson(routes.listRoute, { user: who, url: `http://test/api/site/comments/?type=news&id=${id}` });
  const remove = (who: string, comment: string) => callJson(routes.deleteRoute, { user: who, method: 'DELETE', params: { id: comment } });
  return { admin, other, chair, id, add, list, remove };
}

describe('comments are for federation admins only', () => {
  it('a guest and a GSK chairman are refused; an unknown item is not found', async () => {
    const w = await world();
    expect((await w.list(null)).status).toBe(401);
    expect((await w.add(w.chair.id, 'Привет')).status).toBe(403);
    const missing = await callJson(routes.createRoute, { user: w.admin.id, body: { type: 'news', id: '00000000-0000-0000-0000-000000000000', text: 'Т' } });
    expect(missing.status).toBe(404);
    expect(await db().select().from(siteComment)).toHaveLength(0);
  });
});

describe('threads', () => {
  it('a reply to a reply joins the same thread, and the list counts comments of the item', async () => {
    const w = await world();
    const root = (await w.add(w.admin.id, '  Поправить дату?  ')).data[0];
    expect(root).toMatchObject({ text: 'Поправить дату?', parent: null, mine: true, author: 'Администратор' });
    const reply = (await w.add(w.other.id, 'Да', root.id)).data[1];
    const deep = (await w.add(w.admin.id, 'Готово', reply.id)).data[2];
    expect([reply.parent, deep.parent]).toEqual([root.id, root.id]);
    const page = await callJson(news.listRoute, { user: w.admin.id });
    expect(page.data.results[0].comments).toBe(3);
  });

  it('empty and oversized texts are refused', async () => {
    const w = await world();
    expect(await w.add(w.admin.id, '   ')).toMatchObject({ status: 400, data: { detail: 'Напишите комментарий.' } });
    expect((await w.add(w.admin.id, 'я'.repeat(2001))).status).toBe(400);
  });
});

describe('deletion', () => {
  it('only the author deletes a comment, and its replies go with it', async () => {
    const w = await world();
    const root = (await w.add(w.admin.id, 'Вопрос')).data[0];
    await w.add(w.other.id, 'Ответ', root.id);
    expect((await w.remove(w.other.id, root.id)).status).toBe(404);
    expect((await w.remove(w.admin.id, root.id)).status).toBe(204);
    expect((await w.list(w.admin.id)).data).toEqual([]);
  });

  it('deleting the news removes its comments', async () => {
    const w = await world();
    await w.add(w.admin.id, 'Вопрос');
    expect((await callJson(news.deleteRoute, { user: w.admin.id, method: 'DELETE', params: { id: w.id } })).status).toBe(204);
    expect(await db().select().from(siteComment)).toHaveLength(0);
  });
});

describe('the news editor sends HTML', () => {
  it('body_html keeps allowed formatting and drops scripts and handlers', async () => {
    const w = await world();
    const r = await callJson(news.updateRoute, { user: w.admin.id, method: 'PATCH', params: { id: w.id }, body: { body_html: '<h2 onclick="x()">Итоги</h2><p><strong>Счёт</strong><script>alert(1)</script></p>' } });
    expect(r.data.body_html).toBe('<h2>Итоги</h2><p><strong>Счёт</strong></p>');
  });
});
