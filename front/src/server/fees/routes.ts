import 'server-only';

/* Ручки годового взноса спортсмена ✳ (08.12.2026; роль 2 по карте ролей, FEES.md). Экономисту и администратору
   федерации — взнос года (сумма и основание), спортсмены года, карточка и три действия, журнал; спортсмену — свои
   взносы и квитанция. */

import path from 'node:path';

import { denied, withLogin, type User } from '../auth/session';
import { db } from '../db/client';
import { read, save } from '../files/storage';
import { isUuid, json, notFound, readData } from '../http/drf';
import { FeeError, type Action } from './rules';
import * as svc from './service';

type PkCtx = { params: Promise<{ pk: string }> };

const refused = (e: unknown) => {
  if (e instanceof FeeError) return json({ detail: e.message }, { status: 400 });
  throw e;
};

const manager = <C>(handler: (request: Request, ctx: C, user: User) => Promise<Response>) =>
  withLogin<C>(async (request, ctx, user) => ((await svc.canManage(db(), user)) ? handler(request, ctx, user) : denied(user, 'Только экономист или администратор федерации.')));

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const yearOf = (request: Request) => {
  const y = Number(new URL(request.url).searchParams.get('year'));
  return Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : new Date().getFullYear();
};

export const MIME: Record<string, string> = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const FILE_MAX = 10 * 1024 * 1024; // 10 МБ на файл — значение наше
export async function fileFrom(request: Request, field: string) {
  const form = await request.formData().catch(() => null);
  const file = form?.get(field);
  if (!(file instanceof File)) throw new FeeError('Файл не передан.');
  if (!MIME[path.extname(file.name).toLowerCase()]) throw new FeeError('Нужен PDF или картинка (PNG, JPG, WebP).');
  if (file.size > FILE_MAX) throw new FeeError('Файл больше 10 МБ.');
  return { form: form!, file };
}

// ── Взнос года ─────────────────────────────────────────────────────────

function readTerms(d: Record<string, unknown>): svc.Terms | { errors: Record<string, string[]> } {
  const errors: Record<string, string[]> = {};
  const amount = Number(String(d.amount ?? '').replace(',', '.').replace(/\s/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) errors.amount = ['Сумма — числом больше нуля.'];
  // Сумма — вместе с основанием (Э2.5 «Изменить сумму»: сумма меняется вместе с документом, а не отдельно от него).
  const basisTitle = str(d.basisTitle, 300);
  if (!basisTitle) errors.basisTitle = ['Укажите документ-основание.'];
  const validFrom = typeof d.validFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.validFrom) ? d.validFrom : null;
  if (Object.keys(errors).length) return { errors };
  return { amount: amount.toFixed(2), basisTitle, basisNumber: str(d.basisNumber, 100), validFrom };
}

/** GET /api/fees/year/?year= — взнос года (строка дописывается при первом чтении). */
export const yearRoute = manager(async (request) => json(await svc.feeOf(db(), yearOf(request))));

/** PATCH /api/fees/year/<pk>/ — сумма и основание. */
export const termsRoute = manager<PkCtx>(async (request, ctx, user) => {
  const { pk } = await ctx.params;
  if (!isUuid(pk)) return notFound();
  const v = readTerms(await readData(request));
  if ('errors' in v) return json(v.errors, { status: 400 });
  return db().transaction((tx) => svc.saveTerms(tx, user, pk, v)).then(json, refused);
});

/** POST /api/fees/year/<pk>/basis/ (form-data `file`) — файл основания. */
export const basisRoute = manager<PkCtx>(async (request, ctx) => {
  const { pk } = await ctx.params;
  if (!isUuid(pk)) return notFound();
  try {
    const { file } = await fileFrom(request, 'file');
    const name = await save('fees/basis', file.name, new Uint8Array(await file.arrayBuffer()));
    return json(await svc.setBasisFile(db(), pk, name));
  } catch (e) {
    return refused(e);
  }
});

// ── Спортсмены и платежи ───────────────────────────────────────────────

/** GET /api/fees/athletes/?year= — «Спортсмены»: все спортсмены и взнос года, итоги. */
export const athletesRoute = manager(async (request) => json(await svc.athletesOf(db(), yearOf(request))));

/** GET /api/fees/card/?kind=<взнос года>&payer=<учётка> — «Карточка взноса». */
export const cardRoute = manager(async (request) => {
  const q = new URL(request.url).searchParams;
  const kind = q.get('kind') ?? '';
  const payer = q.get('payer') ?? '';
  if (!isUuid(kind) || !isUuid(payer)) return notFound();
  return svc.cardOf(db(), kind, payer).then(json, refused);
});

/** POST /api/fees/act/ {kind, payer, do: confirm | confirm_note | reject, note?, reason?, amount?} — три действия карты. */
export const actRoute = manager(async (request, _ctx, user) => {
  const d = await readData(request);
  const kind = str(d.kind, 40);
  const payer = str(d.payer, 40);
  if (!isUuid(kind) || !isUuid(payer)) return json({ detail: 'Не найдено.' }, { status: 400 });
  const what = str(d.do, 16);
  const action: Action | null =
    what === 'confirm' ? { do: 'confirm' } : what === 'confirm_note' ? { do: 'confirm_note', note: str(d.note, 500) } : what === 'reject' ? { do: 'reject', reason: str(d.reason, 500) } : null;
  if (!action) return json({ detail: 'Неизвестное действие.' }, { status: 400 });
  // Сумма при подтверждении — что ввёл экономист (запятая или точка, пробелы допустимы); пусто — сумма взноса года.
  const raw = String(d.amount ?? '').replace(',', '.').replace(/\s/g, '');
  if (raw && !(Number(raw) > 0)) return json({ detail: 'Сумма — числом больше нуля.' }, { status: 400 });
  try {
    await db().transaction((tx) => svc.act(tx, user, kind, payer, action, { amount: raw || null }));
    return json(await svc.cardOf(db(), kind, payer));
  } catch (e) {
    return refused(e);
  }
});

/** GET /api/fees/receipt/<pk>/ — файл квитанции: экономисту и самому спортсмену. */
export const receiptRoute = withLogin<PkCtx>(async (_request, ctx, user) => {
  const { pk } = await ctx.params;
  if (!isUuid(pk)) return notFound();
  const name = await svc.receiptOf(db(), user, pk);
  const bytes = name ? await read(name) : null;
  if (!name || !bytes) return notFound();
  return new Response(bytes as BodyInit, {
    headers: { 'Content-Type': MIME[path.extname(name).toLowerCase()] ?? 'application/octet-stream', 'Content-Disposition': `inline; filename="${path.basename(name)}"`, 'Cache-Control': 'private, no-store' },
  });
});

/** GET /api/fees/journal/ — «Журнал платежей». */
export const journalRoute = manager(async () => json(await svc.journalOf(db())));

// ── Спортсмен ──────────────────────────────────────────────────────────

/** GET /api/fees/me/?year= — свои взносы. */
export const myRoute = withLogin(async (request, _ctx, user) => json(await svc.myFees(db(), user, yearOf(request))));

/** POST /api/fees/me/receipt/ (form-data `kind`, `file`) — приложить квитанцию: взнос уходит на проверку экономисту. */
export const myReceiptRoute = withLogin(async (request, _ctx, user) => {
  try {
    const { form, file } = await fileFrom(request, 'file');
    const kind = String(form.get('kind') ?? '');
    if (!isUuid(kind)) throw new FeeError('Выберите взнос.');
    const name = await save('fees/receipts', file.name, new Uint8Array(await file.arrayBuffer()));
    await db().transaction((tx) => svc.act(tx, user, kind, user.id, { do: 'receipt' }, { receiptFile: name }));
    return json(await svc.myFees(db(), user, new Date().getFullYear()), { status: 201 });
  } catch (e) {
    return refused(e);
  }
});
