import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { desc } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

import { issue } from '../auth/jwt';
import { db } from '../db/client';
import { auditEntry, siteDocumentVersion } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { cookieHeader, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { checkDocumentFile, publicDocuments } from './documents';
import * as routes from './documentRoutes';

/* Документы сайта ✳ (03.12.2026, documents.ts, documentRoutes.ts; SITE.md «Документы и галерея»). */

withTestDatabase(['users_user', 'users_role', 'site_document', 'site_document_version', 'audit_entry']);

beforeAll(() => {
  process.env.MEDIA_ROOT = mkdtempSync(path.join(tmpdir(), 'site-docs-'));
});

const PDF = (text: string) => new TextEncoder().encode(`%PDF-1.4\n${text}\n%%EOF`);
const DOCX = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]);

type Ctx = { params: Promise<Record<string, string>> };
type Handler = (request: Request, ctx: Ctx) => Promise<Response>;

/** Ручка с формой (multipart) — как её шлёт браузер. */
async function callForm(route: Handler, user: string | null, fields: Record<string, string>, file?: { name: string; data: Uint8Array }, params: Record<string, string> = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  if (file) form.set('file', new File([file.data as BlobPart], file.name));
  const jar: Record<string, string> = user ? { access_token: await issue(user, 'access') } : {};
  const r = await route(new Request('http://test/api/x/', { method: 'POST', headers: { Cookie: cookieHeader(jar) }, body: form }), { params: Promise.resolve(params) });
  const text = await r.text();
  return { status: r.status, data: text ? JSON.parse(text) : null };
}

async function world() {
  const admin = await makeUser({ name: 'Администратор', roles: ['federation_admin'] });
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const create = (fields: Record<string, string>, file = { name: 'Положение.pdf', data: PDF('v1') }, who: string = admin.id) =>
    callForm(routes.createRoute as unknown as Handler, who, fields, file);
  const publish = (id: string, published: boolean) => callJson(routes.publishRoute, { user: admin.id, method: 'POST', body: { published }, params: { id } });
  return { admin, chair, create, publish };
}

const lastAudit = async () => (await db().select().from(auditEntry).orderBy(desc(auditEntry.id)).limit(1))[0];

describe('checkDocumentFile', () => {
  it('accepts the TZ formats by extension and signature only', () => {
    expect(checkDocumentFile('a.pdf', PDF('x'))).toBeNull();
    expect(checkDocumentFile('a.DOCX', DOCX)).toBeNull();
    expect(checkDocumentFile('a.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0]))).toBeNull();
    expect(checkDocumentFile('a.png', PDF('x'))).toBe('Файл — PDF, DOC, DOCX, XLS или XLSX.');
    expect(checkDocumentFile('a.pdf', DOCX)).toBe('Файл не похож на PDF.');
    expect(checkDocumentFile('a.pdf', new Uint8Array(20 * 1024 * 1024 + 1).fill(0x25))).toBe('Файл — не больше 20 МБ.');
  });
});

describe('only the federation admin manages documents', () => {
  it('a GSK chairman and a guest are refused', async () => {
    const w = await world();
    expect((await w.create({ title: 'Т', category: 'other', published_on: '2026-12-01' }, undefined, w.chair.id)).status).toBe(403);
    expect((await callJson(routes.listRoute, {})).status).toBe(401);
  });
});

describe('a document is a draft until published and keeps the history of its file', () => {
  it('creates, publishes, replaces the file into versions and downloads both', async () => {
    const w = await world();
    const bad = await w.create({ title: 'Положение', category: 'nope', published_on: '2026-12-01' });
    expect(bad.status).toBe(400);
    expect(bad.data.category).toEqual(['Выберите категорию.']);

    const r = await w.create({ title: 'Положение о Кубке РК', category: 'competition_rules', published_on: '2026-03-15' });
    expect(r.status).toBe(201);
    // Год не указан — год даты.
    expect(r.data).toMatchObject({ category: 'competition_rules', year: 2026, format: 'PDF', fileName: 'Положение.pdf', isPublished: false, versions: [] });
    const id = r.data.id as string;
    expect((await publicDocuments(db(), {})).documents).toHaveLength(0);

    // Черновик гостю не скачать.
    expect((await callJson(routes.downloadRoute, { params: { id } })).status).toBe(404);

    await w.publish(id, true);
    expect((await lastAudit()).action).toBe('document_published');
    const page = await publicDocuments(db(), {});
    expect(page.documents.map((d) => d.title)).toEqual(['Положение о Кубке РК']);
    expect(page.categories).toEqual(['competition_rules']);
    expect(page.years).toEqual([2026]);

    const replaced = await callForm(routes.replaceRoute as unknown as Handler, w.admin.id, {}, { name: 'Положение (ред. 2).pdf', data: PDF('v2') }, { id });
    expect(replaced.status).toBe(200);
    expect(replaced.data.fileName).toBe('Положение (ред. 2).pdf');
    expect(replaced.data.versions).toHaveLength(1);
    expect(replaced.data.versions[0]).toMatchObject({ fileName: 'Положение.pdf', format: 'PDF' });
    expect((await lastAudit()).action).toBe('document_replaced');

    // Гость скачивает новый файл с исходным именем, по ссылке версии — прежний.
    const now = await routes.downloadRoute(new Request(`http://test/api/site/documents/${id}/file/`), { params: Promise.resolve({ id }) });
    expect(now.status).toBe(200);
    expect(now.headers.get('Content-Disposition')).toContain(`filename*=UTF-8''${encodeURIComponent('Положение (ред. 2).pdf')}`);
    expect(await now.text()).toContain('v2');
    const vid = replaced.data.versions[0].id as string;
    const old = await routes.downloadRoute(new Request(`http://test/api/site/documents/${id}/file/?version=${vid}`), { params: Promise.resolve({ id }) });
    expect(await old.text()).toContain('v1');

    // Удаление уносит и версии.
    expect((await callJson(routes.deleteRoute, { user: w.admin.id, method: 'DELETE', params: { id } })).status).toBe(204);
    expect(await db().select().from(siteDocumentVersion)).toHaveLength(0);
    expect((await lastAudit()).action).toBe('document_deleted');
  });
});

describe('document order', () => {
  it('moves only the listed documents, keeps the rest in place and shows guests the same order', async () => {
    const w = await world();
    const ids: Record<string, string> = {};
    for (const [title, category] of [['Г', 'other'], ['В', 'charter'], ['Б', 'other'], ['А', 'charter']] as const) {
      const r = await w.create({ title, category, published_on: '2026-01-01' });
      await w.publish(r.data.id, true);
      ids[title] = r.data.id;
    }
    const titles = async () => (await publicDocuments(db(), {})).documents.map((d) => d.title);
    const order = (list: unknown, who: string = w.admin.id) => callJson(routes.orderRoute, { user: who, method: 'POST', body: { ids: list } });
    // Новый документ встаёт первым.
    expect(await titles()).toEqual(['А', 'Б', 'В', 'Г']);
    expect((await order([ids['Г'], ids['А'], ids['Б'], ids['В']])).status).toBe(200);
    expect(await titles()).toEqual(['Г', 'А', 'Б', 'В']);
    // Внутри папки «Устав» — А и В меняются местами, Г и Б стоят где стояли.
    await order([ids['В'], ids['А']]);
    expect(await titles()).toEqual(['Г', 'В', 'Б', 'А']);
    for (const bad of [[ids['А'], ids['А']], [ids['А'], '00000000-0000-0000-0000-000000000000'], 'А']) expect((await order(bad)).status).toBe(400);
    expect((await order([ids['А'], ids['Г']], w.chair.id)).status).toBe(403);
    expect(await titles()).toEqual(['Г', 'В', 'Б', 'А']);
  });
});

describe('site documents page', () => {
  it('filters by category and year and searches the title', async () => {
    const w = await world();
    for (const [title, category, date] of [
      ['Устав федерации', 'charter', '2020-05-01'],
      ['Антидопинговые правила', 'antidoping', '2025-01-10'],
      ['Запрещённый список 2026', 'antidoping', '2026-01-01'],
    ] as const) {
      const r = await w.create({ title, category, published_on: date });
      await w.publish(r.data.id, true);
    }
    await w.create({ title: 'Черновик приказа', category: 'other', published_on: '2026-02-02' });
    const all = await publicDocuments(db(), {});
    expect(all.documents.map((d) => d.title)).toEqual(['Запрещённый список 2026', 'Антидопинговые правила', 'Устав федерации']);
    expect(all.categories).toEqual(['charter', 'antidoping']);
    expect(all.folders.map((f) => [f.category, f.count])).toEqual([['charter', 1], ['antidoping', 2]]);
    expect(all.years).toEqual([2026, 2025, 2020]);
    expect((await publicDocuments(db(), { category: 'antidoping' })).documents).toHaveLength(2);
    expect((await publicDocuments(db(), { category: 'antidoping', year: 2025 })).documents.map((d) => d.title)).toEqual(['Антидопинговые правила']);
    expect((await publicDocuments(db(), { q: 'устав' })).documents.map((d) => d.title)).toEqual(['Устав федерации']);
  });
});
