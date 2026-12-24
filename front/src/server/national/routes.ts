import 'server-only';

import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { ratingRatingentry as entries, ratingRatingprofile as profiles, tournamentsTournament, usersUser } from '../db/schema';
import { withLogin, type User } from '../auth/session';
import { fileUrl, read, remove, save } from '../files/storage';
import { isoPy, json, localDateOf, localToday, noContent, notFound, readData } from '../http/drf';
import { truthy } from '../http/py';
import { fromCents, toCents } from '../rating/decimal';
import * as board from './board';
import * as fed from './federation';
import * as s from './services';
import * as umo from './umo';
import { cleanCard, scoreCard } from './umoCard';
import { parseUmoPdf, UmoPdfError } from './umoPdf';

/** PDF-карта UMO6 — не больше 10 МБ (значение наше; присланные карты — около 200 КБ). */
const PDF_MAX = 10 * 1024 * 1024;

/* Ручки национальной команды ✳ (перенос back/national/views.py — 29.11.2026; NATIONAL.md) — только
   переводят `services.ts` в HTTP. Ответы несут `access` / `can_*`: экран по ним решает, какие кнопки
   показать, и не повторяет правила. Файлы рапортов отдаются только через ручку с проверкой прав. */

type Ctx = { params: Promise<{ pk: string }> };
type UserRow = typeof usersUser.$inferSelect;

/** Ручка с ролями смотрящего; отказ правил — ответ с его кодом; запись — в транзакции. */
function route<C>(work: (x: Exec, v: s.Viewer, request: Request, ctx: C) => Promise<Response>, write = false) {
  return withLogin<C>(async (request, ctx, user) => {
    const run = async (x: Exec) => work(x, await s.viewerOf(x, user), request, ctx);
    try {
      return write ? await db().transaction(run) : await run(db());
    } catch (e) {
      if (e instanceof s.NationalError) return json({ detail: e.detail }, { status: e.status });
      throw e;
    }
  });
}

const pk = async (ctx: Ctx) => (await ctx.params).pk;

// ── Формы ответов ────────────────────────────────────────────────────

async function people(x: Exec, ids: string[]) {
  if (!ids.length) return new Map<string, ReturnType<typeof personWire>>();
  const rows = await x.select({ u: usersUser, card: profiles }).from(usersUser).leftJoin(profiles, eq(profiles.userId, usersUser.id)).where(inArray(usersUser.id, ids));
  return new Map(rows.map(({ u, card }) => [u.id, personWire(u, card)]));
}

function personWire(u: UserRow, card: typeof profiles.$inferSelect | null) {
  return {
    id: u.id, name: u.name, region: card ? card.region : '', birth_year: card ? card.birthYear : null,
    rating: card ? card.value : null, sex: card ? card.sex : '',
  };
}

const avatarOf = (m: s.Member, u: UserRow) => (m.avatar ? fileUrl(m.avatar) : fileUrl(u.avatar));

function access(m: s.Member, v: s.Viewer) {
  return {
    roster: s.isHeadStaff(v),
    plans: s.canSeePlans(m, v),
    plan_author: s.isHeadStaff(v) || s.isPersonalCoachOf(m, v),
    medical: s.isDoctor(v) ? 'full' : s.canSeePlans(m, v) ? 'summary' : null,
    sport: s.isPsychologist(v),
    umo: s.canReadUmo(v, m),
    images: s.isSelf(m, v),
  };
}

async function memberWire(x: Exec, m: s.Member, v: s.Viewer) {
  const [u] = await x.select().from(usersUser).where(eq(usersUser.id, m.userId));
  const person = (await people(x, [m.userId])).get(m.userId)!;
  const coach = m.personalCoachId ? (await x.select({ name: usersUser.name }).from(usersUser).where(eq(usersUser.id, m.personalCoachId)))[0] : null;
  const c = await s.clearance(x, m);
  const acc = access(m, v);
  const data: Record<string, unknown> = {
    id: m.id, person, squad: m.squad, age_group: m.ageGroup, division: m.division, avatar: avatarOf(m, u), figure: m.figure ? fileUrl(m.figure) : null,
    personal_coach: m.personalCoachId ? { id: m.personalCoachId, name: coach?.name } : null,
    clearance: { status: c.status, until: c.until }, limits: (await s.activeLimits(x, m)).length, access: acc,
  };
  if (acc.plans) data.plan = await s.planProgress(x, m);
  return data;
}

const recordWire = (r: typeof s.medical.$inferSelect, by: Map<string, string>) => ({
  id: r.id, kind: r.kind, date: r.date, title: r.title, note: r.note, load_limit: r.loadLimit, until: r.until, created_by: r.createdById ? by.get(r.createdById) ?? '' : '',
});

async function names(x: Exec, ids: (string | null)[]) {
  const want = [...new Set(ids.filter((v): v is string => !!v))];
  return new Map(want.length ? (await x.select({ id: usersUser.id, name: usersUser.name }).from(usersUser).where(inArray(usersUser.id, want))).map((u) => [u.id, u.name]) : []);
}

async function eventWires(x: Exec, list: s.Event[]) {
  const tids = [...new Set(list.map((e) => e.tournamentId).filter((t): t is string => !!t))];
  const t = new Map(tids.length ? (await x.select({ id: tournamentsTournament.id, name: tournamentsTournament.name }).from(tournamentsTournament).where(inArray(tournamentsTournament.id, tids))).map((r) => [r.id, r.name]) : []);
  return list.map((e) => ({
    id: e.id, kind: e.kind, title: e.title, city: e.city, starts_on: e.startsOn, ends_on: e.endsOn, age_group: e.ageGroup,
    tournament: e.tournamentId ? { id: e.tournamentId, name: t.get(e.tournamentId) } : null,
  }));
}

async function itemWires(x: Exec, list: s.Item[]) {
  const eids = [...new Set(list.map((i) => i.eventId).filter((e): e is string => !!e))];
  const ev = new Map(eids.length ? (await x.select().from(s.events).where(inArray(s.events.id, eids))).map((e) => [e.id, e]) : []);
  const today = localToday();
  return list.map((i) => {
    const event = i.eventId ? ev.get(i.eventId) : undefined;
    const [from, to] = board.itemDates(i, event);
    return {
      period: from ? { from, to } : null,
      state: from && to ? board.itemState(i, from, to, today) : i.done ? 'done' : 'planned',
      city: event ? event.city : '',
      id: i.id, kind: i.kind, title: i.title, starts_on: i.startsOn, due: i.due, done: i.done, event_id: i.eventId,
    };
  });
}

async function planWire(x: Exec, p: s.Plan, m: s.Member, v: s.Viewer) {
  const list = await s.planItems(x, [p.id]);
  const personal = s.isPersonalCoachOf(m, v);
  const open = p.status === 'draft' || p.status === 'returned';
  const reviewer = p.reviewedById ? (await names(x, [p.reviewedById])).get(p.reviewedById) ?? '' : '';
  return {
    id: p.id, starts_on: p.startsOn, ends_on: p.endsOn, goal: p.goal, status: p.status, review_comment: p.reviewComment, reviewed_by: reviewer,
    items: await itemWires(x, list), done: list.filter((i) => i.done).length, total: list.length,
    can_edit: s.isHeadStaff(v) || (personal && open), can_mark: s.isHeadStaff(v) || personal, can_submit: personal && open,
    can_review: s.isHeadStaff(v) && p.status === 'submitted',
  };
}

async function reportWire(x: Exec, r: s.Report, v: s.Viewer) {
  const [event] = await eventWires(x, (await x.select().from(s.events).where(eq(s.events.id, r.eventId))));
  const athleteIds = (await x.select({ u: s.reportAthletes.userId }).from(s.reportAthletes).where(eq(s.reportAthletes.travelreportId, r.id)).orderBy(asc(s.reportAthletes.id))).map((a) => a.u);
  const persons = await people(x, athleteIds);
  const history = await x.select().from(s.actions).where(eq(s.actions.reportId, r.id)).orderBy(asc(s.actions.at), asc(s.actions.id));
  const who = await names(x, [r.authorId, ...history.map((a) => a.byId)]);
  return {
    id: r.id, event, age_group: r.ageGroup, status: r.status, author: { id: r.authorId, name: who.get(r.authorId) },
    athletes: athleteIds.map((id) => persons.get(id)).filter(Boolean), text: r.text, file_name: r.file ? r.file.split('/').at(-1) : null,
    created_at: isoPy(r.createdAt), updated_at: isoPy(r.updatedAt),
    history: history.map((a) => ({ action: a.action, by: a.byId ? who.get(a.byId) ?? '' : '', comment: a.comment, at: isoPy(a.at) })),
    can_decide: s.isHeadStaff(v) && r.status === 'submitted', can_resubmit: r.authorId === v.user.id && r.status === 'returned',
    can_receive: s.isFederation(v) && r.status === 'approved',
  };
}

async function memberOr404(x: Exec, ctx: Ctx) {
  const m = await s.memberById(x, await pk(ctx));
  if (!m) throw new NotFound();
  return m;
}
class NotFound extends s.NationalError { constructor() { super('Не найдено.', 404); } }

// ── Состав ───────────────────────────────────────────────────────────

/** GET /api/national/me/ — что человеку доступно в сборной, и его карточка члена сборной. */
export const meRoute = route(async (x, v) => {
  const mine = await s.myMembership(x, v.user);
  return json({
    head_staff: s.isHeadStaff(v), team_coach_groups: v.teamGroups, personal_coach: s.isPersonalCoach(v), doctor: s.isDoctor(v), psychologist: s.isPsychologist(v),
    calendar: s.canReadCalendar(v), reports: s.canWriteReports(v), member: mine ? mine.id : null,
  });
});

/** GET /api/national/members/ — состав с местом в рейтинг-листе. */
export const membersRoute = route(async (x, v) => {
  const list = await s.visibleMembers(x, v);
  const values = (await x.select({ v: profiles.value }).from(profiles).where(isNull(profiles.removedAt))).map((r) => toCents(r.v));
  const cards = new Map(list.length ? (await x.select().from(profiles).where(inArray(profiles.userId, list.map((m) => m.userId)))).map((p) => [p.userId, p]) : []);
  const out = [];
  for (const m of list) {
    const card = cards.get(m.userId);
    out.push({ ...(await memberWire(x, m, v)), place: card ? values.filter((val) => val > toCents(card.value)).length + 1 : null });
  }
  return json(out);
});

/** POST /api/national/members/ {user_id, squad, age_group, division} */
export const memberAddRoute = route(async (x, v, request) => {
  const d = await readData(request);
  const m = await s.addMember(x, d.user_id, d.squad || 'main', d.age_group || 'adult', v, d.division || 'main');
  return json(await memberWire(x, m, v), { status: 201 });
}, true);

/** GET /api/national/members/candidates/?q= */
export const candidatesRoute = route(async (x, v, request) => {
  const found = await s.candidates(x, new URL(request.url).searchParams.get('q') ?? '', v);
  const p = await people(x, found.map((u) => u.id));
  return json(found.map((u) => p.get(u.id)));
});

/** GET /api/national/members/personal-coaches/ */
export const personalCoachesRoute = route(async (x, v) => json(await s.personalCoaches(x, v)));

/** GET /api/national/members/<id>/ — карточка с профилем. */
export const memberRoute = route(async (x, v, _r, ctx: Ctx) => {
  const m = await memberOr404(x, ctx);
  await s.requireMember(x, m, v);
  const [u] = await x.select().from(usersUser).where(eq(usersUser.id, m.userId));
  const [card] = await x.select().from(profiles).where(eq(profiles.userId, m.userId));
  const phone = u.phone && (u.phone[0] === '+' || /\d/.test(u.phone[0])) ? u.phone : '';
  return json({
    ...(await memberWire(x, m, v)),
    profile: { avatar: avatarOf(m, u), email: u.email || '', phone, birth_date: card?.birthDate ?? null, joined: localDateOf(m.addedAt) },
  });
});

/** PATCH /api/national/members/<id>/ {squad, age_group, division, personal_coach_id} */
export const memberPatchRoute = route(async (x, v, request, ctx: Ctx) => {
  const m = await memberOr404(x, ctx);
  return json(await memberWire(x, await s.updateMember(x, m, await readData(request), v), v));
}, true);

/** DELETE /api/national/members/<id>/ */
export const memberDeleteRoute = route(async (x, v, _r, ctx: Ctx) => {
  await s.removeMember(x, await memberOr404(x, ctx), v);
  return noContent();
}, true);

// ── Медкарта, спортивная карточка, история ───────────────────────────

/** GET /api/national/members/<id>/medical/ — врачу целиком; ведущим подготовку — допуск и ограничения. */
export const medicalRoute = route(async (x, v, _r, ctx: Ctx) => {
  const m = await memberOr404(x, ctx);
  const c = await s.clearance(x, m);
  const head = { clearance: { status: c.status, until: c.until } };
  if (s.isDoctor(v)) {
    const rows = await x.select().from(s.medical).where(eq(s.medical.memberId, m.id)).orderBy(desc(s.medical.date), desc(s.medical.createdAt), desc(s.medical.id));
    const by = await names(x, rows.map((r) => r.createdById));
    return json({ ...head, full: true, records: rows.map((r) => recordWire(r, by)) });
  }
  if (!s.canSeePlans(m, v)) throw new s.NationalError('Медицинская карта вам не видна.', 403);
  return json({ ...head, full: false, limits: (await s.activeLimits(x, m)).map((r) => ({ load_limit: r.loadLimit, until: r.until })), umo: s.canReadUmo(v, m) });
});

/** POST /api/national/members/<id>/medical/ */
export const medicalAddRoute = route(async (x, v, request, ctx: Ctx) => {
  const m = await memberOr404(x, ctx);
  const r = await s.addMedical(x, m, await readData(request), v);
  return json(recordWire(r, await names(x, [r.createdById])), { status: 201 });
}, true);

/** DELETE /api/national/medical/<id>/ */
export const medicalDeleteRoute = route(async (x, v, _r, ctx: Ctx) => ((await s.deleteMedical(x, await pk(ctx), v)) ? noContent() : notFound()), true);

const sportWire = (r: typeof s.sport.$inferSelect, by: Map<string, string>) => ({ id: r.id, date: r.date, text: r.text, created_by: r.createdById ? by.get(r.createdById) ?? '' : '' });

/** GET /api/national/members/<id>/sport/ — только психологам. */
export const sportRoute = route(async (x, v, _r, ctx: Ctx) => {
  s.requirePsychologist(v);
  const m = await memberOr404(x, ctx);
  const rows = await x.select().from(s.sport).where(eq(s.sport.memberId, m.id)).orderBy(desc(s.sport.date), desc(s.sport.createdAt), desc(s.sport.id));
  const by = await names(x, rows.map((r) => r.createdById));
  return json(rows.map((r) => sportWire(r, by)));
});

/** POST /api/national/members/<id>/sport/ */
export const sportAddRoute = route(async (x, v, request, ctx: Ctx) => {
  const m = await memberOr404(x, ctx);
  const r = await s.addSportRecord(x, m, await readData(request), v);
  return json(sportWire(r, await names(x, [r.createdById])), { status: 201 });
}, true);

/** DELETE /api/national/sport/<id>/ */
export const sportDeleteRoute = route(async (x, v, _r, ctx: Ctx) => ((await s.deleteSportRecord(x, await pk(ctx), v)) ? noContent() : notFound()), true);

/** GET /api/national/members/<id>/history/ — сборы и старты из согласованных рапортов (ушедших в федерацию и принятых ею)
 *  и турниры с изменением рейтинга. */
export const historyRoute = route(async (x, v, _r, ctx: Ctx) => {
  const m = await memberOr404(x, ctx);
  s.requirePlans(m, v);
  type Row = { kind: string; date: string; ends_on: string | null; title: string; city: string; delta: number | null; wins?: number; losses?: number };
  const rows: Row[] = [];
  const approved = await x.select({ r: s.reports, e: s.events }).from(s.reports).innerJoin(s.reportAthletes, eq(s.reportAthletes.travelreportId, s.reports.id))
    .innerJoin(s.events, eq(s.events.id, s.reports.eventId)).where(and(inArray(s.reports.status, fed.IN_FEDERATION), eq(s.reportAthletes.userId, m.userId)))
    .orderBy(desc(s.reports.createdAt), desc(s.reports.id));
  const seen = new Set<string>();
  for (const { r, e } of approved) {
    if (seen.has(r.eventId)) continue;
    seen.add(r.eventId);
    rows.push({ kind: e.kind, date: e.startsOn, ends_on: e.endsOn, title: e.title, city: e.city, delta: null });
  }
  const list = await x.select({ e: entries, t: tournamentsTournament }).from(entries).innerJoin(profiles, eq(profiles.id, entries.profileId))
    .innerJoin(tournamentsTournament, eq(tournamentsTournament.id, entries.tournamentId))
    .where(and(eq(profiles.userId, m.userId), eq(entries.isReverted, false))).orderBy(desc(entries.occurredAt), desc(entries.createdAt), desc(entries.id));
  const byTournament = new Map<string, Row & { cents: number }>();
  for (const { e, t } of list) {
    const row = byTournament.get(t.id) ?? { kind: 'tournament', date: e.occurredAt, ends_on: null, title: t.name, city: t.city || '', delta: 0, cents: 0, wins: 0, losses: 0 };
    row.cents += toCents(e.delta);
    if (e.occurredAt < row.date) row.date = e.occurredAt;
    if (e.won === true) row.wins! += 1;
    else if (e.won === false) row.losses! += 1;
    byTournament.set(t.id, row);
  }
  for (const r of byTournament.values()) rows.push(r);
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return json(rows.map((r) => {
    const { cents, ...rest } = r as Row & { cents?: number };
    return { ...rest, delta: cents !== undefined ? fromCents(cents) : null };
  }));
});

// ── Планы ────────────────────────────────────────────────────────────

/** GET /api/national/members/<id>/plans/ */
export const plansRoute = route(async (x, v, _r, ctx: Ctx) => {
  const m = await memberOr404(x, ctx);
  s.requirePlans(m, v);
  const out = [];
  for (const p of await s.memberPlans(x, m.id)) out.push(await planWire(x, p, m, v));
  return json(out);
});

/** POST /api/national/members/<id>/plans/ {starts_on, ends_on, goal} */
export const planCreateRoute = route(async (x, v, request, ctx: Ctx) => {
  const m = await memberOr404(x, ctx);
  return json(await planWire(x, await s.createPlan(x, m, await readData(request), v), m, v), { status: 201 });
}, true);

async function planOr404(x: Exec, ctx: Ctx) {
  const c = await s.planContext(x, await pk(ctx));
  if (!c) throw new NotFound();
  return c;
}

/** PATCH /api/national/plans/<id>/ */
export const planPatchRoute = route(async (x, v, request, ctx: Ctx) => {
  const c = await planOr404(x, ctx);
  return json(await planWire(x, await s.updatePlan(x, c.plan, c.member, await readData(request), v), c.member, v));
}, true);

/** DELETE /api/national/plans/<id>/ */
export const planDeleteRoute = route(async (x, v, _r, ctx: Ctx) => {
  const c = await planOr404(x, ctx);
  await s.deletePlan(x, c.plan, c.member, v);
  return noContent();
}, true);

/** POST /api/national/plans/<id>/submit/ */
export const planSubmitRoute = route(async (x, v, _r, ctx: Ctx) => {
  const c = await planOr404(x, ctx);
  return json(await planWire(x, await s.submitPlan(x, c.plan, c.member, v), c.member, v));
}, true);

/** POST /api/national/plans/<id>/review/ {approve, comment} */
export const planReviewRoute = route(async (x, v, request, ctx: Ctx) => {
  const c = await planOr404(x, ctx);
  const d = await readData(request);
  return json(await planWire(x, await s.reviewPlan(x, c.plan, truthy(d.approve), d.comment, v), c.member, v));
}, true);

/** POST /api/national/plans/<id>/items/ */
export const planItemAddRoute = route(async (x, v, request, ctx: Ctx) => {
  const c = await planOr404(x, ctx);
  const item = await s.addItem(x, c.plan, c.member, await readData(request), v);
  return json((await itemWires(x, [item]))[0], { status: 201 });
}, true);

async function itemOr404(x: Exec, ctx: Ctx) {
  const c = await s.itemContext(x, await pk(ctx));
  if (!c) throw new NotFound();
  return c;
}

/** PATCH /api/national/plan-items/<id>/ {starts_on, due} | {done} */
export const planItemPatchRoute = route(async (x, v, request, ctx: Ctx) => {
  const c = await itemOr404(x, ctx);
  const d = await readData(request);
  let item = c.item;
  if ('due' in d || 'starts_on' in d) item = await s.moveItem(x, c, s.day(d.starts_on, 'Начало'), s.day(d.due, 'Срок'), v);
  if ('done' in d) item = await s.setItemDone(x, { ...c, item }, truthy(d.done), v);
  return json((await itemWires(x, [item]))[0]);
}, true);

/** DELETE /api/national/plan-items/<id>/ */
export const planItemDeleteRoute = route(async (x, v, _r, ctx: Ctx) => {
  await s.deleteItem(x, await itemOr404(x, ctx), v);
  return noContent();
}, true);

/** GET /api/national/plans/board/?from=&to= — доска планов. */
export const boardRoute = route(async (x, v, request) => {
  if (!(s.isHeadStaff(v) || v.teamGroups.length || s.isPersonalCoach(v))) throw new s.NationalError('Планы подготовки видят тренерский штаб и личный тренер.', 403);
  const q = new URL(request.url).searchParams;
  const today = localToday();
  const [start, end] = board.window(s.day(q.get('from'), 'С'), s.day(q.get('to'), 'По'), today);
  const rows = await board.planBoard(x, v, start, end, today);
  const persons = await people(x, rows.map((r) => r.member.userId));
  const users = new Map(rows.length ? (await x.select().from(usersUser).where(inArray(usersUser.id, rows.map((r) => r.member.userId)))).map((u) => [u.id, u]) : []);
  const coaches = await names(x, rows.map((r) => r.member.personalCoachId));
  const out = [];
  for (const r of rows) {
    const m = r.member;
    const planItems = r.plan ? await s.planItems(x, [r.plan.id]) : [];
    out.push({
      member: {
        id: m.id, person: persons.get(m.userId), squad: m.squad, age_group: m.ageGroup, avatar: avatarOf(m, users.get(m.userId)!),
        personal_coach: m.personalCoachId ? { id: m.personalCoachId, name: coaches.get(m.personalCoachId) ?? '' } : null,
      },
      can_mark: s.isHeadStaff(v) || m.personalCoachId === v.user.id,
      can_add: !!r.plan && (s.isHeadStaff(v) || (m.personalCoachId === v.user.id && ['draft', 'returned'].includes(r.plan.status))),
      can_create_plan: s.isHeadStaff(v) || m.personalCoachId === v.user.id,
      plan: r.plan ? {
        id: r.plan.id, status: r.plan.status, starts_on: r.plan.startsOn, ends_on: r.plan.endsOn, goal: r.plan.goal,
        done: planItems.filter((i) => i.done).length, total: planItems.length,
      } : null,
      items: r.items.map((i) => ({
        id: i.item.id, title: i.title, kind: i.kind, starts_on: i.startsOn, ends_on: i.endsOn, state: i.state, plan_status: i.planStatus,
        can_move: i.kind === 'work' && s.canEditPlan(i.plan, m, v), city: i.event ? i.event.city : '',
      })),
    });
  }
  return json({ from: start, to: end, today, rows: out });
});

// ── Календарь подготовки ─────────────────────────────────────────────

/** GET /api/national/events/ */
export const eventsRoute = route(async (x, v) => json({ can_edit: s.isHeadStaff(v), events: await eventWires(x, await s.allEvents(x, v)) }));

/** POST /api/national/events/ */
export const eventCreateRoute = route(async (x, v, request) => json((await eventWires(x, [await s.createEvent(x, await readData(request), v)]))[0], { status: 201 }), true);

async function eventOr404(x: Exec, ctx: Ctx) {
  const e = await s.eventById(x, await pk(ctx));
  if (!e) throw new NotFound();
  return e;
}

/** PATCH /api/national/events/<id>/ */
export const eventPatchRoute = route(async (x, v, request, ctx: Ctx) =>
  json((await eventWires(x, [await s.updateEvent(x, await eventOr404(x, ctx), await readData(request), v)]))[0]), true);

/** DELETE /api/national/events/<id>/ */
export const eventDeleteRoute = route(async (x, v, _r, ctx: Ctx) => {
  await s.deleteEvent(x, await eventOr404(x, ctx), v);
  return noContent();
}, true);

// ── Рапорты ──────────────────────────────────────────────────────────

/** Тело рапорта: JSON или форма с файлом; `athlete_ids` — списком или через запятую. */
async function reportBody(request: Request) {
  const type = request.headers.get('content-type') ?? '';
  if (!type.includes('multipart/form-data') && !type.includes('application/x-www-form-urlencoded')) return { data: await readData(request), file: null as s.Upload | null };
  const form = await request.formData();
  const data: Record<string, unknown> = {};
  for (const [k, val] of form.entries()) if (typeof val === 'string' && k !== 'athlete_ids') data[k] = val;
  if (form.has('athlete_ids')) {
    let ids = form.getAll('athlete_ids').filter((i): i is string => typeof i === 'string');
    if (ids.length === 1 && ids[0].includes(',')) ids = ids[0].split(',');
    data.athlete_ids = ids.filter(Boolean);
  }
  const f = form.get('file');
  const file = f && typeof f !== 'string' && f.size ? { name: f.name, data: new Uint8Array(await f.arrayBuffer()) } : null;
  return { data, file };
}

const storeReportFile = (id: string, f: s.Upload) => save(`national/reports/${id}`, f.name, f.data);

/** GET /api/national/reports/ */
export const reportsRoute = route(async (x, v) => {
  const out = [];
  for (const r of await s.visibleReports(x, v)) out.push(await reportWire(x, r, v));
  return json(out);
});

/** POST /api/national/reports/ — JSON или форма с файлом. */
export const reportCreateRoute = route(async (x, v, request) => {
  const { data, file } = await reportBody(request);
  return json(await reportWire(x, await s.createReport(x, data, file, v, storeReportFile), v), { status: 201 });
}, true);

/** GET /api/national/reports/candidates/?q= */
export const reportCandidatesRoute = route(async (x, v, request) => {
  const found = await s.reportCandidates(x, new URL(request.url).searchParams.get('q') ?? '', v);
  const p = await people(x, found.map((u) => u.id));
  return json(found.map((u) => p.get(u.id)));
});

async function visibleReport(x: Exec, v: s.Viewer, ctx: Ctx) {
  const id = await pk(ctx);
  const r = (await s.visibleReports(x, v)).find((row) => row.id === id);
  if (!r) throw new s.NationalError('Рапорт не найден.', 404);
  return r;
}

/** GET /api/national/reports/<id>/ */
export const reportRoute = route(async (x, v, _r, ctx: Ctx) => json(await reportWire(x, await visibleReport(x, v, ctx), v)));

/** PATCH /api/national/reports/<id>/ — автор дорабатывает возвращённый рапорт. */
export const reportPatchRoute = route(async (x, v, request, ctx: Ctx) => {
  const r = await visibleReport(x, v, ctx);
  const { data, file } = await reportBody(request);
  const body: Record<string, unknown> = { comment: data.comment };
  if ('text' in data) body.text = data.text;
  if ('athlete_ids' in data) body.athlete_ids = data.athlete_ids ?? [];
  await s.resubmitReport(x, r, body, file, v, storeReportFile);
  return json(await reportWire(x, (await x.select().from(s.reports).where(eq(s.reports.id, r.id)))[0], v));
}, true);

/** POST /api/national/reports/<id>/decide/ {decision, comment} */
export const reportDecideRoute = route(async (x, v, request, ctx: Ctx) => {
  const r = await visibleReport(x, v, ctx);
  const d = await readData(request);
  await s.decideReport(x, r, d.decision, d.comment, v);
  return json(await reportWire(x, (await x.select().from(s.reports).where(eq(s.reports.id, r.id)))[0], v));
}, true);

// ── Рапорты в федерации ✳ (30.11.2026, `federation.ts`) ───────────────

/** GET /api/national/federation/reports/ — рапорты, дошедшие до федерации. */
export const federationReportsRoute = route(async (x, v) => {
  const out = [];
  for (const r of await fed.federationReports(x, v)) out.push(await reportWire(x, r, v));
  return json(out);
});

/** POST /api/national/federation/reports/<id>/decide/ {decision: receive | return, comment} */
export const federationDecideRoute = route(async (x, v, request, ctx: Ctx) => {
  const r = await visibleReport(x, v, ctx);
  const d = await readData(request);
  await fed.decideAsFederation(x, r, d.decision, d.comment, v);
  return json(await reportWire(x, (await x.select().from(s.reports).where(eq(s.reports.id, r.id)))[0], v));
}, true);

/** GET /api/national/federation/summary/?period=upcoming|past|all — сводный рапорт по мероприятиям. */
export const federationSummaryRoute = route(async (x, v, request) => {
  const raw = new URL(request.url).searchParams.get('period');
  const period: fed.SummaryPeriod = raw === 'past' || raw === 'all' ? raw : 'upcoming';
  const groups = await fed.federationSummary(x, v, period);
  const wires = await eventWires(x, groups.map((g) => g.event));
  const persons = await people(x, groups.flatMap((g) => g.athletes.map((a) => a.userId)));
  const who = await names(x, groups.flatMap((g) => g.reports.map((r) => r.authorId)));
  return json({
    period,
    events: groups.map((g, i) => {
      const ageOf = new Map(g.reports.map((r) => [r.id, r.ageGroup]));
      const authorOf = new Map(g.reports.map((r) => [r.id, who.get(r.authorId) ?? '']));
      return {
        event: wires[i],
        reports: g.reports.map((r) => ({ id: r.id, age_group: r.ageGroup, status: r.status, author: who.get(r.authorId) ?? '' })),
        athletes: g.athletes.map((a) => ({ ...persons.get(a.userId)!, age_group: ageOf.get(a.reportId), coach: authorOf.get(a.reportId), report_id: a.reportId })),
      };
    }),
  });
});

const MIME: Record<string, string> = {
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', png: 'image/png', jpg: 'image/jpeg',
  jpeg: 'image/jpeg', txt: 'text/plain', rtf: 'application/rtf', zip: 'application/zip',
};

/** GET /api/national/reports/<id>/file/ — файл рапорта с проверкой прав (как `FileResponse` Django). */
export const reportFileRoute = route(async (x, v, _r, ctx: Ctx) => {
  const r = await visibleReport(x, v, ctx);
  const bytes = r.file ? await read(r.file) : null;
  if (!r.file || !bytes) throw new s.NationalError('Файла у рапорта нет.', 404);
  const name = r.file.split('/').at(-1)!;
  const ascii = /^[\x20-\x7e]*$/.test(name) && !/["\\]/.test(name);
  return new Response(Uint8Array.from(bytes).buffer, {
    headers: {
      'Content-Type': MIME[name.split('.').at(-1)!.toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': String(bytes.length),
      'Content-Disposition': ascii ? `inline; filename="${name}"` : `inline; filename*=utf-8''${encodeURIComponent(name)}`,
    },
  });
});

// ── УМО ──────────────────────────────────────────────────────────────

/** Следующий осмотр — через 3 месяца после последнего (шаблон: раз в 3 месяца). */
function plusThreeMonths(d: string) {
  const [y, m, day] = d.split('-').map(Number);
  const months = m - 1 + 3;
  const ny = y + Math.floor(months / 12);
  const nm = (months % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

async function umoWire(x: Exec, m: s.Member, v: s.Viewer) {
  const exams = await x.select().from(s.umoExams).where(eq(s.umoExams.memberId, m.id)).orderBy(asc(s.umoExams.date), asc(s.umoExams.createdAt), asc(s.umoExams.id));
  const values = exams.length ? await x.select().from(s.umoValues).where(inArray(s.umoValues.examId, exams.map((e) => e.id))).orderBy(asc(s.umoValues.id)) : [];
  const byExam = new Map<string, Record<string, string>>();
  for (const val of values) byExam.set(val.examId, { ...(byExam.get(val.examId) ?? {}), [val.code]: val.value });
  const [card] = await x.select({ sex: profiles.sex }).from(profiles).where(eq(profiles.userId, m.userId));
  const sex = card ? card.sex : '';
  const height = (e: (typeof exams)[number]) => (e.heightCm !== null && Number(e.heightCm) ? Number(e.heightCm) : null);
  const by = await names(x, exams.map((e) => e.createdById));
  const cards = exams.length ? await x.select().from(s.umoCards).where(inArray(s.umoCards.examId, exams.map((e) => e.id))) : [];
  const cardOf = new Map(cards.map((c) => [c.examId, c]));
  // Карту видят врач и штаб; сам спортсмен — нет: в ней диагнозы (как у записей медкарты — NATIONAL.md).
  const seesCard = s.isDoctor(v) || s.isHeadStaff(v);
  const cardWire = (id: string) => {
    const c = cardOf.get(id);
    if (!c || !seesCard) return null;
    // Прочитанное из базы проходит ту же проверку: старая запись без нового поля читается пустым полем.
    const card = cleanCard({ blocks: c.blocks, support: c.support, main: c.main, watch: c.watch, actions: c.actions, plan: c.plan, clearanceUntil: c.clearanceUntil, loadLimit: c.loadLimit, limitUntil: c.limitUntil });
    return { ...card, ...scoreCard(card), updated_at: c.updatedAt };
  };
  return {
    sex, can_edit: s.isDoctor(v), next_planned: exams.length ? plusThreeMonths(exams[exams.length - 1].date) : null,
    exams: exams.map((e) => ({
      id: e.id, date: e.date, height_cm: height(e), stage: e.stage, load_note: e.loadNote, illnesses: e.illnesses, conditions: e.conditions,
      supplements: e.supplements, note: e.note, created_by: e.createdById ? by.get(e.createdById) ?? '' : '', values: byExam.get(e.id) ?? {}, card: cardWire(e.id),
    })),
    blocks: umo.table(exams.map((e) => ({ values: byExam.get(e.id) ?? {}, height: height(e) })), sex),
  };
}

/** GET /api/national/members/<id>/umo/ */
export const umoRoute = route(async (x, v, _r, ctx: Ctx) => {
  const m = await memberOr404(x, ctx);
  if (!s.canReadUmo(v, m)) throw new s.NationalError('УМО вам не видно.', 403);
  return json(await umoWire(x, m, v));
});

/** POST /api/national/members/<id>/umo/ — врач. */
export const umoAddRoute = route(async (x, v, request, ctx: Ctx) => {
  const m = await memberOr404(x, ctx);
  await s.addUmoExam(x, m, await readData(request), v);
  return json(await umoWire(x, m, v), { status: 201 });
}, true);

async function examOr404(x: Exec, ctx: Ctx) {
  const e = await s.umoExamById(x, await pk(ctx));
  if (!e) throw new NotFound();
  return e;
}

/** PATCH /api/national/umo/<id>/ */
export const umoPatchRoute = route(async (x, v, request, ctx: Ctx) => {
  const e = await examOr404(x, ctx);
  await s.updateUmoExam(x, e, await readData(request), v);
  return json(await umoWire(x, (await s.memberById(x, e.memberId))!, v));
}, true);

/** PUT /api/national/umo/<id>/card/ — карта состояния осмотра целиком; только врач. Ответ — УМО спортсмена. */
export const umoCardRoute = route(async (x, v, request, ctx: Ctx) => {
  const e = await examOr404(x, ctx);
  await s.saveUmoCard(x, e, await readData(request), v);
  return json(await umoWire(x, (await s.memberById(x, e.memberId))!, v));
});

/** POST /api/national/umo/<id>/card/parse/ — PDF-карта UMO6 врача → черновик карты ✳ (06.12.2026). Ничего не
 *  сохраняет: черновик возвращается врачу, он смотрит и сохраняет сам. Только врач; карта другого спортсмена
 *  (фамилия в шапке не та) — отказ. */
export const umoCardParseRoute = route(async (x, v, request, ctx: Ctx) => {
  const e = await examOr404(x, ctx);
  if (!s.isDoctor(v)) throw new s.NationalError('Медицинскую карту ведёт врач сборной.', 403);
  const form = await request.formData().catch(() => null);
  const f = form?.get('file');
  if (!f || typeof f === 'string') throw new s.NationalError('Нет файла.');
  if (f.size > PDF_MAX) throw new s.NationalError('Файл — не больше 10 МБ.');
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) throw new s.NationalError('Нужен PDF карты UMO6.');
  let pages: string[];
  try {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: false });
    pages = text as string[];
  } catch {
    throw new s.NationalError('PDF не читается.');
  }
  let parsed;
  try {
    parsed = parseUmoPdf(pages);
  } catch (err) {
    if (err instanceof UmoPdfError) throw new s.NationalError(err.message);
    throw err;
  }
  const m = (await s.memberById(x, e.memberId))!;
  const [owner] = await x.select({ name: usersUser.name }).from(usersUser).where(eq(usersUser.id, m.userId));
  const surname = (owner?.name ?? '').split(/\s+/)[0];
  if (surname && parsed.surname.toLowerCase() !== surname.toLowerCase()) {
    throw new s.NationalError(`Это карта другого спортсмена: «${parsed.surname}».`);
  }
  return json({ card: parsed.card, date: parsed.date });
}, true);

/** DELETE /api/national/umo/<id>/ — ответ: УМО спортсмена без этого осмотра. */
export const umoDeleteRoute = route(async (x, v, _r, ctx: Ctx) => {
  const e = await examOr404(x, ctx);
  await s.deleteUmoExam(x, e, v);
  return json(await umoWire(x, (await s.memberById(x, e.memberId))!, v));
}, true);

// ── Снимки члена сборной ─────────────────────────────────────────────

const IMAGE_MAX = 8 * 1024 * 1024; // 8 МБ — предел наш
type ImageCtx = { params: Promise<{ pk: string; kind: string }> };

async function imageTarget(x: Exec, v: s.Viewer, ctx: ImageCtx) {
  const { pk: id, kind } = await ctx.params;
  const m = await s.memberById(x, id);
  if (!m) throw new NotFound();
  if (!s.isSelf(m, v)) throw new s.NationalError('Снимки меняет сам спортсмен.', 403);
  if (kind !== 'avatar' && kind !== 'figure') throw new s.NationalError('Снимок — аватар или фигура.');
  return { m, kind: kind as 'avatar' | 'figure' };
}

/** POST /api/national/members/<id>/images/<avatar|figure>/ — файл формой. */
export const imageUploadRoute = route(async (x, v, request, ctx: ImageCtx) => {
  const form = await request.formData().catch(() => null);
  const f = form?.get('file');
  const { pk: id } = await ctx.params;
  if (!(await s.memberById(x, id))) throw new NotFound();
  if (!f || typeof f === 'string') throw new s.NationalError('Нет файла.');
  const { m, kind } = await imageTarget(x, v, ctx);
  if (f.size > IMAGE_MAX) throw new s.NationalError('Снимок — не больше 8 МБ.');
  if ((f.type || '').split('/')[0] !== 'image') throw new s.NationalError('Нужен снимок: JPG, PNG или WebP.');
  const name = await save(kind === 'avatar' ? 'national/avatars' : 'national/figures', f.name, new Uint8Array(await f.arrayBuffer()));
  await remove(m[kind] || null);
  const [saved] = await x.update(s.members).set({ [kind]: name }).where(eq(s.members.id, m.id)).returning();
  return json(await memberWire(x, saved, v));
}, true);

/** DELETE /api/national/members/<id>/images/<avatar|figure>/ — снять снимок. */
export const imageDeleteRoute = route(async (x, v, _r, ctx: ImageCtx) => {
  const { m, kind } = await imageTarget(x, v, ctx);
  await remove(m[kind] || null);
  const [saved] = await x.update(s.members).set({ [kind]: '' }).where(eq(s.members.id, m.id)).returning();
  return json(await memberWire(x, saved, v));
}, true);

