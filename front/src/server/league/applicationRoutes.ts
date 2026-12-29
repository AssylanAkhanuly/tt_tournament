import 'server-only';

/* Ручки заявки команды и работы Оргкомитета ✳ (29.12.2026, LEAGUE.md «Заявка команды», «Роли Лиги») — переводят `teams.ts` и
   `office.ts` в HTTP. Что можно смотрящему, говорит ответ (`can`): экран правил не повторяет. */

import path from 'node:path';

import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';

import { withLogin, withUser, type User } from '../auth/session';
import { db, type Exec } from '../db/client';
import {
  clubsClub, leagueLeaguedivision as divisions, leagueLeagueseason as seasons, leagueOfficial as officials, leaguePlayer as players, leagueTeam as teams, leagueTeammember as members,
  ratingRatingprofile as profiles, usersRole, usersUser as users,
} from '../db/schema';
import { fileFrom, MIME } from '../fees/routes';
import { FeeError } from '../fees/rules';
import { read, remove, save } from '../files/storage';
import { isoPy, isUuid, json, noContent, notFound, readData } from '../http/drf';
import { allowed, grantsFor, sideOf, TEAM_COACH } from './access';
import { feeRequired, POSITIONS, TEAM_COUNTRIES } from './application';
import * as office from './office';
import { allows, scopeOf, SECTIONS } from './rights';
import { divisionContext, divisionData, people, run, teamData, type Ctx } from './routes';
import * as s from './services';
import * as t from './teams';

type ItemCtx = { params: Promise<{ pk: string; item: string }> };

/** Телефон — только настоящий номер: у части учёток вместо него служебная метка. */
const phoneOf = (v: string) => (/^\+?\d/.test(v) ? v : '');

// ── Права смотрящего ─────────────────────────────────────────────────

/** GET /api/league/access/ — разделы Лиги, что человек видит и правит, и сезоны для выбора. */
export const accessRoute = withLogin(async (_request, _ctx, user) => {
  const x = db();
  const grants = await grantsFor(x, user);
  const list = await x.select().from(seasons).orderBy(desc(seasons.year), desc(seasons.createdAt));
  return json({
    sections: Object.fromEntries(SECTIONS.map((k) => [k, allows(grants, k, 'edit') ? 'edit' : allows(grants, k, 'view') ? 'view' : null])),
    seasons: grants.length ? list.map((v) => ({ id: v.id, name: v.name, closed: v.closed })) : [],
    countries: TEAM_COUNTRIES,
    positions: Object.entries(POSITIONS).map(([id, label]) => ({ id, label })),
  });
});

// ── Карточка команды ─────────────────────────────────────────────────

const nameOf = async (x: Exec, id: string | null) => (id ? (await x.select({ name: users.name }).from(users).where(eq(users.id, id)))[0]?.name ?? '' : '');

async function card(x: Exec, c: s.TeamContext, user: User | null) {
  const grants = await grantsFor(x, user);
  const side = await sideOf(x, user, c.team);
  const can = (section: Parameters<typeof allows>[1], level: 'view' | 'edit') => allows(grants, section, level, c.division.id);
  const inside = !!side || can('applications', 'view');
  const ids = (await x.select({ u: members.userId }).from(members).where(eq(members.teamId, c.team.id)).orderBy(asc(members.id))).map((r) => r.u);
  const editable = !!user && (await s.squadRefusal(x, c, user)) === null;
  const base = { ...(await teamData(x, c.team, c.club?.name ?? '')), division: divisionData(c.division, c.season), can_edit: editable };
  // Посторонним — только принятая команда: имена и рейтинг, без заявки.
  if (!inside) return c.team.status === s.ACCEPTED ? { ...base, decision_comment: '', members: await people(x, ids) } : null;
  if (!side && c.team.status === s.DRAFT) return null;

  const personal = !!side || can('personal', 'view');
  const money = side === 'owner' || can('payments', 'view');
  const extra = new Map(ids.length ? (await x.select({ id: users.id, birth: profiles.birthDate, year: profiles.birthYear, own: players }).from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id)).leftJoin(players, eq(players.userId, users.id)).where(inArray(users.id, ids))).map((r) => [r.id, r]) : []);
  const [owner] = c.team.ownerId ? await x.select().from(users).where(eq(users.id, c.team.ownerId)) : [];
  const coaches = await x.select({ id: users.id, name: users.name }).from(usersRole).innerJoin(users, eq(users.id, usersRole.userId)).where(and(eq(usersRole.kind, TEAM_COACH), eq(usersRole.scopeId, c.team.id))).orderBy(asc(users.name));
  const staff = await x.select().from(officials).where(eq(officials.teamId, c.team.id)).orderBy(asc(officials.createdAt));
  const running = s.registrationActive(c.season);
  const draft = c.team.status === s.DRAFT || c.team.status === s.REJECTED;
  const judging = !side && !c.season.closed && c.team.status !== s.DRAFT;
  const rules = await s.activeRules(x);
  return {
    ...base,
    country: c.team.country,
    city: c.team.city,
    submitted_at: isoPy(c.team.submittedAt),
    members: (await people(x, ids)).map((p) => {
      const e = extra.get(p.id)!;
      return {
        ...p, region: p.region || e.own?.region || '', rank: e.own?.rank ?? '', birth_date: personal ? e.birth ?? e.own?.birthDate ?? (e.year ? String(e.year) : null) : null,
        check: e.own?.status ?? 'confirmed', check_comment: e.own?.comment ?? '',
      };
    }),
    officials: staff.map((o) => ({ id: o.id, name: o.name, position: o.position, position_label: POSITIONS[o.position], phone: personal ? o.phone : '' })),
    owner: owner ? { name: owner.name, email: personal ? owner.email : null, phone: personal ? phoneOf(owner.phone) : '' } : null,
    coaches,
    payment: money ? {
      status: c.team.paymentStatus, required: feeRequired(c.division.fee), fee: c.division.fee, amount: c.team.paymentAmount, reason: c.team.paymentReason,
      receipt_at: c.team.receiptFile ? isoPy(c.team.receiptAt) : null, by: await nameOf(x, c.team.paymentById), at: isoPy(c.team.paymentAt),
    } : null,
    squad_check: { ok: c.team.squadOk, by: c.team.squadOk ? await nameOf(x, c.team.squadById) : '', at: c.team.squadOk ? isoPy(c.team.squadAt) : null },
    limits: { squad_min: rules.squadMin, squad_max: rules.squadMax, officials_max: rules.officialsMax, tour_min: rules.tourMin, tour_max: rules.tourMax },
    missing: draft && side ? await t.gaps(x, c) : [],
    side,
    tours: c.team.status === s.ACCEPTED && user ? await t.tourSquadsOf(x, c, user) : [],
    transfer: side === 'owner' ? (await office.transferList(x, user!, c.team.id)).find((v) => v.status === 'pending') ?? null : null,
    can: {
      submit: side === 'owner' && draft && running,
      remove: side === 'owner' && c.team.status === s.DRAFT && !c.team.decidedAt && c.team.paymentStatus !== 'confirmed',
      details: side === 'owner' && draft && running,
      receipt: side === 'owner' && running && c.team.paymentStatus !== 'confirmed' && feeRequired(c.division.fee) && !(c.team.status === s.SUBMITTED && c.team.receiptFile),
      squad_remove: !!user && (await s.squadRefusal(x, c, user, 'remove')) === null,
      coaches: side === 'owner',
      transfer: side === 'owner' && running,
      check_squad: judging && can('applications', 'edit') && !c.team.squadOk && !(c.team.status === s.REJECTED && c.team.paymentStatus === 'returned'),
      return: judging && can('applications', 'edit') && c.team.status !== s.REJECTED,
      check_payment: judging && can('payments', 'edit') && c.team.paymentStatus === 'review',
      move: !side && !c.season.closed && allows(grants, 'move', 'edit', null),
    },
  };
}

/** GET /api/league/teams/<id>/ — команда: посторонним — принятая, команде и проверяющим — заявка целиком. */
export const teamRoute = withUser(async (_request, ctx: Ctx, user) => {
  const x = db();
  const c = await s.teamContext(x, (await ctx.params).pk);
  const out = c && (await card(x, c, user));
  return out ? json(out) : notFound();
});

const refused = (e: unknown) => {
  if (e instanceof FeeError) return json({ detail: e.message }, { status: 400 });
  if (e instanceof s.LeagueError) return json({ detail: e.detail }, { status: e.status });
  throw e;
};

/** Действие над командой; ответ — свежая карточка. */
const teamDo = <C extends { params: Promise<{ pk: string }> }>(work: (x: Exec, c: s.TeamContext, d: Record<string, unknown>, user: User, ctx: C) => Promise<unknown>) =>
  withLogin<C>(async (request, ctx, user) => {
    const c = await s.teamContext(db(), (await ctx.params).pk);
    if (!c) return notFound();
    const d = request.method === 'DELETE' ? {} : await readData(request);
    return run(async (x) => {
      await work(x, c, d, user, ctx);
      return json((await card(x, (await s.teamContext(x, c.team.id))!, user)) ?? {});
    });
  });

export const teamPatchRoute = teamDo((x, c, d, user) => t.editTeam(x, c, d, user));
export const teamSubmitRoute = teamDo((x, c, _d, user) => t.submitTeam(x, c, user));
export const teamPaymentRoute = teamDo((x, c, d, user) => t.decidePayment(x, c, d, user));
export const teamMoveRoute = teamDo((x, c, d, user) => t.moveTeam(x, c, d.division_id, user));
export const officialAddRoute = teamDo((x, c, d, user) => t.addOfficial(x, c, d, user));
export const officialRemoveRoute = teamDo<ItemCtx>(async (x, c, _d, user, ctx) => t.removeOfficial(x, c, (await ctx.params).item, user));
export const newPlayerRoute = teamDo((x, c, d, user) => t.addNewPlayer(x, c, d, user));
export const coachAddRoute = teamDo((x, c, d, user) => t.addCoach(x, c, d.contact, user));
export const coachRemoveRoute = teamDo<ItemCtx>(async (x, c, _d, user, ctx) => t.removeCoach(x, c, (await ctx.params).item, user));
export const transferAskRoute = teamDo((x, c, d, user) => office.requestTransfer(x, c, d.contact, user));
export const tourSquadRoute = teamDo<ItemCtx>(async (x, c, d, user, ctx) => t.setTourSquad(x, c, (await ctx.params).item, d.player_ids, user));

/** DELETE /api/league/teams/<id>/ — удалить черновик. */
export const teamDeleteRoute = withLogin(async (_request, ctx: Ctx, user) => {
  const c = await s.teamContext(db(), (await ctx.params).pk);
  if (!c) return notFound();
  let file = '';
  const res = await run(async (x) => { file = await t.deleteTeam(x, c, user); return noContent(); });
  if (res.ok && file) await remove(file);
  return res;
});

/** POST /api/league/teams/<id>/receipt/ (form-data `file`) — чек об оплате взноса; GET — сам файл: владельцу и тем, кто видит взносы. */
export const receiptUploadRoute = withLogin(async (request, ctx: Ctx, user) => {
  const c = await s.teamContext(db(), (await ctx.params).pk);
  if (!c) return notFound();
  let stored: string | null = null;
  try {
    if ((await sideOf(db(), user, c.team)) !== 'owner') throw new s.LeagueError('Прикладывает чек — только представитель команды.', 403);
    const { file } = await fileFrom(request, 'file');
    stored = await save('league/receipts', file.name, new Uint8Array(await file.arrayBuffer()));
    const old = await db().transaction((x) => t.setReceipt(x, c, stored!, user));
    if (old) await remove(old);
    return json(await card(db(), (await s.teamContext(db(), c.team.id))!, user), { status: 201 });
  } catch (e) {
    const res = refused(e);
    await remove(stored);
    return res;
  }
});

export const receiptRoute = withLogin(async (_request, ctx: Ctx, user) => {
  const x = db();
  const c = await s.teamContext(x, (await ctx.params).pk);
  if (!c?.team.receiptFile) return notFound();
  if ((await sideOf(x, user, c.team)) !== 'owner' && !(await allowed(x, user, 'payments', 'view', c.division.id))) return notFound();
  const bytes = await read(c.team.receiptFile);
  if (!bytes) return notFound();
  const ext = path.extname(c.team.receiptFile).toLowerCase();
  return new Response(bytes as BodyInit, { headers: { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Content-Disposition': `inline; filename="receipt${ext}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
});

// ── Заявки сезона ────────────────────────────────────────────────────

async function applications(x: Exec, seasonId: string, user: User) {
  const scope = scopeOf(await grantsFor(x, user), 'applications');
  const money = await grantsFor(x, user);
  const rows = (await x.select({ t: teams, d: divisions, club: clubsClub.name, owner: users.name }).from(teams).innerJoin(divisions, eq(divisions.id, teams.divisionId)).leftJoin(clubsClub, eq(clubsClub.id, teams.clubId))
    .leftJoin(users, eq(users.id, teams.ownerId)).where(and(eq(divisions.seasonId, seasonId), ne(teams.status, s.DRAFT))).orderBy(desc(teams.submittedAt), asc(teams.name))).filter((r) => !scope || scope.includes(r.d.id));
  const ids = rows.map((r) => r.t.id);
  const roster = ids.length ? await x.select({ team: members.teamId, status: players.status }).from(members).leftJoin(players, eq(players.userId, members.userId)).where(inArray(members.teamId, ids)) : [];
  return rows.map(({ t: team, d, club, owner }) => {
    const mine = roster.filter((r) => r.team === team.id);
    const seesMoney = allows(money, 'payments', 'view', d.id);
    return {
      id: team.id, name: team.name, country: team.country, city: team.city, club: club ?? '', owner: owner ?? '', division_id: d.id, division: d.name, gender: d.gender, status: team.status, squad_ok: team.squadOk,
      members: mine.length, unchecked: mine.filter((r) => r.status && r.status !== 'confirmed').length, submitted_at: isoPy(team.submittedAt),
      payment: seesMoney ? { status: feeRequired(d.fee) ? team.paymentStatus : 'free', fee: d.fee, amount: team.paymentAmount, at: isoPy(team.paymentAt) } : null,
    };
  });
}

const seasonParam = (request: Request) => new URL(request.url).searchParams.get('season') ?? '';

/** GET /api/league/applications/?season= — поданные заявки: свои лиги проверяющего. */
export const applicationsRoute = withLogin(async (request, _ctx, user) => {
  const season = seasonParam(request);
  if (!(await allowed(db(), user, 'applications', 'view'))) return json({ detail: 'Заявки видит Оргкомитет ЕЛНТ.' }, { status: 403 });
  return isUuid(season) ? json(await applications(db(), season, user)) : json([]);
});

const STATUS: Record<string, string> = { submitted: 'На проверке', accepted: 'Принята', rejected: 'Возвращена' };
const PAID: Record<string, string> = { none: 'Нет чека', review: 'Чек на проверке', confirmed: 'Подтверждён', returned: 'Чек возвращён', free: 'Без взноса' };
/** Ячейка CSV; ведущие =, +, -, @ — с апострофом: таблица не примет название команды за формулу. */
const cell = (v: unknown) => `"${String(v ?? '').replace(/^([=+\-@\t])/, "'$1").replace(/"/g, '""')}"`;

/** GET /api/league/applications/export/?season= — та же таблица файлом. */
export const exportRoute = withLogin(async (request, _ctx, user) => {
  const season = seasonParam(request);
  if (!isUuid(season) || !(await allowed(db(), user, 'applications', 'view'))) return notFound();
  const rows = await applications(db(), season, user);
  const lines = [['Команда', 'Страна', 'Город', 'Лига', 'Розыгрыш', 'Представитель', 'Игроков', 'Заявка', 'Состав', 'Взнос', 'Сумма'],
    ...rows.map((r) => [r.name, r.country, r.city, r.division, r.gender === 'm' ? 'Мужчины' : 'Женщины', r.owner, r.members, STATUS[r.status], r.squad_ok ? 'Проверен' : 'Не проверен', r.payment ? PAID[r.payment.status] : '', r.payment?.amount ?? ''])];
  return new Response('\ufeff' + lines.map((l) => l.map(cell).join(';')).join('\r\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="elnt-applications.csv"', 'Cache-Control': 'private, no-store' } });
});

/** PATCH /api/league/divisions/<id>/ {fee} — взнос лиги за сезон. */
export const divisionPatchRoute = withLogin(async (request, ctx: Ctx, user) => {
  const c = await divisionContext(db(), (await ctx.params).pk);
  if (!c) return notFound();
  const d = await readData(request);
  return run(async (x) => json(divisionData(await t.setFee(x, c.d, c.season, d.fee, user), c.season)));
});

// ── Реестр ───────────────────────────────────────────────────────────

/** GET /api/league/players/ — игроки, которых завели команды: ждущие первыми, с похожими из реестра. */
export const playersRoute = withLogin(async (_request, _ctx, user) => {
  const x = db();
  if (!(await allowed(x, user, 'registry', 'view'))) return json({ detail: 'Реестр ведёт менеджер реестра.' }, { status: 403 });
  return json(await t.registry(x, await allowed(x, user, 'personal', 'view'), scopeOf(await grantsFor(x, user), 'registry')));
});

/** GET /api/league/players/search/?q= — игроки реестра для замены дубля. */
export const playerSearchRoute = withLogin(async (request, _ctx, user) => {
  const x = db();
  if (!(await allowed(x, user, 'registry', 'edit', null))) return json({ detail: 'Реестр ведёт менеджер реестра.' }, { status: 403 });
  return json(await t.searchRegistry(x, new URL(request.url).searchParams.get('q') ?? ''));
});

/** У адреса без переменных Next `params` не передаёт — отсюда `?.`. */
const plain = (work: (x: Exec, d: Record<string, unknown>, user: User, id: string) => Promise<unknown>, status = 200) =>
  withLogin<{ params: Promise<{ pk?: string }> }>(async (request, ctx, user) => {
    const d = request.method === 'DELETE' ? {} : await readData(request);
    const pk = (await ctx.params)?.pk ?? '';
    return run(async (x) => json((await work(x, d, user, pk)) ?? { ok: true }, { status }));
  });

const reads = (work: (x: Exec, user: User, id: string) => Promise<unknown>) =>
  withLogin<{ params: Promise<{ pk?: string }> }>(async (_request, ctx, user) => {
    try { return json(await work(db(), user, (await ctx.params)?.pk ?? '')); } catch (e) { return refused(e); }
  });

export const playerDecideRoute = plain((x, d, user, id) => (isUuid(id) ? t.decidePlayer(x, id, d, user) : Promise.reject(new s.LeagueError('Игрок не найден.', 404))));

// ── Передачи, роли ────────────────────────────────────────


export const transfersRoute = reads((x, user) => office.transferList(x, user));
export const transferDecideRoute = plain((x, d, user, id) => office.decideTransfer(x, id, d, user));

export const rolesRoute = reads((x, user) => office.leagueRoles(x, user));
export const roleGiveRoute = plain((x, d, user) => office.giveRole(x, d, user), 201);
export const roleTakeRoute = plain((x, _d, user, id) => office.takeRole(x, id, user));
