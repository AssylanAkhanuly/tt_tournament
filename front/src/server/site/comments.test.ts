import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { auditEntry, siteComment } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import * as routes from './commentRoutes';
import { PER_WINDOW } from './comments';
import * as news from './newsRoutes';

/* Комментарии читателей под новостью ✳ (12.12.2026, comments.ts; SITE.md «Комментарии»): читают все, пишут вошедшие. */

withTestDatabase(['users_user', 'users_role', 'site_news', 'site_comment', 'audit_entry']);

async function world() {
  const admin = await makeUser({ name: 'Администратор', roles: ['federation_admin'] });
  const reader = await makeUser({ name: 'Читатель', email: 'reader@example.kz', roles: [] });
  const other = await makeUser({ name: 'Второй читатель', roles: [] });
  const id = (await callJson(news.createRoute, { user: admin.id, body: { title: 'Кубок РК', published_on: '2026-12-12' } })).data.id as string;
  const publish = (on: boolean) => callJson(news.publishRoute, { user: admin.id, method: 'POST', body: { published: on }, params: { id } });
  const add = (who: string | null, text: string, parent: string | null = null) => callJson(routes.createRoute, { user: who, method: 'POST', body: { news: id, text, parent } });
  const list = (who: string | null) => callJson(routes.listRoute, { user: who, url: `http://test/api/site/comments/?news=${id}` });
  const remove = (who: string | null, comment: string) => callJson(routes.deleteRoute, { user: who, method: 'DELETE', params: { id: comment } });
  return { admin, reader, other, id, publish, add, list, remove };
}

describe('who can read and write', () => {
  it('any signed-in person writes and a guest sees it at once; a guest cannot write', async () => {
    const w = await world();
    await w.publish(true);
    expect((await w.add(null, 'Аноним')).status).toBe(401);
    expect((await w.add(w.reader.id, '  Отличный турнир!  ')).status).toBe(201);
    const seen = await w.list(null);
    expect(seen.data).toMatchObject([{ text: 'Отличный турнир!', author: 'Читатель', parent: null, can_delete: false }]);
    // Наружу — только имя и фото: ни id, ни почты.
    expect(Object.keys(seen.data[0]).sort()).toEqual(['author', 'avatar', 'can_delete', 'created_at', 'id', 'parent', 'text']);
    expect(JSON.stringify(seen.data)).not.toMatch(new RegExp(w.reader.id + '|reader@example'));
  });

  it('a draft takes no comments, even from the admin; an unpublished item hides them from everyone else', async () => {
    const w = await world();
    expect((await w.add(w.admin.id, 'Проверить даты')).status).toBe(404);
    expect((await w.list(w.reader.id)).status).toBe(404);
    await w.publish(true);
    await w.add(w.reader.id, 'Привет');
    await w.publish(false);
    expect((await w.list(null)).status).toBe(404);
    expect((await w.list(w.admin.id)).data).toHaveLength(1);
  });
});

describe('threads and limits', () => {
  it('a reply to a reply joins the same thread; the admin list counts them', async () => {
    const w = await world();
    await w.publish(true);
    const root = (await w.add(w.reader.id, 'Где трансляция?')).data[0];
    const reply = (await w.add(w.other.id, 'На YouTube', root.id)).data[1];
    const deep = (await w.add(w.reader.id, 'Спасибо', reply.id)).data[2];
    expect([reply.parent, deep.parent]).toEqual([root.id, root.id]);
    expect((await callJson(news.listRoute, { user: w.admin.id })).data.results[0].comments).toBe(3);
  });

  it('empty, oversized and too frequent comments are refused; others are not affected', async () => {
    const w = await world();
    await w.publish(true);
    expect(await w.add(w.reader.id, '   ')).toMatchObject({ status: 400, data: { detail: 'Напишите комментарий.' } });
    expect((await w.add(w.reader.id, 'я'.repeat(2001))).status).toBe(400);
    for (let i = 0; i < PER_WINDOW; i++) expect((await w.add(w.reader.id, 'Раз ' + i)).status).toBe(201);
    expect((await w.add(w.reader.id, 'Ещё')).status).toBe(429);
    expect((await w.add(w.other.id, 'А я могу')).status).toBe(201);
  });
});

describe('deletion', () => {
  it('the author deletes their own without a log entry; a stranger cannot; replies go with it', async () => {
    const w = await world();
    await w.publish(true);
    const root = (await w.add(w.reader.id, 'Вопрос')).data[0];
    await w.add(w.other.id, 'Ответ', root.id);
    expect((await w.remove(null, root.id)).status).toBe(401);
    expect((await w.remove(w.other.id, root.id)).status).toBe(404);
    expect((await w.list(w.reader.id)).data.map((c: { can_delete: boolean }) => c.can_delete)).toEqual([true, false]);
    expect((await w.remove(w.reader.id, root.id)).status).toBe(204);
    expect((await w.list(null)).data).toEqual([]);
    expect(await db().select().from(auditEntry).where(eq(auditEntry.action, 'news_comment_deleted'))).toHaveLength(0);
  });

  it('the admin deletes anyone’s, and the log keeps what it said', async () => {
    const w = await world();
    await w.publish(true);
    const c = (await w.add(w.reader.id, 'Реклама')).data[0];
    expect((await w.remove(w.admin.id, c.id)).status).toBe(204);
    const [log] = await db().select().from(auditEntry).where(eq(auditEntry.action, 'news_comment_deleted'));
    expect(log).toMatchObject({ actorId: w.admin.id, objectLabel: 'Кубок РК', details: [{ label: 'Читатель', before: 'Реклама', after: null }] });
  });

  it('deleting the news removes its comments', async () => {
    const w = await world();
    await w.publish(true);
    await w.add(w.reader.id, 'Вопрос');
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
