import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { auditEntry } from '../db/schema';
import { issue } from '../auth/jwt';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import * as t from './templates';

/* Шаблоны документов юриста ✳ (30.11.2026, роль 25, flows/25 Э25.4): загружает юрист (и администратор
   федерации), действующая версия — последняя и открыта всем для скачивания, прежние — только хранителям. */

withTestDatabase(['users_user', 'users_role', 'legal_templateversion', 'audit_entry']);
beforeAll(() => { process.env.MEDIA_ROOT = mkdtempSync(path.join(os.tmpdir(), 'tt-legal-')); });

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  return {
    lawyer: await makeUser({ name: 'Юрист Касымова', roles: ['lawyer'] }),
    referee: await makeUser({ name: 'Судья', roles: ['referee'] }),
  };
}
beforeEach(async () => { w = await makeWorld(); });

async function upload(user: string, kind: string, name: string, text: string) {
  const form = new FormData();
  form.append('file', new File([text], name));
  const request = new Request('http://test/api/legal/templates/' + kind + '/', {
    method: 'POST', body: form, headers: { Cookie: `access_token=${await issue(user, 'access')}` },
  });
  const res = await t.uploadRoute(request, { params: Promise.resolve({ kind }) });
  return { status: res.status, data: await res.json() };
}

async function download(id: string, user?: string) {
  const headers: Record<string, string> = user ? { Cookie: `access_token=${await issue(user, 'access')}` } : {};
  const res = await t.fileRoute(new Request('http://test/x/', { headers }), { params: Promise.resolve({ id }) });
  return { status: res.status, text: res.status === 200 ? await res.text() : '', disposition: res.headers.get('content-disposition') };
}

type Template = { kind: string; current: { id: string; name: string } | null; versions?: { id: string; name: string; uploaded_by: string }[] };
const consent = (list: Template[]) => list.find((x) => x.kind === 'pd_consent')!;

describe('document templates', () => {
  it('the lawyer uploads a new version; it becomes current and is logged', async () => {
    const first = await upload(w.lawyer.id, 'pd_consent', 'soglasie-v1.pdf', 'версия 1');
    expect(first.status).toBe(201);
    const second = await upload(w.lawyer.id, 'pd_consent', 'soglasie-v2.pdf', 'версия 2');
    const c = consent(second.data);
    expect(c.current!.name).toBe('soglasie-v2.pdf');
    expect(c.versions!.map((v) => [v.name, v.uploaded_by])).toEqual([['soglasie-v2.pdf', 'Юрист Касымова'], ['soglasie-v1.pdf', 'Юрист Касымова']]);
    const log = await db().select().from(auditEntry);
    expect(log.map((e) => [e.action, e.category, e.actorRole, e.objectLabel])).toEqual([
      ['template_uploaded', 'documents', 'lawyer', 'Согласие на обработку персональных данных'],
      ['template_uploaded', 'documents', 'lawyer', 'Согласие на обработку персональных данных'],
    ]);
  });

  it('anyone downloads the current version; old versions and their history only for the lawyer', async () => {
    const v1 = consent((await upload(w.lawyer.id, 'pd_consent', 'soglasie-v1.pdf', 'версия 1')).data).current!.id;
    const v2 = consent((await upload(w.lawyer.id, 'pd_consent', 'soglasie-v2.pdf', 'версия 2')).data).current!.id;
    const pub = await callJson(t.listRoute, {});
    expect(consent(pub.data)).toEqual({ kind: 'pd_consent', title: 'Согласие на обработку персональных данных', current: expect.objectContaining({ id: v2 }) });
    expect(consent(pub.data).versions).toBeUndefined();
    const file = await download(v2);
    expect([file.status, file.text, file.disposition]).toEqual([200, 'версия 2', 'attachment; filename="soglasie-v2.pdf"']);
    expect((await download(v1)).status).toBe(404);
    expect((await download(v1, w.referee.id)).status).toBe(404);
    expect(await download(v1, w.lawyer.id)).toMatchObject({ status: 200, text: 'версия 1' });
  });

  it('others cannot upload; wrong kind, empty file and other formats are refused', async () => {
    expect((await upload(w.referee.id, 'pd_consent', 'a.pdf', 'x')).status).toBe(403);
    expect((await upload(w.lawyer.id, 'passport', 'a.pdf', 'x')).status).toBe(404);
    expect((await upload(w.lawyer.id, 'pd_consent', 'a.exe', 'x')).data.detail).toBe('Файл — PDF, DOC, DOCX, RTF или ODT.');
    expect((await upload(w.lawyer.id, 'pd_consent', 'a.pdf', '')).data.detail).toBe('Приложите файл.');
    expect(consent((await callJson(t.listRoute, { user: w.lawyer.id })).data).versions).toEqual([]);
  });
});
