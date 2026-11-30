import 'server-only';

import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { desc, eq, inArray } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { legalTemplateversion as versions, usersUser } from '../db/schema';
import { denied, hasRole, withLogin, withUser, type User } from '../auth/session';
import { actingRole, audit } from '../audit/log';
import { read, save } from '../files/storage';
import { isoPy, isUuid, json, notFound } from '../http/drf';

/* Шаблоны документов ✳ (30.11.2026, роль 25 «Юрист», flows/25-yurist.md Э25.4; ACCESS.md «Кабинеты ролей»).
   Юрист ведёт версии шаблонов, которые человек скачивает при запросе роли или регистрации. Действующая —
   последняя загруженная; прежние остаются на чтение (подписанные по старой версии не трогаются).

   Виды — список флоу (✳, наш: федерация перечня не присылала, QUESTIONS 22.7). Новый вид — строка здесь.
   Кто читает: действующую версию — все (это бланк для скачивания); прежние версии и кто загрузил — юрист и
   администратор федерации. Загружают они же. Проверки документов людей (Э25.1–Э25.3) здесь нет: из них в
   системе пока только документы судьи, и решает их председатель ГСК (REFEREES.md) — ACCESS.md «Чего ещё нет». */

export const KINDS: Record<string, string> = {
  doctor_contract: 'Договор врача соревнований',
  gsk_contract: 'Договор члена ГСК',
  pd_consent: 'Согласие на обработку персональных данных',
  pd_consent_parent: 'Согласие родителя на обработку персональных данных несовершеннолетнего',
};

/** Что можно загрузить: документы и сканы. Значения наши. */
const EXTENSIONS = ['.pdf', '.doc', '.docx', '.rtf', '.odt'];
export const MAX_BYTES = 10 * 1024 * 1024;

const MIME: Record<string, string> = {
  '.pdf': 'application/pdf', '.doc': 'application/msword', '.rtf': 'application/rtf', '.odt': 'application/vnd.oasis.opendocument.text',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

const KEEPERS = ['lawyer', 'federation_admin'];
const keeps = async (user: User | null) => !!user && (user.isStaff || (await hasRole(user, ...KEEPERS)));

type Version = typeof versions.$inferSelect;

const versionWire = (v: Version, names: Map<string, string>, full: boolean) => ({
  id: v.id, name: v.originalName || path.basename(v.file), uploaded_at: isoPy(v.uploadedAt),
  ...(full ? { uploaded_by: v.uploadedById ? names.get(v.uploadedById) ?? '' : '' } : {}),
});

/** Все виды с действующей версией; юристу и администратору — и с прежними. */
export async function templates(x: Exec, full: boolean) {
  const rows = await x.select().from(versions).orderBy(desc(versions.uploadedAt), desc(versions.id));
  const ids = [...new Set(rows.map((r) => r.uploadedById).filter((v): v is string => !!v))];
  const names = new Map(full && ids.length ? (await x.select({ id: usersUser.id, name: usersUser.name }).from(usersUser).where(inArray(usersUser.id, ids))).map((u) => [u.id, u.name]) : []);
  return Object.entries(KINDS).map(([kind, title]) => {
    const own = rows.filter((r) => r.kind === kind);
    return {
      kind, title,
      current: own[0] ? versionWire(own[0], names, full) : null,
      ...(full ? { versions: own.map((v) => versionWire(v, names, true)) } : {}),
    };
  });
}

export class TemplateError extends Error {}

/** Новая версия шаблона: становится действующей. */
export async function upload(x: Exec, by: User, kind: string, file: { name: string; data: Uint8Array } | null) {
  if (!(kind in KINDS)) throw new TemplateError('Неизвестный шаблон.');
  if (!file || !file.data.length) throw new TemplateError('Приложите файл.');
  const ext = path.extname(file.name).toLowerCase();
  if (!EXTENSIONS.includes(ext)) throw new TemplateError('Файл — PDF, DOC, DOCX, RTF или ODT.');
  if (file.data.length > MAX_BYTES) throw new TemplateError('Файл больше 10 МБ.');
  const id = randomUUID();
  const stored = await save(`legal/templates/${id}`, file.name, file.data);
  const [v] = await x.insert(versions).values({ id, kind, file: stored, originalName: file.name.slice(0, 255), uploadedById: by.id }).returning();
  await audit(x, {
    actor: by, role: await actingRole(x, by, KEEPERS), action: 'template_uploaded',
    object: { type: 'template', id: kind, label: KINDS[kind] }, details: [{ label: 'Файл', before: null, after: v.originalName }],
  });
  return v;
}

// ── Ручки ────────────────────────────────────────────────────────────

/** GET /api/legal/templates/ — шаблоны; прежние версии — юристу и администратору федерации. */
export const listRoute = withUser(async (_request, _ctx, user) => json(await templates(db(), await keeps(user))));

type KindCtx = { params: Promise<{ kind: string }> };

/** POST /api/legal/templates/<kind>/ (форма с `file`) — загрузить новую версию. */
export const uploadRoute = withLogin<KindCtx>(async (request, { params }, user) => {
  if (!(await keeps(user))) return denied(user, 'Шаблоны документов ведёт юрист.');
  const kind = (await params).kind;
  if (!(kind in KINDS)) return notFound();
  const form = await request.formData().catch(() => null);
  const f = form?.get('file');
  const file = f && typeof f !== 'string' && f.size ? { name: f.name, data: new Uint8Array(await f.arrayBuffer()) } : null;
  try {
    await db().transaction((raw) => upload(raw as unknown as Exec, user, kind, file));
  } catch (e) {
    if (e instanceof TemplateError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
  return json(await templates(db(), true), { status: 201 });
});

type IdCtx = { params: Promise<{ id: string }> };

/** GET /api/legal/templates/versions/<id>/file/ — файл версии: действующую — всем, прежнюю — хранителям. */
export const fileRoute = withUser<IdCtx>(async (_request, { params }, user) => {
  const id = (await params).id;
  const [v] = isUuid(id) ? await db().select().from(versions).where(eq(versions.id, id)) : [];
  if (!v) return notFound();
  const [latest] = await db().select({ id: versions.id }).from(versions).where(eq(versions.kind, v.kind)).orderBy(desc(versions.uploadedAt), desc(versions.id)).limit(1);
  if (latest.id !== v.id && !(await keeps(user))) return notFound();
  const bytes = await read(v.file);
  if (!bytes) return notFound();
  const name = v.originalName || path.basename(v.file);
  const ascii = /^[\x20-\x7e]*$/.test(name) && !/["\\]/.test(name);
  return new Response(Uint8Array.from(bytes).buffer, {
    headers: {
      'Content-Type': MIME[path.extname(name).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': String(bytes.length),
      'Content-Disposition': ascii ? `attachment; filename="${name}"` : `attachment; filename*=utf-8''${encodeURIComponent(name)}`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
