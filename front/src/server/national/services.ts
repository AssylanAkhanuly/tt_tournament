import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, desc, eq, exists, ilike, inArray, isNull, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  nationalMedicalrecord as medical, nationalNationalteammember as members, nationalPlanitem as items, nationalReportaction as actions,
  nationalSportrecord as sport, nationalTrainingevent as events, nationalTrainingplan as plans, nationalTravelreport as reports,
  nationalTravelreportAthletes as reportAthletes, nationalUmocard as umoCards, nationalUmoexam as umoExams, nationalUmovalue as umoValues, ratingRatingprofile as profiles,
  tournamentsTournament, usersRole, usersUser,
} from '../db/schema';
import type { User } from '../auth/session';
import { localToday, nowMicro } from '../http/drf';
import * as umo from './umo';
import { cleanCard, UmoCardError } from './umoCard';

/* Правила национальной команды ✳ (перенос back/national/services.py — 29.11.2026; NATIONAL.md). Ручки
   (`routes.ts`) только переводят их в HTTP. Кто что может — таблица в NATIONAL.md: штаб (главный тренер и
   консультант) — состав, календарь, согласование; тренер сборной — своя возрастная группа; личный тренер —
   свои спортсмены; врач — медкарта и УМО; психолог — спортивная карточка; старший тренер региона — рапорты;
   сам спортсмен — своя карточка только смотреть. */

export class NationalError extends Error {
  constructor(public detail: string, public status = 400) { super(detail); }
}

export type Member = typeof members.$inferSelect;
export type Plan = typeof plans.$inferSelect;
export type Item = typeof items.$inferSelect;
export type Event = typeof events.$inferSelect;
export type Report = typeof reports.$inferSelect;
type UserRow = typeof usersUser.$inferSelect;

export const SQUADS = ['main', 'extended'];
export const AGES = ['cadet', 'junior', 'adult'];
export const DIVISIONS = ['main', 'para', 'deaf'];

// ── Кто есть кто ─────────────────────────────────────────────────────

/** Роли смотрящего, прочитанные один раз на запрос. */
export interface Viewer {
  user: User;
  kinds: Set<string>;
  teamGroups: string[];
  regions: string[];
}

export async function viewerOf(x: Exec, user: User): Promise<Viewer> {
  const roles = await x.select().from(usersRole).where(eq(usersRole.userId, user.id));
  return {
    user,
    kinds: new Set(roles.map((r) => r.kind)),
    teamGroups: roles.filter((r) => r.kind === 'national_team_coach' && r.ageGroup).map((r) => r.ageGroup),
    regions: roles.filter((r) => r.kind === 'regional_head_coach' && r.region).map((r) => r.region),
  };
}

/** Главный тренер или тренер-консультант (его полная копия). */
export const isHeadStaff = (v: Viewer) => v.kinds.has('national_head_coach') || v.kinds.has('national_consultant');
export const isDoctor = (v: Viewer) => v.kinds.has('national_doctor');
export const isPsychologist = (v: Viewer) => v.kinds.has('national_psychologist');
export const isPersonalCoach = (v: Viewer) => v.kinds.has('personal_coach');
export const isNationalStaff = (v: Viewer) => isHeadStaff(v) || v.teamGroups.length > 0 || isPersonalCoach(v) || isDoctor(v) || isPsychologist(v);

function requireStaff(v: Viewer) {
  if (!isNationalStaff(v)) throw new NationalError('Только штаб национальной команды.', 403);
}
export function requireCoach(v: Viewer) {
  if (!isHeadStaff(v)) throw new NationalError('Только главный тренер национальной команды или тренер-консультант.', 403);
}
function requireDoctor(v: Viewer) {
  if (!isDoctor(v)) throw new NationalError('Медицинскую карту ведёт врач сборной.', 403);
}
export function requirePsychologist(v: Viewer) {
  if (!isPsychologist(v)) throw new NationalError('Спортивную карточку ведёт психолог сборной.', 403);
}

function choice(value: unknown, values: string[], label: string): string {
  if (typeof value !== 'string' || !values.includes(value)) throw new NationalError(`Неизвестное значение поля «${label}».`);
  return value;
}

/** Дата ГГГГ-ММ-ДД из запроса; пусто — null; не дата — отказ с названием поля. */
export function day(value: unknown, label: string): string | null {
  if (value === null || value === undefined || value === '') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  const d = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
  if (!m || !d || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) throw new NationalError(`«${label}» — не дата.`);
  return String(value);
}

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v)).trim();
const clip = (s: string, n: number) => [...s].slice(0, n).join('');

// ── Состав ───────────────────────────────────────────────────────────

/** Кого видит человек: штаб, врач и психолог — всех; тренер сборной — свои группы; личный тренер — своих. */
export function visibleWhere(v: Viewer): SQL | undefined {
  requireStaff(v);
  if (isHeadStaff(v) || isDoctor(v) || isPsychologist(v)) return undefined;
  const conds = [eq(members.personalCoachId, v.user.id)];
  if (v.teamGroups.length) conds.push(inArray(members.ageGroup, v.teamGroups));
  return or(...conds);
}

export const visibleMembers = async (x: Exec, v: Viewer) =>
  (await x.select({ m: members }).from(members).innerJoin(usersUser, eq(usersUser.id, members.userId)).where(visibleWhere(v)).orderBy(asc(usersUser.name), asc(members.id))).map((r) => r.m);

export const isSelf = (m: Member, v: Viewer) => m.userId === v.user.id;

export const myMembership = async (x: Exec, user: User) => (await x.select().from(members).where(eq(members.userId, user.id)))[0] ?? null;

export async function memberById(x: Exec, id: string) {
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return null;
  return (await x.select().from(members).where(eq(members.id, id)))[0] ?? null;
}

export async function requireMember(x: Exec, m: Member, v: Viewer) {
  if (isSelf(m, v)) return;
  const where = visibleWhere(v);
  if (!(await x.select({ id: members.id }).from(members).where(and(eq(members.id, m.id), where)).limit(1)).length) {
    throw new NationalError('Этот спортсмен вам не виден.', 403);
  }
}

/** `division` — основная, пара или сурдо команда ✳ 24.12.2026 (миграция 0028); не прислали — основная. */
export async function addMember(x: Exec, userId: unknown, squad: unknown, ageGroup: unknown, v: Viewer, division: unknown = 'main') {
  requireCoach(v);
  const [user] = typeof userId === 'string' && /^[0-9a-f-]{32,36}$/i.test(userId) ? await x.select().from(usersUser).where(eq(usersUser.id, userId)) : [];
  if (!user || !(await x.select({ id: profiles.id }).from(profiles).where(and(eq(profiles.userId, user.id), isNull(profiles.removedAt))).limit(1)).length) {
    throw new NationalError('В сборную вносится спортсмен с рейтинговой карточкой.');
  }
  if ((await x.select({ id: members.id }).from(members).where(eq(members.userId, user.id)).limit(1)).length) throw new NationalError(`${user.name} уже в сборной.`);
  return (await x.insert(members).values({
    id: randomUUID(), userId: user.id, squad: choice(squad, SQUADS, 'Состав'), ageGroup: choice(ageGroup, AGES, 'Возрастная группа'), division: choice(division, DIVISIONS, 'Команда'),
    personalCoachId: null, addedById: v.user.id, addedAt: nowMicro(), avatar: '', figure: '',
  }).returning())[0];
}

export async function updateMember(x: Exec, m: Member, data: Record<string, unknown>, v: Viewer) {
  requireCoach(v);
  const set: Partial<Member> = {};
  if ('squad' in data) set.squad = choice(data.squad, SQUADS, 'Состав');
  if ('age_group' in data) set.ageGroup = choice(data.age_group, AGES, 'Возрастная группа');
  if ('division' in data) set.division = choice(data.division, DIVISIONS, 'Команда');
  if ('personal_coach_id' in data) {
    const id = data.personal_coach_id;
    if (id) {
      const ok = typeof id === 'string' && /^[0-9a-f-]{32,36}$/i.test(id)
        && (await x.select({ id: usersRole.id }).from(usersRole).where(and(eq(usersRole.userId, id), eq(usersRole.kind, 'personal_coach'))).limit(1)).length > 0;
      if (!ok) throw new NationalError('Личным тренером назначается учётка с ролью «Личный тренер».');
      set.personalCoachId = id as string;
    } else set.personalCoachId = null;
  }
  if (!Object.keys(set).length) return m;
  return (await x.update(members).set(set).where(eq(members.id, m.id)).returning())[0];
}

export async function removeMember(x: Exec, m: Member, v: Viewer) {
  requireCoach(v);
  await x.delete(members).where(eq(members.id, m.id));
}

const likeName = (q: string) => ilike(usersUser.name, `%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`);

/** Кандидаты в сборную: с рейтинговой карточкой (не удалённой), ещё не в сборной; сильнейшие первыми. */
export async function candidates(x: Exec, q: string, v: Viewer, limit = 30) {
  requireCoach(v);
  const taken = (await x.select({ u: members.userId }).from(members)).map((r) => r.u);
  const where = [isNull(profiles.removedAt)];
  if (taken.length) where.push(notInArray(profiles.userId, taken));
  if (q.trim()) where.push(likeName(q.trim()));
  return (await x.select({ u: usersUser }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId)).where(and(...where))
    .orderBy(desc(profiles.value), asc(usersUser.name), asc(usersUser.id)).limit(limit)).map((r) => r.u);
}

export async function personalCoaches(x: Exec, v: Viewer) {
  requireCoach(v);
  return x.selectDistinct({ id: usersUser.id, name: usersUser.name }).from(usersUser).innerJoin(usersRole, eq(usersRole.userId, usersUser.id))
    .where(eq(usersRole.kind, 'personal_coach')).orderBy(asc(usersUser.name), asc(usersUser.id));
}

// ── Медкарта ─────────────────────────────────────────────────────────

/** Последняя по дате осмотра карта состояния (UMO6) ✳ 04.12.2026 — допуск и ограничение врач теперь вносит в неё. */
async function latestCard(x: Exec, m: Member) {
  const [row] = await x.select({ date: umoExams.date, clearanceUntil: umoCards.clearanceUntil, loadLimit: umoCards.loadLimit, limitUntil: umoCards.limitUntil })
    .from(umoCards).innerJoin(umoExams, eq(umoExams.id, umoCards.examId)).where(eq(umoExams.memberId, m.id))
    .orderBy(desc(umoExams.date), desc(umoExams.createdAt)).limit(1);
  return row ?? null;
}

/** Допуск: свежий по дате из двух источников — последняя запись `clearance` и «Допуск до» последней карты осмотра;
 *  `ok` — срок не истёк, `expired` — истёк, `none` — не вносили. */
export async function clearance(x: Exec, m: Member, today = localToday()) {
  const [last] = await x.select().from(medical).where(and(eq(medical.memberId, m.id), eq(medical.kind, 'clearance')))
    .orderBy(desc(medical.date), desc(medical.createdAt), desc(medical.id)).limit(1);
  const card = await latestCard(x, m);
  const fromCard = card?.clearanceUntil ? { date: card.date, until: card.clearanceUntil as string | null } : null;
  const fromRecord = last ? { date: last.date, until: last.until } : null;
  const pick = fromCard && (!fromRecord || fromCard.date >= fromRecord.date) ? fromCard : fromRecord;
  if (!pick) return { status: 'none', until: null as string | null };
  return { status: pick.until === null || pick.until >= today ? 'ok' : 'expired', until: pick.until };
}

/** Действующие ограничения нагрузки: записи с `load_limit` и ограничение последней карты осмотра; срок не прошёл. */
export async function activeLimits(x: Exec, m: Member, today = localToday()) {
  const records = (await x.select({ date: medical.date, loadLimit: medical.loadLimit, until: medical.until }).from(medical).where(and(eq(medical.memberId, m.id), ne(medical.loadLimit, '')))
    .orderBy(desc(medical.date), desc(medical.createdAt), desc(medical.id)));
  const card = await latestCard(x, m);
  const all = card?.loadLimit ? [{ date: card.date, loadLimit: card.loadLimit, until: card.limitUntil }, ...records] : records;
  return all.filter((r) => r.until === null || r.until >= today);
}

export const MEDICAL_KINDS = ['clearance', 'umo', 'illness', 'injury', 'restriction'];

export async function addMedical(x: Exec, m: Member, d: Record<string, unknown>, v: Viewer) {
  requireDoctor(v);
  const kind = choice(d.kind, MEDICAL_KINDS, 'Запись');
  const date = day(d.date, 'Дата');
  const until = day(d.until, 'Действует до');
  if (!date) throw new NationalError('У записи нужна дата.');
  if (kind === 'clearance' && !until) throw new NationalError('У допуска нужен срок.');
  if (until && until < date) throw new NationalError('«Действует до» раньше даты записи.');
  return (await x.insert(medical).values({
    id: randomUUID(), memberId: m.id, kind, date, title: clip(text(d.title), 200), note: text(d.note), loadLimit: clip(text(d.load_limit), 200), until,
    createdById: v.user.id, createdAt: nowMicro(),
  }).returning())[0];
}

export async function deleteMedical(x: Exec, id: string, v: Viewer) {
  if (!/^[0-9a-f-]{32,36}$/i.test(id) || !(await x.select({ id: medical.id }).from(medical).where(eq(medical.id, id))).length) return false;
  requireDoctor(v);
  await x.delete(medical).where(eq(medical.id, id));
  return true;
}

// ── Спортивная карточка ──────────────────────────────────────────────

export async function addSportRecord(x: Exec, m: Member, d: Record<string, unknown>, v: Viewer) {
  requirePsychologist(v);
  const date = day(d.date, 'Дата');
  const body = text(d.text);
  if (!date || !body) throw new NationalError('У записи нужны дата и текст.');
  return (await x.insert(sport).values({ id: randomUUID(), memberId: m.id, date, text: body, createdById: v.user.id, createdAt: nowMicro() }).returning())[0];
}

export async function deleteSportRecord(x: Exec, id: string, v: Viewer) {
  if (!/^[0-9a-f-]{32,36}$/i.test(id) || !(await x.select({ id: sport.id }).from(sport).where(eq(sport.id, id))).length) return false;
  requirePsychologist(v);
  await x.delete(sport).where(eq(sport.id, id));
  return true;
}

// ── Календарь подготовки ─────────────────────────────────────────────

export const canReadCalendar = (v: Viewer) => isNationalStaff(v) || v.regions.length > 0;

export async function allEvents(x: Exec, v: Viewer) {
  if (!canReadCalendar(v)) throw new NationalError('Календарь подготовки — штабу сборной и старшим тренерам регионов.', 403);
  return x.select().from(events).orderBy(asc(events.startsOn), asc(events.createdAt), asc(events.id));
}

const EVENT_KINDS = ['camp', 'start'];

/** Поля мероприятия из запроса: вид, название, где, даты, группа, турнир календаря. */
async function eventFields(x: Exec, e: Event, d: Record<string, unknown>) {
  if ('kind' in d) e.kind = choice(d.kind, EVENT_KINDS, 'Вид');
  if ('title' in d) e.title = text(d.title);
  if ('city' in d) e.city = text(d.city);
  for (const [key, field, label] of [['starts_on', 'startsOn', 'С'], ['ends_on', 'endsOn', 'По']] as const) {
    const v = day(d[key], label);
    if (v) e[field] = v;
  }
  if ('age_group' in d) e.ageGroup = d.age_group ? choice(d.age_group, AGES, 'Возрастная группа') : '';
  if ('tournament_id' in d) {
    const tid = d.tournament_id;
    const [t] = tid && typeof tid === 'string' && /^[0-9a-f-]{32,36}$/i.test(tid) ? await x.select().from(tournamentsTournament).where(eq(tournamentsTournament.id, tid)) : [];
    e.tournamentId = t?.id ?? null;
    if (tid && !t) throw new NationalError('Турнир не найден.');
    if (t && !e.title) e.title = t.name;
  }
  if (!e.title) throw new NationalError('У мероприятия нужно название.');
  if (!e.startsOn || !e.endsOn) throw new NationalError('У мероприятия нужны даты.');
  if (e.endsOn < e.startsOn) throw new NationalError('Окончание раньше начала.');
  e.title = clip(e.title, 200);
  e.city = clip(e.city, 120);
}

export async function createEvent(x: Exec, d: Record<string, unknown>, v: Viewer) {
  requireCoach(v);
  const e = { id: randomUUID(), kind: (d.kind as string) || 'camp', title: '', city: '', startsOn: '', endsOn: '', ageGroup: '', tournamentId: null, createdById: v.user.id, createdAt: nowMicro() } as Event;
  choice(e.kind, EVENT_KINDS, 'Вид');
  await eventFields(x, e, { ...d, title: d.title || '' });
  return (await x.insert(events).values(e).returning())[0];
}

export async function eventById(x: Exec, id: string) {
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return null;
  return (await x.select().from(events).where(eq(events.id, id)))[0] ?? null;
}

export async function updateEvent(x: Exec, e: Event, d: Record<string, unknown>, v: Viewer) {
  requireCoach(v);
  const next = { ...e };
  await eventFields(x, next, d);
  const { id, ...values } = next;
  const [saved] = await x.update(events).set(values).where(eq(events.id, id)).returning();
  // Сроки пунктов плана приходят из календаря — двигаются вместе с ним.
  await x.update(items).set({ due: saved.startsOn }).where(eq(items.eventId, id));
  return saved;
}

export async function deleteEvent(x: Exec, e: Event, v: Viewer) {
  requireCoach(v);
  if ((await x.select({ id: reports.id }).from(reports).where(eq(reports.eventId, e.id)).limit(1)).length) {
    throw new NationalError('По мероприятию есть рапорты — удалить нельзя.');
  }
  await x.delete(events).where(eq(events.id, e.id));
}

// ── Планы подготовки ─────────────────────────────────────────────────

export const isPersonalCoachOf = (m: Member, v: Viewer) => !!m.personalCoachId && m.personalCoachId === v.user.id;

export const canSeePlans = (m: Member, v: Viewer) => isSelf(m, v) || isHeadStaff(v) || v.teamGroups.includes(m.ageGroup) || isPersonalCoachOf(m, v);

export function requirePlans(m: Member, v: Viewer) {
  if (!canSeePlans(m, v)) throw new NationalError('Планы подготовки видят тренерский штаб и личный тренер.', 403);
}

const OPEN = ['draft', 'returned'];

/** Правит план личный тренер, пока план у него (черновик или возвращён); штаб — всегда. */
export function requirePlanEditor(plan: Plan, m: Member, v: Viewer) {
  if (isHeadStaff(v)) return;
  if (isPersonalCoachOf(m, v)) {
    if (OPEN.includes(plan.status)) return;
    throw new NationalError('План на согласовании или согласован — правка закрыта.', 403);
  }
  throw new NationalError('План правят личный тренер спортсмена и тренерский штаб.', 403);
}

export function canEditPlan(plan: Plan, m: Member, v: Viewer) {
  try { requirePlanEditor(plan, m, v); return true; } catch { return false; }
}

export async function planContext(x: Exec, id: string) {
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return null;
  const [row] = await x.select({ plan: plans, member: members }).from(plans).innerJoin(members, eq(members.id, plans.memberId)).where(eq(plans.id, id));
  return row ?? null;
}

export async function createPlan(x: Exec, m: Member, d: Record<string, unknown>, v: Viewer) {
  if (!(isHeadStaff(v) || isPersonalCoachOf(m, v))) throw new NationalError('План составляют личный тренер спортсмена и тренерский штаб.', 403);
  const [starts, ends] = [day(d.starts_on, 'С'), day(d.ends_on, 'По')];
  if (!starts || !ends) throw new NationalError('У плана нужен период: начало и окончание.');
  if (ends < starts) throw new NationalError('Окончание периода раньше начала.');
  const at = nowMicro();
  return (await x.insert(plans).values({
    id: randomUUID(), memberId: m.id, startsOn: starts, endsOn: ends, goal: clip(text(d.goal), 300), status: 'draft', reviewComment: '',
    reviewedById: null, reviewedAt: null, createdById: v.user.id, createdAt: at, updatedAt: at,
  }).returning())[0];
}

export async function updatePlan(x: Exec, plan: Plan, m: Member, d: Record<string, unknown>, v: Viewer) {
  requirePlanEditor(plan, m, v);
  const next = { ...plan };
  const [s, e] = [day(d.starts_on, 'С'), day(d.ends_on, 'По')];
  if (s) next.startsOn = s;
  if (e) next.endsOn = e;
  if ('goal' in d) next.goal = clip(text(d.goal), 300);
  if (next.endsOn < next.startsOn) throw new NationalError('Окончание периода раньше начала.');
  return (await x.update(plans).set({ startsOn: next.startsOn, endsOn: next.endsOn, goal: next.goal, updatedAt: nowMicro() }).where(eq(plans.id, plan.id)).returning())[0];
}

export async function deletePlan(x: Exec, plan: Plan, m: Member, v: Viewer) {
  requirePlanEditor(plan, m, v);
  await x.delete(plans).where(eq(plans.id, plan.id));
}

export const planItems = (x: Exec, planIds: string[]) =>
  planIds.length ? x.select().from(items).where(inArray(items.planId, planIds)).orderBy(asc(items.due), asc(items.createdAt), asc(items.id)) : Promise.resolve([] as Item[]);

export async function submitPlan(x: Exec, plan: Plan, m: Member, v: Viewer) {
  if (!isPersonalCoachOf(m, v)) throw new NationalError('На согласование план отправляет личный тренер спортсмена.', 403);
  if (!OPEN.includes(plan.status)) throw new NationalError('План уже на согласовании или согласован.');
  if (!(await planItems(x, [plan.id])).length) throw new NationalError('В плане нет ни одного пункта.');
  return (await x.update(plans).set({ status: 'submitted', updatedAt: nowMicro() }).where(eq(plans.id, plan.id)).returning())[0];
}

export async function reviewPlan(x: Exec, plan: Plan, approve: boolean, commentIn: unknown, v: Viewer) {
  requireCoach(v);
  if (plan.status !== 'submitted') throw new NationalError('План не ждёт согласования.');
  const comment = text(commentIn);
  if (!approve && !comment) throw new NationalError('Вернуть план можно только с комментарием — иначе неясно, что править.');
  const at = nowMicro();
  return (await x.update(plans).set({
    status: approve ? 'approved' : 'returned', reviewComment: approve ? '' : comment, reviewedById: v.user.id, reviewedAt: at, updatedAt: at,
  }).where(eq(plans.id, plan.id)).returning())[0];
}

const ITEM_KINDS = ['work', 'camp', 'start'];

/** Даты работы: начало не позже срока; начало без срока не бывает; начало, равное сроку, не хранится. */
function workDates(startsOn: string | null, due: string | null): [string | null, string | null] {
  if (startsOn && !due) throw new NationalError('У работы с началом должен быть срок.');
  if (startsOn && due && startsOn > due) throw new NationalError('Начало работы позже срока.');
  return [due || null, startsOn && startsOn !== due ? startsOn : null];
}

export async function addItem(x: Exec, plan: Plan, m: Member, d: Record<string, unknown>, v: Viewer) {
  requirePlanEditor(plan, m, v);
  const kind = choice(d.kind || 'work', ITEM_KINDS, 'Тип');
  const base = { id: randomUUID(), planId: plan.id, kind, done: false, doneAt: null, createdAt: nowMicro() };
  if (kind === 'work') {
    const title = text(d.title);
    if (!title) throw new NationalError('Пункт плана без содержания.');
    const [due, startsOn] = workDates(day(d.starts_on, 'Начало'), day(d.due, 'Срок'));
    return (await x.insert(items).values({ ...base, title: clip(title, 300), due, startsOn, eventId: null }).returning())[0];
  }
  // Сбор и старт — только из календаря подготовки: сроки приходят оттуда (Э11.5).
  const e = typeof d.event_id === 'string' ? await eventById(x, d.event_id) : null;
  if (!e || e.kind !== kind) throw new NationalError('Сбор и старт выбираются из календаря подготовки.');
  return (await x.insert(items).values({ ...base, title: clip(text(d.title) || e.title, 300), due: e.startsOn, startsOn: null, eventId: e.id }).returning())[0];
}

export async function itemContext(x: Exec, id: string) {
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return null;
  const [row] = await x.select({ item: items, plan: plans, member: members }).from(items).innerJoin(plans, eq(plans.id, items.planId))
    .innerJoin(members, eq(members.id, plans.memberId)).where(eq(items.id, id));
  return row ?? null;
}

/** Новые даты пункта — растягивание и сдвиг на доске; сроки сбора и старта — из календаря подготовки. */
export async function moveItem(x: Exec, c: NonNullable<Awaited<ReturnType<typeof itemContext>>>, startsOn: string | null, due: string | null, v: Viewer) {
  requirePlanEditor(c.plan, c.member, v);
  if (c.item.kind !== 'work') throw new NationalError('Сроки сбора и старта меняются в календаре подготовки.');
  if (!due) throw new NationalError('Срок обязателен.');
  const [d, s] = workDates(startsOn, due);
  return (await x.update(items).set({ due: d, startsOn: s }).where(eq(items.id, c.item.id)).returning())[0];
}

export async function setItemDone(x: Exec, c: NonNullable<Awaited<ReturnType<typeof itemContext>>>, done: boolean, v: Viewer) {
  if (!(isHeadStaff(v) || isPersonalCoachOf(c.member, v))) throw new NationalError('Выполнение отмечают личный тренер и тренерский штаб.', 403);
  return (await x.update(items).set({ done, doneAt: done ? nowMicro() : null }).where(eq(items.id, c.item.id)).returning())[0];
}

export async function deleteItem(x: Exec, c: NonNullable<Awaited<ReturnType<typeof itemContext>>>, v: Viewer) {
  requirePlanEditor(c.plan, c.member, v);
  await x.delete(items).where(eq(items.id, c.item.id));
}

const memberPlans = (x: Exec, memberId: string) =>
  x.select().from(plans).where(eq(plans.memberId, memberId)).orderBy(desc(plans.startsOn), desc(plans.createdAt), desc(plans.id));

/** Текущий план: период включает сегодня, иначе последний по началу. */
export async function currentPlan(x: Exec, m: Member) {
  const all = await memberPlans(x, m.id);
  const today = localToday();
  return all.find((p) => p.startsOn <= today && p.endsOn >= today) ?? all[0] ?? null;
}

/** «7 из 9» по текущему плану. */
export async function planProgress(x: Exec, m: Member) {
  const plan = await currentPlan(x, m);
  if (!plan) return null;
  const list = await planItems(x, [plan.id]);
  return { plan_id: plan.id, done: list.filter((i) => i.done).length, total: list.length, status: plan.status };
}

export { memberPlans };

// ── Рапорты ──────────────────────────────────────────────────────────

export const canWriteReports = (v: Viewer) => v.regions.length > 0 || isHeadStaff(v) || v.teamGroups.length > 0;

/** Администратор федерации и служебная учётка — получатель согласованных рапортов ✳ (30.11.2026, `federation.ts`). */
export const isFederation = (v: Viewer) => v.kinds.has('federation_admin') || v.user.isStaff;

/** Рапорт хоть раз уходил в федерацию: в истории есть согласование главного тренера. Возвращённый
 *  федерацией и поданный снова остаётся у неё на виду — она видит, где он сейчас. */
export const reachedFederationWhere = (x: Exec): SQL =>
  exists(x.select({ id: actions.id }).from(actions).where(and(eq(actions.reportId, reports.id), eq(actions.action, 'approved'))));

/** Рапорты, которые человек видит: штаб — все; автор — свои; тренер сборной — своей группы; федерация —
 *  дошедшие до неё. */
export async function visibleReports(x: Exec, v: Viewer) {
  const federation = isFederation(v);
  if (!canWriteReports(v) && !federation) throw new NationalError('Рапорты — тренерскому штабу и старшим тренерам регионов.', 403);
  const conds: SQL[] = [eq(reports.authorId, v.user.id)];
  if (v.teamGroups.length) conds.push(inArray(reports.ageGroup, v.teamGroups));
  if (federation) conds.push(reachedFederationWhere(x));
  const where = isHeadStaff(v) ? undefined : or(...conds);
  return x.select().from(reports).where(where).orderBy(desc(reports.createdAt), desc(reports.id));
}

/** Кого можно вписать в рапорт: старшему тренеру региона — спортсменов его региона, штабу — любого с карточкой. */
export async function reportCandidates(x: Exec, q: string, v: Viewer, limit = 30) {
  if (!canWriteReports(v)) throw new NationalError('Рапорты — тренерскому штабу и старшим тренерам регионов.', 403);
  const where = [isNull(profiles.removedAt)];
  if (!(isHeadStaff(v) || v.teamGroups.length)) where.push(v.regions.length ? inArray(profiles.region, v.regions) : sql`false`);
  if (q.trim()) where.push(likeName(q.trim()));
  return (await x.select({ u: usersUser }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId)).where(and(...where))
    .orderBy(desc(profiles.value), asc(usersUser.name), asc(usersUser.id)).limit(limit)).map((r) => r.u);
}

async function pickAthletes(x: Exec, ids: unknown, v: Viewer): Promise<UserRow[]> {
  const list = (Array.isArray(ids) ? ids : ids ? [ids] : []).map((i) => String(i)).filter(Boolean);
  if (!list.length) return [];
  const allowed = new Map((await reportCandidates(x, '', v, 100000)).map((u) => [u.id, u]));
  if (list.some((i) => !allowed.has(i))) throw new NationalError('В рапорт можно вписать только спортсменов своего региона с рейтинговой карточкой.');
  return list.map((i) => allowed.get(i)!);
}

export interface Upload { name: string; data: Uint8Array }

export async function createReport(x: Exec, d: Record<string, unknown>, file: Upload | null, v: Viewer, store: (id: string, f: Upload) => Promise<string>) {
  if (!canWriteReports(v)) throw new NationalError('Рапорты пишут тренерский штаб и старшие тренеры регионов.', 403);
  const e = typeof d.event_id === 'string' ? await eventById(x, d.event_id) : null;
  if (!e) throw new NationalError('Рапорт подаётся по мероприятию календаря подготовки.');
  const ageGroup = choice(d.age_group, AGES, 'Возрастная группа');
  const body = text(d.text);
  if (!body && !file) throw new NationalError('В рапорте нужен текст или файл.');
  const athletes = await pickAthletes(x, d.athlete_ids, v);
  const id = randomUUID();
  const at = nowMicro();
  const stored = file ? await store(id, file) : null;
  const [r] = await x.insert(reports).values({ id, eventId: e.id, ageGroup, authorId: v.user.id, text: body, file: stored, status: 'submitted', createdAt: at, updatedAt: at }).returning();
  if (athletes.length) await x.insert(reportAthletes).values(athletes.map((u) => ({ travelreportId: id, userId: u.id })));
  await x.insert(actions).values({ id: randomUUID(), reportId: id, action: 'submitted', byId: v.user.id, comment: '', at: nowMicro() });
  return r;
}

export async function resubmitReport(x: Exec, r: Report, d: Record<string, unknown>, file: Upload | null, v: Viewer, store: (id: string, f: Upload) => Promise<string>) {
  if (r.authorId !== v.user.id) throw new NationalError('Доработать рапорт может только его автор.', 403);
  if (r.status !== 'returned') throw new NationalError('Рапорт не на доработке.');
  const next = { ...r };
  if ('text' in d) next.text = text(d.text);
  if ('athlete_ids' in d) {
    const athletes = await pickAthletes(x, d.athlete_ids, v);
    await x.delete(reportAthletes).where(eq(reportAthletes.travelreportId, r.id));
    if (athletes.length) await x.insert(reportAthletes).values(athletes.map((u) => ({ travelreportId: r.id, userId: u.id })));
  }
  if (file) next.file = await store(r.id, file);
  if (!next.text && !next.file) throw new NationalError('В рапорте нужен текст или файл.');
  await x.update(reports).set({ text: next.text, file: next.file, status: 'submitted', updatedAt: nowMicro() }).where(eq(reports.id, r.id));
  await x.insert(actions).values({ id: randomUUID(), reportId: r.id, action: 'resubmitted', byId: v.user.id, comment: text(d.comment), at: nowMicro() });
}

const DECISIONS: Record<string, [string, string]> = { approve: ['approved', 'approved'], return: ['returned', 'returned'], reject: ['rejected', 'rejected'] };

export async function decideReport(x: Exec, r: Report, decision: unknown, commentIn: unknown, v: Viewer) {
  requireCoach(v);
  if (typeof decision !== 'string' || !DECISIONS[decision]) throw new NationalError('Неизвестное решение.');
  if (r.status !== 'submitted') throw new NationalError('Рапорт не ждёт решения.');
  const comment = text(commentIn);
  if (decision !== 'approve' && !comment) throw new NationalError('Вернуть или отклонить рапорт можно только с комментарием.');
  const [status, action] = DECISIONS[decision];
  await x.update(reports).set({ status, updatedAt: nowMicro() }).where(eq(reports.id, r.id));
  await x.insert(actions).values({ id: randomUUID(), reportId: r.id, action, byId: v.user.id, comment, at: nowMicro() });
}


// ── УМО ──────────────────────────────────────────────────────────────

/** УМО читают врач, штаб и сам спортсмен — своё; правит только врач. */
export const canReadUmo = (v: Viewer, m: Member | null = null) => isDoctor(v) || isHeadStaff(v) || (!!m && isSelf(m, v));

const UMO_TEXT = [['stage', 'stage', 200], ['load_note', 'loadNote', 0], ['illnesses', 'illnesses', 0], ['conditions', 'conditions', 0], ['supplements', 'supplements', 0], ['note', 'note', 0]] as const;

function umoContext(d: Record<string, unknown>) {
  const set: Record<string, unknown> = {};
  for (const [wire, key, max] of UMO_TEXT) if (wire in d) set[key] = max ? clip(text(d[wire]), max) : text(d[wire]);
  if ('height_cm' in d) {
    const raw = text(d.height_cm).replace(/,/g, '.');
    if (!raw) set.heightCm = null;
    else {
      if (!/^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(raw)) throw new NationalError('Рост — числом, в сантиметрах.');
      const h = Number(raw);
      if (!(h >= 80 && h <= 250)) throw new NationalError('Рост — от 80 до 250 см.'); // границы наши
      set.heightCm = String(Math.round(h * 10) / 10);
    }
  }
  return set;
}

async function umoValuesSave(x: Exec, examId: string, values: unknown) {
  let clean: Record<string, string>;
  try { clean = umo.cleanValues(values ?? {}); } catch (e) {
    if (e instanceof umo.UmoError) throw new NationalError(e.message);
    throw e;
  }
  for (const [code, value] of Object.entries(clean)) {
    if (value) {
      await x.insert(umoValues).values({ examId, code, value }).onConflictDoUpdate({ target: [umoValues.examId, umoValues.code], set: { value } });
    } else await x.delete(umoValues).where(and(eq(umoValues.examId, examId), eq(umoValues.code, code)));
  }
}

export async function addUmoExam(x: Exec, m: Member, d: Record<string, unknown>, v: Viewer) {
  requireDoctor(v);
  const date = day(d.date, 'Дата осмотра');
  if (!date) throw new NationalError('У осмотра нужна дата.');
  const ctx = umoContext(d);
  const [exam] = await x.insert(umoExams).values({
    id: randomUUID(), memberId: m.id, date, heightCm: null, stage: '', loadNote: '', illnesses: '', conditions: '', supplements: '', note: '',
    createdById: v.user.id, createdAt: nowMicro(), ...ctx,
  }).returning();
  await umoValuesSave(x, exam.id, d.values);
  return exam;
}

export async function umoExamById(x: Exec, id: string) {
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return null;
  return (await x.select().from(umoExams).where(eq(umoExams.id, id)))[0] ?? null;
}

export async function updateUmoExam(x: Exec, exam: typeof umoExams.$inferSelect, d: Record<string, unknown>, v: Viewer) {
  requireDoctor(v);
  const date = day(d.date, 'Дата осмотра');
  const set = { ...umoContext(d), ...(date ? { date } : {}) };
  if (Object.keys(set).length) await x.update(umoExams).set(set).where(eq(umoExams.id, exam.id));
  await umoValuesSave(x, exam.id, d.values);
}

export async function deleteUmoExam(x: Exec, exam: typeof umoExams.$inferSelect, v: Viewer) {
  requireDoctor(v);
  await x.delete(umoExams).where(eq(umoExams.id, exam.id));
}

/** Карта состояния осмотра (UMO6) ✳ 04.12.2026 — врач сохраняет её целиком; есть — заменяется. */
export async function saveUmoCard(x: Exec, exam: typeof umoExams.$inferSelect, d: Record<string, unknown>, v: Viewer) {
  requireDoctor(v);
  let card;
  try { card = cleanCard(d); } catch (e) {
    if (e instanceof UmoCardError) throw new NationalError(e.message);
    throw e;
  }
  const row = { ...card, updatedAt: nowMicro(), updatedById: v.user.id };
  await x.insert(umoCards).values({ examId: exam.id, ...row }).onConflictDoUpdate({ target: umoCards.examId, set: row });
}

export { umoCards, umoExams, umoValues, medical, sport, events, plans, items, reports, actions, members, reportAthletes };
