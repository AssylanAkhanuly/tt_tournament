import 'server-only';

import { desc, eq, inArray } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { tournamentsAuthoritylog as authorityLog, tournamentsTournament as tournaments, usersUser } from '../db/schema';
import { denied, hasRole, withLogin, type User } from '../auth/session';
import { isoPy, json, notFound, nowMicro, readData } from '../http/drf';
import type { Tournament } from './admission';
import { shareWith } from './events';
import { canSee, DELEGATES, position, referees, refereeRole } from './roles';
import { tournamentRow as tournamentById } from './wire';

/* Полномочия главного судьи ✳ (перенос back/tournaments/authority.py — 29.11.2026; flows/07–08). Ход
   турнира (ввод и исправление счёта) ведёт один человек — держатель полномочий, по умолчанию главный
   судья. Передаёт только главный судья — секретарю или заместителю своего турнира; вернуть может
   держатель или главный судья. Держатель, снятый с должности, полномочий не держит. */

export class AuthorityError extends Error {}
export class AuthorityDenied extends AuthorityError {}

const POSITION_LABEL: Record<string, string> = {
  chief_referee: 'Главный судья', chief_secretary: 'Главный секретарь', deputy_chief_referee: 'Заместитель главного судьи',
};

/** Держатель, если он всё ещё секретарь или заместитель турнира; иначе null. */
async function activeHolderId(x: Exec, t: Tournament): Promise<string | null> {
  if (!t.authorityHolderId) return null;
  const role = await refereeRole(x, t.id, t.authorityHolderId);
  return role && DELEGATES.includes(role.kind) ? t.authorityHolderId : null;
}

/** Передал ли главный судья этому человеку полномочия (вкладка «Судьи», «Доступ к правке»). */
export const holdsAuthority = async (x: Exec, t: Tournament, user: User | null) => !!user && (await activeHolderId(x, t)) === user.id;

/** Ведёт ли человек ход турнира сейчас (правит счёт). */
export async function canRun(x: Exec, t: Tournament, user: User | null): Promise<boolean> {
  if (!user) return false;
  const holder = await activeHolderId(x, t);
  if (holder) return holder === user.id;
  return (await position(x, t.id, user)) === 'chief_referee';
}

/** Кто, кроме судьи стола, вносит итог матча: главный судья, главный секретарь, тот, у кого полномочия (07.12.2026 — у
    турнира «без судей стола»), и администратор федерации; ✳ 27.12.2026 (решение владельца продукта) — у любого турнира,
    с судьями стола тоже. */
export async function canEnterScores(x: Exec, t: Tournament, user: User | null): Promise<boolean> {
  if (!user) return false;
  if (await hasRole(user, 'federation_admin')) return true;
  if (await canRun(x, t, user)) return true;
  const kind = await position(x, t.id, user);
  return kind === 'chief_referee' || kind === 'chief_secretary';
}

/** Кто вызывает пару на стол ✳ (09.12.2026; flows/06 Э6.6, flows/07 «Вызвать пару»): тот, кто ведёт ход турнира, а пока
    полномочия не переданы — ещё и главный секретарь. Полномочия переданы — вызывает только их держатель. */
export async function canCall(x: Exec, t: Tournament, user: User | null): Promise<boolean> {
  if (!user) return false;
  if (await canRun(x, t, user)) return true;
  if (await activeHolderId(x, t)) return false;
  return (await position(x, t.id, user)) === 'chief_secretary';
}

export async function transfer(x: Exec, t: Tournament, by: User, userId: unknown) {
  if ((await position(x, t.id, by)) !== 'chief_referee') throw new AuthorityDenied('Передать полномочия может только главный судья турнира.');
  if (await activeHolderId(x, t)) throw new AuthorityError('Полномочия уже переданы — сначала верните их.');
  const role = typeof userId === 'string' ? await refereeRole(x, t.id, userId) : null;
  if (!role || !DELEGATES.includes(role.kind)) throw new AuthorityError('Полномочия передаются главному секретарю или заместителю этого турнира.');
  const at = nowMicro();
  await x.update(tournaments).set({ authorityHolderId: role.userId, authoritySince: at }).where(eq(tournaments.id, t.id));
  await shareWith(x, t, { authorityHolderId: role.userId, authoritySince: at });
  await x.insert(authorityLog).values({ tournamentId: t.id, action: 'transfer', holderId: role.userId, byId: by.id, at });
}

export async function takeBack(x: Exec, t: Tournament, by: User) {
  const holder = await activeHolderId(x, t);
  if (!holder) throw new AuthorityError('Полномочия и так у главного судьи.');
  if (by.id !== holder && (await position(x, t.id, by)) !== 'chief_referee') throw new AuthorityDenied('Вернуть полномочия может тот, у кого они, или главный судья.');
  const at = nowMicro();
  await x.update(tournaments).set({ authorityHolderId: null, authoritySince: at }).where(eq(tournaments.id, t.id));
  await shareWith(x, t, { authorityHolderId: null, authoritySince: at });
  await x.insert(authorityLog).values({ tournamentId: t.id, action: 'return', holderId: holder, byId: by.id, at });
}

const who = (u: User | null | undefined, kind: string) =>
  u ? { id: u.id, name: u.name, position: kind, position_label: POSITION_LABEL[kind] ?? '' } : null;

export async function snapshot(x: Exec, t: Tournament, user: User) {
  const holderId = await activeHolderId(x, t);
  const me = await position(x, t.id, user);
  const brigade = await referees(x, t.id);
  const holderRole = holderId ? brigade.find((r) => r.userId === holderId)! : null;
  const chief = brigade.find((r) => r.kind === 'chief_referee');
  const log = await x.select().from(authorityLog).where(eq(authorityLog.tournamentId, t.id)).orderBy(desc(authorityLog.at), desc(authorityLog.id)).limit(20);
  const ids = [...new Set(log.flatMap((e) => [e.holderId, e.byId]).filter((v): v is string => !!v))];
  const names = new Map(ids.length ? (await x.select({ id: usersUser.id, name: usersUser.name }).from(usersUser).where(inArray(usersUser.id, ids))).map((u) => [u.id, u.name]) : []);
  return {
    holder: holderRole ? who(holderRole.user, holderRole.kind) : who(chief?.user, 'chief_referee'),
    transferred: !!holderId,
    since: holderId && t.authoritySince ? isoPy(t.authoritySince) : null,
    can_run: await canRun(x, t, user),
    can_transfer: me === 'chief_referee' && !holderId,
    can_return: !!holderId && (me === 'chief_referee' || holderId === user.id),
    candidates: me === 'chief_referee' && !holderId ? brigade.filter((r) => DELEGATES.includes(r.kind)).map((r) => who(r.user, r.kind)) : [],
    log: log.map((e) => ({ action: e.action, holder: e.holderId ? names.get(e.holderId) ?? '' : '', by: e.byId ? names.get(e.byId) ?? '' : '', at: isoPy(e.at) })),
  };
}

type PkCtx = { params: Promise<{ pk: string }> };

/** GET /api/tournaments/<pk>/authority/ — у кого полномочия, с какого времени, журнал. */
export const authorityRoute = withLogin(async (_request, ctx: PkCtx, user) => {
  const x = db();
  const t = await tournamentById(x, (await ctx.params).pk);
  if (!t) return notFound();
  if (!(await canSee(x, t.id, user))) return denied(user, 'Нет прав.');
  return json(await snapshot(x, t, user));
});

/** POST /api/tournaments/<pk>/authority/ {action: transfer, user_id} | {action: return}. */
export const authorityPostRoute = withLogin(async (request, ctx: PkCtx, user) => {
  const x = db();
  const t = await tournamentById(x, (await ctx.params).pk);
  if (!t) return notFound();
  const data = await readData(request);
  try {
    await x.transaction(async (tx) => {
      if (data.action === 'transfer') await transfer(tx, t, user, data.user_id);
      else if (data.action === 'return') await takeBack(tx, t, user);
      else throw new UnknownAction();
    });
  } catch (e) {
    if (e instanceof UnknownAction) return json({ detail: 'Неизвестное действие.' }, { status: 400 });
    if (e instanceof AuthorityDenied) return denied(user, e.message);
    if (e instanceof AuthorityError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
  return json(await snapshot(x, (await tournamentById(x, t.id))!, user));
});

class UnknownAction extends Error {}
