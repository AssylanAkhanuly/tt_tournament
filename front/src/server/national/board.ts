import 'server-only';

import { asc, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { nationalPlanitem as items, nationalTrainingevent as events, nationalTrainingplan as plans } from '../db/schema';
import { canSeePlans, NationalError, visibleMembers, type Item, type Member, type Plan, type Viewer } from './services';

/* Доска планов подготовки ✳ (перенос back/national/board.py — 29.11.2026; NATIONAL.md «Доска планов»).
   Строка на члена сборной, на ней пункты его планов за окно дат. Сбор и старт лежат на датах мероприятия
   календаря подготовки, работа — от начала до срока (без начала — на дне срока); пункт без даты на доску
   не попадает. Состояние пункта решает сервер. */

/** Окно не длиннее двух месяцев — наше ограничение, чтобы ответ не рос без предела. */
export const MAX_DAYS = 62;

type EventRow = typeof events.$inferSelect;

export function itemDates(item: Item, event: EventRow | undefined): [string | null, string | null] {
  if (item.eventId && event) return [event.startsOn, event.endsOn];
  return [item.startsOn ?? item.due, item.due];
}

/** `done` — отмечен; `overdue` — последний день прошёл; `live` — сегодня внутри дат; иначе `planned`. */
export function itemState(item: Item, startsOn: string, endsOn: string, today: string) {
  if (item.done) return 'done';
  if (endsOn < today) return 'overdue';
  if (startsOn <= today) return 'live';
  return 'planned';
}

const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const span = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/** Окно дат: без начала — понедельник этой недели, без конца — неделя от начала. */
export function window(start: string | null, end: string | null, today: string): [string, string] {
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const s = start ?? shift(today, -weekday);
  const e = end ?? shift(s, 6);
  if (e < s) throw new NationalError('Конец окна раньше начала.');
  if (span(s, e) + 1 > MAX_DAYS) throw new NationalError(`Окно доски — не больше ${MAX_DAYS} дней.`);
  return [s, e];
}

export interface BoardItem { item: Item; plan: Plan; event: EventRow | undefined; title: string; kind: string; startsOn: string; endsOn: string; state: string; planStatus: string }

/** Строки доски: член сборной, план, пересекающий окно (последний по началу), и пункты всех его планов в окне. */
export async function planBoard(x: Exec, v: Viewer, start: string, end: string, today: string) {
  const ms: Member[] = (await visibleMembers(x, v)).filter((m) => canSeePlans(m, v));
  const ids = ms.map((m) => m.id);
  const memberPlans = ids.length ? await x.select().from(plans).where(inArray(plans.memberId, ids)).orderBy(asc(plans.startsOn), asc(plans.createdAt), asc(plans.id)) : [];
  const current = new Map<string, Plan>();
  for (const p of memberPlans) if (p.startsOn <= end && p.endsOn >= start) current.set(p.memberId, p);
  const planById = new Map(memberPlans.map((p) => [p.id, p]));
  const allItems = memberPlans.length ? await x.select().from(items).where(inArray(items.planId, memberPlans.map((p) => p.id))).orderBy(asc(items.due), asc(items.createdAt), asc(items.id)) : [];
  const eventIds = [...new Set(allItems.map((i) => i.eventId).filter((e): e is string => !!e))];
  const eventById = new Map(eventIds.length ? (await x.select().from(events).where(inArray(events.id, eventIds))).map((e) => [e.id, e]) : []);
  const rows = new Map(ms.map((m) => [m.id, { member: m, plan: current.get(m.id) ?? null, items: [] as BoardItem[] }]));
  for (const i of allItems) {
    const event = i.eventId ? eventById.get(i.eventId) : undefined;
    const [s, e] = itemDates(i, event);
    if (s === null || e === null || e < start || s > end) continue;
    const plan = planById.get(i.planId)!;
    rows.get(plan.memberId)!.items.push({ item: i, plan, event, title: i.title, kind: i.kind, startsOn: s, endsOn: e, state: itemState(i, s, e, today), planStatus: plan.status });
  }
  for (const r of rows.values()) r.items.sort((a, b) => a.startsOn.localeCompare(b.startsOn) || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
  return ms.map((m) => rows.get(m.id)!);
}

