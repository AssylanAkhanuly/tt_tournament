import 'server-only';

import { and, asc, desc, eq, gte, inArray, isNull, or } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { tournamentsTournament as tournaments, usersRole, usersUser } from '../db/schema';
import { denied, withLogin, type User } from '../auth/session';
import { isoPy, isUuid, json, noContent, notFound, readData } from '../http/drf';
import { fileUrl } from '../files/storage';
import { addRefereeRule, RosterError } from '../tournaments/roster';
import { positionLabel, REFEREE_POSITIONS, refereeRole, referees } from '../tournaments/roles';
import { countsAsJudged, registry } from '../referees/registry';
import { isRefereeOf, regionsOf } from './scope';

/* Председатель судейской коллегии региона ✳ (30.11.2026, роль 15; flows/15-pred-sk-regiona.md Э15.1, Э15.3;
   ACCESS.md «Кабинеты ролей»). Область — регион (`users_role.region`), первая географическая.

   - **Судьи региона** — судьи, у которых регион постоянного учёта (поле `region` роли «Судья», его
     заполняет регистрация судьи, Э0.7) совпадает с регионом председателя. В строке — категория из реестра
     судей (REFEREES.md: последнее принятое удостоверение), сколько турниров отсудил, где стоит в наряде сейчас;
     срока аттестации и рейтинга судей в системе нет (ACCESS.md «Чего ещё нет»).
   - **Наряды региона** — турниры с регионом председателя. Региональный старт (`level = 'region'`) до
     начала председатель собирает сам — только из судей своего региона; у республиканских и прочих наряд
     собирает ГСК, председатель видит только своих судей в нём (Э15.3: «двух хозяев у судьи нет»).

   Доступ председателя ГСК к региону не меняется: всё это он и так делает в турнире. */

export class RegionalError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

/** Регион из запроса — только свой; не задан — первый свой. Чужой — отказ, а не пустой список. */
async function pickRegion(x: Exec, user: User, asked: string | null): Promise<{ region: string; regions: string[] }> {
  const regions = await regionsOf(x, user);
  if (!regions.length) throw new RegionalError('Раздел доступен председателю судейской коллегии региона.', 403);
  if (asked && !regions.includes(asked)) throw new RegionalError('Это не ваш регион.', 403);
  return { region: asked || regions[0], regions };
}

/** Судьи региона: люди с ролью «Судья» и этим регионом учёта. */
export async function refereesOfRegion(x: Exec, region: string) {
  const rows = await x.select({ u: usersUser }).from(usersRole).innerJoin(usersUser, eq(usersUser.id, usersRole.userId))
    .where(and(eq(usersRole.kind, 'referee'), eq(usersRole.region, region))).orderBy(asc(usersUser.name), asc(usersUser.id));
  const seen = new Set<string>();
  return rows.map((r) => r.u).filter((u) => (seen.has(u.id) ? false : (seen.add(u.id), true)));
}

const realPhone = (phone: string) => (/^\+?\d/.test(phone) ? phone : null);

type Position = { tournament: { id: string; name: string; starts_at: string | null; status: string }; position: string; position_label: string };

/** Должности судей в турнирах — одним запросом на всех. */
async function positionsOf(x: Exec, userIds: string[]) {
  const by = new Map<string, Position[]>();
  if (!userIds.length) return by;
  const rows = await x.select({ r: usersRole, t: tournaments }).from(usersRole).innerJoin(tournaments, eq(tournaments.id, usersRole.scopeId))
    .where(and(inArray(usersRole.userId, userIds), inArray(usersRole.kind, REFEREE_POSITIONS), eq(usersRole.scope, 'tournament')))
    .orderBy(desc(tournaments.startsAt), desc(tournaments.id));
  for (const { r, t } of rows) {
    by.set(r.userId, [...(by.get(r.userId) ?? []), {
      tournament: { id: t.id, name: t.name, starts_at: isoPy(t.startsAt), status: t.status }, position: r.kind, position_label: positionLabel(r.kind),
    }]);
  }
  return by;
}

/** Э15.1: судьи региона и счётчики. `active` — наряд турнира, который идёт; `upcoming` — ещё не начался. */
export async function regionReferees(x: Exec, region: string) {
  const people = await refereesOfRegion(x, region);
  const positions = await positionsOf(x, people.map((u) => u.id));
  // Категория — из реестра судей (последнее принятое удостоверение, REFEREES.md); «отсудил» — тот же счёт, что там.
  const registered = new Map((await registry(x, people.map((u) => u.id))).map((r) => [r.id, r]));
  const rows = people.map((u) => {
    const mine = (positions.get(u.id) ?? []).filter((p) => countsAsJudged(p.position, p.tournament.status));
    const live = mine.filter((p) => p.tournament.status === 'in_progress' || p.tournament.status === 'open');
    return {
      id: u.id, name: u.name, email: u.email, phone: realPhone(u.phone), avatar: fileUrl(u.avatar), is_active: u.isActive,
      category: registered.get(u.id)?.category?.label ?? null,
      tournaments: mine.length,
      as_chief: mine.filter((p) => p.position === 'chief_referee').length,
      // Ближайшее назначение: сначала идущий турнир, потом предстоящий с самой ранней датой.
      current: live.find((p) => p.tournament.status === 'in_progress') ?? live.at(-1) ?? null,
      last: mine.find((p) => p.tournament.status === 'finished')?.tournament ?? null,
    };
  });
  return {
    referees: rows,
    counts: {
      total: rows.length,
      active: rows.filter((r) => r.current?.tournament.status === 'in_progress').length,
      upcoming: rows.filter((r) => r.current?.tournament.status === 'open').length,
    },
  };
}

type Tournament = typeof tournaments.$inferSelect;

/** Собирает ли председатель наряд турнира сам: региональный старт своего региона, ещё не начался. */
export const regionBuilds = (t: Tournament, regions: string[]) => t.level === 'region' && regions.includes(t.region) && t.status === 'open';

/** Э15.3: турниры региона с нарядом. Сезон — календарный год (как журнал и обнуление баллов, TZ.md §7; ✳). */
export async function regionTournaments(x: Exec, region: string, today = new Date()) {
  const yearStart = `${today.getUTCFullYear()}-01-01T00:00:00Z`;
  const rows = await x.select().from(tournaments)
    .where(and(isNull(tournaments.eventId), eq(tournaments.region, region), or(isNull(tournaments.startsAt), gte(tournaments.startsAt, yearStart))))
    .orderBy(asc(tournaments.startsAt), asc(tournaments.id));
  const ours = new Set((await refereesOfRegion(x, region)).map((u) => u.id));
  const out = [];
  for (const t of rows.filter((r) => r.status !== 'cancelled')) {
    const editable = regionBuilds(t, [region]);
    const brigade = (await referees(x, t.id)).filter((r) => REFEREE_POSITIONS.includes(r.kind));
    out.push({
      id: t.id, name: t.name, level: t.level, status: t.status, city: t.city, starts_at: isoPy(t.startsAt), ends_at: t.endsAt,
      editable,
      // Чужой наряд (республиканский старт) — только свои судьи в нём: от выезда зависит их коэффициент (§7.2).
      brigade: brigade.filter((r) => editable || ours.has(r.userId)).map((r) => ({
        id: r.userId, name: r.user.name, avatar: fileUrl(r.user.avatar), position: r.kind, position_label: positionLabel(r.kind), ours: ours.has(r.userId),
      })),
    });
  }
  return out;
}

async function addToBrigade(x: Exec, by: User, t: Tournament, userId: unknown, position: string) {
  const regions = await regionsOf(x, by);
  if (!regions.length) throw new RegionalError('Раздел доступен председателю судейской коллегии региона.', 403);
  if (!regionBuilds(t, regions)) throw new RegionalError('Наряд этого турнира собирает ГСК: председатель региона собирает только региональные старты своего региона до начала.', 403);
  if (!REFEREE_POSITIONS.includes(position)) throw new RegionalError('Неизвестная судейская должность.');
  const id = typeof userId === 'string' && isUuid(userId) ? userId : '';
  const [target] = id ? await x.select().from(usersUser).where(eq(usersUser.id, id)) : [];
  if (!target) throw new RegionalError('Учётка не найдена.', 404);
  if (!(await isRefereeOf(x, target.id, [t.region]))) throw new RegionalError('В наряд региона ставятся судьи своего региона.');
  try {
    await addRefereeRule(x, t, target, position);
  } catch (e) {
    if (e instanceof RosterError) throw new RegionalError(e.message);
    throw e;
  }
}

async function removeFromBrigade(x: Exec, by: User, t: Tournament, userId: string) {
  const regions = await regionsOf(x, by);
  if (!regions.length) throw new RegionalError('Раздел доступен председателю судейской коллегии региона.', 403);
  if (!regionBuilds(t, regions)) throw new RegionalError('Наряд этого турнира собирает ГСК: председатель региона снимает только с региональных стартов своего региона до начала.', 403);
  const role = await refereeRole(x, t.id, userId);
  if (!role || !REFEREE_POSITIONS.includes(role.kind)) throw new RegionalError('Этого судьи в наряде нет.', 404);
  await x.delete(usersRole).where(eq(usersRole.id, role.id));
}

// ── Ручки ────────────────────────────────────────────────────────────

const refused = (user: User, e: RegionalError) => (e.status === 403 ? denied(user, e.message) : json({ detail: e.message }, { status: e.status }));

const regional = <C>(work: (request: Request, ctx: C, user: User) => Promise<Response>) =>
  withLogin<C>(async (request, ctx, user) => {
    try {
      return await work(request, ctx, user);
    } catch (e) {
      if (e instanceof RegionalError) return refused(user, e);
      throw e;
    }
  });

const askedRegion = (request: Request) => new URL(request.url).searchParams.get('region');

/** GET /api/regional/?region= — регионы председателя, судьи выбранного и счётчики (Э15.1). */
export const refereesRoute = regional(async (request, _ctx, user) => {
  const x = db();
  const { region, regions } = await pickRegion(x, user, askedRegion(request));
  return json({ regions, region, ...(await regionReferees(x, region)) });
});

/** GET /api/regional/tournaments/?region= — турниры региона с нарядами (Э15.3). */
export const tournamentsRoute = regional(async (request, _ctx, user) => {
  const x = db();
  const { region, regions } = await pickRegion(x, user, askedRegion(request));
  return json({ regions, region, tournaments: await regionTournaments(x, region) });
});

type PkCtx = { params: Promise<{ pk: string }> };
type RefCtx = { params: Promise<{ pk: string; userId: string }> };

const tournamentOf = async (pk: string) => {
  if (!isUuid(pk)) return null;
  const [t] = await db().select().from(tournaments).where(eq(tournaments.id, pk));
  return t ?? null;
};

/** POST /api/regional/tournaments/<pk>/referees/ {user_id, position} — поставить судью своего региона в наряд. */
export const brigadeAddRoute = regional<PkCtx>(async (request, { params }, user) => {
  const t = await tournamentOf((await params).pk);
  if (!t) return notFound();
  const data = await readData(request);
  await db().transaction((raw) => addToBrigade(raw as unknown as Exec, user, t, data.user_id, String(data.position ?? 'referee')));
  return json({ tournaments: await regionTournaments(db(), t.region) }, { status: 201 });
});

/** DELETE /api/regional/tournaments/<pk>/referees/<userId>/ — снять из наряда до начала. */
export const brigadeRemoveRoute = regional<RefCtx>(async (_request, { params }, user) => {
  const { pk, userId } = await params;
  const t = await tournamentOf(pk);
  if (!t || !isUuid(userId)) return notFound();
  await db().transaction((raw) => removeFromBrigade(raw as unknown as Exec, user, t, userId));
  return noContent();
});
