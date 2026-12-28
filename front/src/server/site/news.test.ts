import { desc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { POST as readersPost } from '../../../app/api/site/news/readers/route';
import { db } from '../db/client';
import { auditEntry } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { newsArticle, newsFeed, slugify } from './news';
import * as routes from './newsRoutes';

/* Новости сайта ✳ (30.11.2026, news.ts, newsRoutes.ts; SITE.md «Новости»). */

withTestDatabase(['users_user', 'users_role', 'site_news', 'audit_entry']);

async function world() {
  const admin = await makeUser({ name: 'Администратор', roles: ['federation_admin'] });
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const create = (body: Record<string, unknown>, who = admin.id) => callJson(routes.createRoute, { user: who, method: 'POST', body });
  const publish = (id: string, published: boolean, who = admin.id) => callJson(routes.publishRoute, { user: who, method: 'POST', body: { published }, params: { id } });
  return { admin, chair, create, publish };
}

const lastAudit = async () => (await db().select().from(auditEntry).orderBy(desc(auditEntry.id)).limit(1))[0];

describe('slugify', () => {
  it('transliterates Russian and Kazakh titles', () => {
    expect(slugify('Кубок РК — 2026: итоги!')).toBe('kubok-rk-2026-itogi');
    expect(slugify('Қазақстан жасөспірімдері')).toBe('qazaqstan-zhasospirimderi');
    expect(slugify('!!!')).toBe('news');
  });
});

describe('only the federation admin manages news', () => {
  it('a GSK chairman and a guest are refused', async () => {
    const w = await world();
    expect((await w.create({ title: 'Т', published_on: '2026-11-30' }, w.chair.id)).status).toBe(403);
    expect((await callJson(routes.listRoute, {})).status).toBe(401);
  });
});

describe('a new item is a draft until published', () => {
  it('drafts are not on the site; publishing shows them, unpublishing hides them again', async () => {
    const w = await world();
    const r = await w.create({ title: 'Кубок РК', published_on: '2026-11-30', lead: 'Анонс', body: 'Первый абзац\n\nВторой' });
    expect(r.status).toBe(201);
    expect(r.data).toMatchObject({ slug: 'kubok-rk', is_published: false, body: 'Первый абзац\n\nВторой' });
    expect(await newsArticle(db(), 'kubok-rk')).toBeNull();
    expect((await newsFeed(db(), { page: 1, pageSize: 10 })).count).toBe(0);

    expect((await w.publish(r.data.id, true)).data.is_published).toBe(true);
    const article = await newsArticle(db(), 'kubok-rk');
    expect(article?.body).toBe('<p>Первый абзац</p>\n<p>Второй</p>');
    expect(article?.lead).toBe('Анонс');
    expect(await lastAudit()).toMatchObject({ action: 'news_published', category: 'site', objectLabel: 'Кубок РК', actorRole: 'federation_admin' });

    expect((await w.publish(r.data.id, false)).data.is_published).toBe(false);
    expect(await newsArticle(db(), 'kubok-rk')).toBeNull();
    expect((await lastAudit()).action).toBe('news_unpublished');
  });

  it('publishing twice writes one audit row', async () => {
    const w = await world();
    const r = await w.create({ title: 'Один раз', published_on: '2026-11-30' });
    await w.publish(r.data.id, true);
    await w.publish(r.data.id, true);
    expect((await db().select().from(auditEntry).where(eq(auditEntry.action, 'news_published'))).length).toBe(1);
  });
});

describe('fields', () => {
  it('title and date are required; a taken slug gets a suffix and stays on rename', async () => {
    const w = await world();
    const bad = await w.create({ title: ' ', published_on: '30.11.2026' });
    expect(bad.status).toBe(400);
    expect(Object.keys(bad.data).sort()).toEqual(['published_on', 'title']);
    const a = await w.create({ title: 'Итоги', published_on: '2026-11-01' });
    const b = await w.create({ title: 'Итоги', published_on: '2026-11-02' });
    expect(b.data.slug).toBe('itogi-2');
    const renamed = await callJson(routes.updateRoute, { user: w.admin.id, method: 'PATCH', body: { title: 'Итоги сезона' }, params: { id: a.data.id } });
    expect(renamed.data).toMatchObject({ title: 'Итоги сезона', slug: 'itogi' });
  });

  it('language versions are one post in the list, published together from it', async () => {
    const w = await world();
    const ru = await w.create({ title: 'Сезон завершился', published_on: '2026-12-27' });
    const kz = await w.create({ title: 'Маусым аяқталды', published_on: '2026-12-28', lang: 'kz', story: ru.data.id });
    await w.create({ title: 'Другая', published_on: '2026-12-01' });
    expect((await w.create({ title: 'Екінші', published_on: '2026-12-28', lang: 'kz', story: ru.data.id })).data.lang).toEqual(['Версия на этом языке уже есть.']);

    const list = async (query = '') => (await callJson(routes.listRoute, { user: w.admin.id, url: 'http://test/api/site/news/' + query })).data;
    const all = await list();
    expect(all.count).toBe(2);
    expect(all.totals).toEqual({ published: 0, draft: 2 });
    expect(all.results.map((n: { title: string }) => n.title)).toEqual(['Сезон завершился', 'Другая']);
    // Поиск по казахскому заголовку находит ту же новость; отбор по языку — саму версию.
    expect((await list('?q=' + encodeURIComponent('маусым'))).results.map((n: { id: string }) => n.id)).toEqual([ru.data.id]);
    expect((await list('?lang=kz')).results.map((n: { id: string }) => n.id)).toEqual([kz.data.id]);

    await w.publish(kz.data.id, true);
    expect((await list('?state=published')).results.map((n: { id: string }) => n.id)).toEqual([ru.data.id]);
    expect(await newsArticle(db(), ru.data.slug)).toBeNull();
    await callJson(routes.publishRoute, { user: w.admin.id, method: 'POST', body: { published: true, all: true }, params: { id: ru.data.id } });
    expect((await newsArticle(db(), ru.data.slug))?.title).toBe('Сезон завершился');
    expect((await list()).totals).toEqual({ published: 1, draft: 1 });

    const detail = await callJson(routes.detailRoute, { user: w.admin.id, params: { id: kz.data.id } });
    expect(detail.data.versions.map((v: { lang: string }) => v.lang)).toEqual(['ru', 'kz']);
  });

  it('the feed is newest first, Russian only, searchable by title', async () => {
    const w = await world();
    for (const [title, day, lang] of [['Старая', '2025-01-01', 'ru'], ['Новая', '2026-11-29', 'ru'], ['Қазақша', '2026-11-30', 'kz']] as const) {
      const r = await w.create({ title, published_on: day, lang });
      await w.publish(r.data.id, true);
    }
    const feed = await newsFeed(db(), { page: 1, pageSize: 10 });
    expect(feed.results.map((n) => n.title)).toEqual(['Новая', 'Старая']);
    expect((await newsFeed(db(), { page: 1, pageSize: 10, q: 'стар' })).results.map((n) => n.title)).toEqual(['Старая']);
    // Казахская — не в ленте, но по прямому адресу открывается.
    expect((await newsArticle(db(), 'qazaqsha'))?.title).toBe('Қазақша');
  });

  it('deleting is logged and removes the item', async () => {
    const w = await world();
    const r = await w.create({ title: 'Удалить', published_on: '2026-11-30' });
    await w.publish(r.data.id, true);
    expect((await callJson(routes.deleteRoute, { user: w.admin.id, method: 'DELETE', params: { id: r.data.id } })).status).toBe(204);
    expect(await newsArticle(db(), 'udalit')).toBeNull();
    expect(await lastAudit()).toMatchObject({ action: 'news_deleted', objectLabel: 'Удалить' });
  });

  it('readers: only a published item counts, and counting is not an edit', async () => {
    const w = await world();
    const r = await w.create({ title: 'Читают', published_on: '2026-11-30' });
    const read = () => readersPost(new Request('http://test/api/site/news/readers/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: r.data.slug }) }));
    expect((await read()).status).toBe(204);
    const before = (await w.publish(r.data.id, true)).data;
    expect(before.readers).toBe(0);
    await read();
    await read();
    const after = await callJson(routes.detailRoute, { user: w.admin.id, params: { id: r.data.id } });
    expect([after.data.readers, after.data.updated_at]).toEqual([2, before.updated_at]);
  });
});
