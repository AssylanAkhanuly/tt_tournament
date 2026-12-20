import 'server-only';

/* Ручки регистрации спортсмена ✳ (20.12.2026, ACCESS.md «Регистрация спортсмена»): своя — посмотреть и исправить;
   техническому специалисту — очередь и решение; файл документа — только этим двоим. */

import path from 'node:path';

import { denied, hasRole, withLogin, type User } from '../auth/session';
import { db, type Exec } from '../db/client';
import { read, remove } from '../files/storage';
import { isUuid, json, notFound, readData, type FieldErrors } from '../http/drf';
import { REGIONS } from '../rating/regions';
import { MIME, readDecision, readIdentity, readPersonal, type Upload } from './rules';
import * as svc from './service';

type PkCtx = { params: Promise<{ pk: string }> };

const refused = (e: unknown) => {
  if (e instanceof svc.RegistrationError) return json({ detail: e.message }, { status: e.status });
  throw e;
};

const technician = <C>(handler: (request: Request, ctx: C, user: User) => Promise<Response>) =>
  withLogin<C>(async (request, ctx, user) => ((await hasRole(user, svc.TECHNICIAN)) ? handler(request, ctx, user) : denied(user, 'Только технический специалист.')));

/** Файл из поля формы; не файл (или форма без него) — `null`. */
export async function uploadFrom(value: unknown): Promise<Upload | null> {
  return value instanceof File && value.size ? { name: value.name, data: new Uint8Array(await value.arrayBuffer()) } : null;
}

/** GET /api/auth/registrations/ — все регистрации. */
export const listRoute = technician(async () => json(await svc.listRegistrations(db())));

/** POST /api/auth/registrations/<учётка>/decide/ {decision: confirm | changes, comment?, submittedAt}. */
export const decideRoute = technician<PkCtx>(async (request, ctx, user) => {
  const { pk } = await ctx.params;
  if (!isUuid(pk)) return notFound();
  const data = await readData(request);
  const d = readDecision(data);
  if ('errors' in d) return json(d.errors, { status: 400 });
  try {
    await db().transaction((raw) => svc.decide(raw as unknown as Exec, user, pk, d, String(data.submittedAt ?? '')));
    return json({ ok: true });
  } catch (e) {
    return refused(e);
  }
});

/** GET /api/auth/registrations/<учётка>/file/ — документ: самому человеку и техническому специалисту. */
export const fileRoute = withLogin<PkCtx>(async (_request, ctx, user) => {
  const { pk } = await ctx.params;
  if (!isUuid(pk)) return notFound();
  if (pk !== user.id && !(await hasRole(user, svc.TECHNICIAN))) return denied(user, 'Только технический специалист.');
  const row = await svc.registrationOf(db(), pk);
  const bytes = row ? await read(row.identityFile) : null;
  if (!row || !bytes) return notFound();
  const ext = path.extname(row.identityFile);
  return new Response(bytes as BodyInit, {
    headers: {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Content-Disposition': `inline; filename="document${ext}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

/** GET /api/auth/me/registration/ — своя регистрация; её нет — `null`. */
export const myRoute = withLogin(async (_request, _ctx, user) => json({ registration: await svc.myRegistration(db(), user) }));

/** POST /api/auth/me/registration/ (form-data) — исправленные данные; файл — по желанию, прежний остаётся. */
export const myPostRoute = withLogin(async (request, _ctx, user) => {
  const data = await readData(request);
  const name = String(data.name ?? '').trim();
  const personal = readPersonal(data);
  const upload = await uploadFrom(data.identity);
  const identity = upload ? readIdentity(upload) : { value: null, errors: {} };
  const errors: FieldErrors = { ...personal.errors, ...identity.errors };
  // Судья без роли спортсмена исправляет регион учёта — только Казахстан, как при регистрации (`users/signup.ts`).
  const role = (await hasRole(user, 'referee')) && !(await hasRole(user, 'player')) ? 'referee' : 'player';
  if (role === 'referee' && personal.value && !REGIONS.includes(personal.value.region)) errors.region = ['Выберите регион Казахстана.'];
  if (!name) errors.name = ['Укажите фамилию, имя и отчество.'];
  else if (name.length > 150) errors.name = ['Не длиннее 150 знаков.'];
  if (Object.keys(errors).length) return json(errors, { status: 400 });
  let stored: string | null = null;
  try {
    const row = await svc.registrationOf(db(), user.id);
    if (row?.status !== 'changes') throw new svc.RegistrationError('Данные сейчас не правятся.');
    if (identity.value) stored = await svc.storeIdentity(identity.value);
    const old = await db().transaction((raw) => svc.resubmit(raw as unknown as Exec, user, name, personal.value!, stored, role));
    await remove(old);
  } catch (e) {
    await remove(stored);
    return refused(e);
  }
  return json({ registration: await svc.myRegistration(db(), { ...user, name }) });
});
