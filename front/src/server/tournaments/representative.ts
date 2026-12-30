import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, eq, ilike, inArray, ne } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { usersRole, usersUser } from '../db/schema';
import { denied, withLogin, type User } from '../auth/session';
import { fileUrl } from '../files/storage';
import { isUuid, json, notFound, nowMicro, readData } from '../http/drf';
import { REGIONAL_KEY, REPRESENTATIVE_KEY, type Tournament } from './admission';
import { mainId } from './events';
import { tournamentRow } from './wire';

/* Тренер-представитель региона на турнире ✳ (30.12.2026, просьба федерации: пары и команды заявляет старший тренер региона или
   тренер, который едет с командой; ADMISSION.md «Тренер-представитель»). Роль на один турнир с регионом в `users_role`: одна на
   регион, назначает старший тренер этого региона. Кто назначает, федерация не сказала — правило **наше** (QUESTIONS 28.10). */

type PkCtx = { params: Promise<{ pk: string }> };
/** Кого можно назначить: учётки с ролью тренера. */
const COACHES = [REGIONAL_KEY, 'personal_coach', 'club_coach', 'club_head_coach', 'national_team_coach', 'national_head_coach', 'national_consultant'];

const person = (u: User) => ({ id: u.id, name: u.name, avatar: fileUrl(u.avatar) });

/** Представители турнира: регион → человек. */
export async function representativesOf(x: Exec, t: Pick<Tournament, 'id' | 'eventId'>): Promise<Map<string, User>> {
  const rows = await x.select({ region: usersRole.region, u: usersUser }).from(usersRole).innerJoin(usersUser, eq(usersUser.id, usersRole.userId))
    .where(and(eq(usersRole.kind, REPRESENTATIVE_KEY), eq(usersRole.scopeId, mainId(t))));
  return new Map(rows.map((r) => [r.region, r.u]));
}

async function regionOf(x: Exec, user: User) {
  const [r] = await x.select({ region: usersRole.region }).from(usersRole)
    .where(and(eq(usersRole.userId, user.id), eq(usersRole.kind, REGIONAL_KEY), ne(usersRole.region, ''))).orderBy(asc(usersRole.createdAt)).limit(1);
  return r?.region ?? null;
}

const head = (handler: (x: Exec, t: Tournament, region: string, request: Request, user: User) => Promise<Response>) =>
  withLogin<PkCtx>(async (request, { params }, user) => {
    const x = db();
    const region = await regionOf(x, user);
    if (!region) return denied(user, 'Представителя назначает старший тренер региона.');
    const t = await tournamentRow(x, (await params).pk);
    return t ? handler(x, t, region, request, user) : notFound();
  });

const view = async (x: Exec, t: Tournament, region: string) => {
  const who = (await representativesOf(x, t)).get(region);
  return json({ region, representative: who ? person(who) : null });
};

/** GET /api/tournaments/<pk>/representative/ — представитель моего региона; `?q=` — кого можно назначить. */
export const representativeRoute = head(async (x, t, region, request, user) => {
  const q = new URL(request.url).searchParams.get('q');
  if (q === null) return view(x, t, region);
  const coaches = x.select({ id: usersRole.userId }).from(usersRole).where(inArray(usersRole.kind, COACHES));
  const rows = await x.select().from(usersUser)
    .where(and(eq(usersUser.isActive, true), ne(usersUser.id, user.id), inArray(usersUser.id, coaches), q.trim() ? ilike(usersUser.name, `%${q.trim().replace(/[\\%_]/g, (c) => '\\' + c)}%`) : undefined))
    .orderBy(asc(usersUser.name)).limit(50);
  return json(rows.map(person));
});

/** PUT … {user_id} — назначить; `null` — снять. */
export const representativePutRoute = head(async (x, t, region, request, user) => {
  if (['finished', 'cancelled'].includes(t.status)) return json({ detail: 'Турнир завершён или отменён.' }, { status: 400 });
  const id = (await readData(request)).user_id;
  if (id !== null) {
    const [coach] = isUuid(String(id)) ? await x.select({ id: usersUser.id }).from(usersUser).innerJoin(usersRole, eq(usersRole.userId, usersUser.id))
      .where(and(eq(usersUser.id, String(id)), eq(usersUser.isActive, true), inArray(usersRole.kind, COACHES))).limit(1) : [];
    if (!coach) return json({ detail: 'Представителем назначают тренера.' }, { status: 400 });
  }
  await x.transaction(async (tx) => {
    await tx.delete(usersRole).where(and(eq(usersRole.kind, REPRESENTATIVE_KEY), eq(usersRole.scopeId, mainId(t)), eq(usersRole.region, region)));
    if (id !== null) {
      await tx.insert(usersRole).values({
        id: randomUUID(), userId: String(id), kind: REPRESENTATIVE_KEY, scope: 'tournament', scopeId: mainId(t), region, ageGroup: '', grantedById: user.id, createdAt: nowMicro(),
      });
    }
  });
  return view(x, t, region);
});
