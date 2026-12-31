import 'server-only';

import { and, asc, count, eq, inArray, isNull, ne, or, type SQL } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  tournamentsGroupmatch as groupMatches, tournamentsGroupparticipant as groupParts, tournamentsMatch as bracketMatches, tournamentsTournament as tournaments,
  tournamentsTournamentgroup as groups, tournamentsTournamentparticipant as participants,
} from '../db/schema';
import { hasRole, isGskChairman, type User } from '../auth/session';
import { fileUrl } from '../files/storage';
import { isoPy, localDateOf, localToday, nowMicro } from '../http/drf';
import { pyInt, pyStr } from '../http/py';
import type { Tournament } from './admission';
import { canCall, canEnterScores, canRun, holdsAuthority } from './authority';
import { canCorrect } from './protocol';
import { byRating, FINISHED, groupName, insertGroupMatch, PENDING } from './bracket';
import { bitLength, meetRound, playoffDraw as drawOf } from './playoffDraw';
import * as manual from './manualResults';
import { playing } from './medical';
import { placeBeside, takenByOthers } from './eventSchedule';
import { sidePlayers, sideUsers, usersOf, type SideUser } from './sides';
import { isChief, referees } from './roles';
import { applyAbsence } from './standings';
import { tournamentPlan } from './doubleElim';
import { isSheetFormat } from './doubleElimPlan';
import { drawnGroupsOf, drawnSheet, drawView, finalDue, squadOf } from './draw';
import { snakeSeat } from './snake';
import { GROUP_SHEET_SIZES, GROUP_SIZE_DETAIL, groupSheetRounds } from './groupSheet';
import { swappable } from './swap';
import { tableError } from './tablePools';

/* Расписание турнира «группы + плей-офф» ✳ (перенос back/tournaments/schedule.py и playoff.py —
   29.11.2026; ТЗ §4.5–4.6, ENGINE.md R3). Главный судья и секретарь собирают черновик: группы змейкой
   по рейтингу, пары по кругам, у матча — время, стол и судья стола; правят его; секретарь передаёт
   главному судье, тот отправляет — расписание и состав запираются, турнир начинается. Слот — одно время
   начала: матчей в нём не больше, чем столов и судей; игрок и судья — в одном матче слота. */

export const DRAFT = 'draft';
export const FINAL = 'final';
/** Формат «до двух поражений» ✳ (04.12.2026): расписание — сетка федерации, а не группы (`doubleElimSchedule.ts`). */

export class ScheduleError extends Error {}
export const BESIDE_FULL = 'Матчи не помещаются рядом с другими разрядами — добавьте день, часы или столы.';

type GroupMatch = typeof groupMatches.$inferSelect;

// ── Чистая часть ─────────────────────────────────────────────────────

/** Змейка: 16 по 4 → A:[1,8,9,16] B:[2,7,10,15] … */
export function snakeSplit<T>(items: T[], numGroups: number): T[][] {
  const out: T[][] = Array.from({ length: numGroups }, () => []);
  items.forEach((item, seed) => out[snakeSeat(seed, numGroups)].push(item));
  return out;
}

/** Круговая «многоугольником»: в круге игрок играет не больше раза; при нечётном числе кто-то отдыхает. */
export function roundRobinRounds<T>(players: T[]): [T, T][][] {
  let ring: (T | null)[] = [...players];
  if (ring.length < 2) return [];
  if (ring.length % 2) ring.push(null);
  const n = ring.length;
  const rounds: [T, T][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [T, T][] = [];
    for (let i = 0; i < n / 2; i++) {
      const [a, b] = [ring[i], ring[n - 1 - i]];
      if (a !== null && b !== null) pairs.push([a, b]);
    }
    rounds.push(pairs);
    ring = [ring[0], ring[n - 1], ...ring.slice(1, n - 1)];
  }
  return rounds;
}

/** Матчи `[ключ, игрок1, игрок2]` по слотам, столам и судьям — жадно по порядку; судья — наименее
    загруженный из свободных и не играющий в этом слоте. Возвращает `[ключ, слот, стол, судья]`. */
export function assignSlots<K, P, R extends P>(matchList: [K, P, P][], tables: number, refs: R[]): [K, number, number, R][];
export function assignSlots<K, P, R extends P>(matchList: [K, P, P][], tables: number, refs: R[], o: { noReferees: true }): [K, number, number, null][];
export function assignSlots<K, P, R extends P>(matchList: [K, P, P][], tables: number, refs: R[], o: { noReferees?: boolean } = {}): [K, number, number, R | null][] {
  // Турнир «без судей стола» ✳ (07.12.2026): слоты и столы — по тем же правилам (игрок в слоте не больше раза), судьи нет.
  if (o.noReferees) {
    if (tables < 1) throw new ScheduleError('Нужен хотя бы один стол.');
    let rest = [...matchList];
    const placed: [K, number, number, null][] = [];
    for (let slot = 0; rest.length; slot++) {
      const busy = new Set<P>();
      const blocked = new Set<P>();
      const next: [K, P, P][] = [];
      let table = 0;
      for (const m of rest) {
        const [k, a, b] = m;
        if (table < tables && !busy.has(a) && !busy.has(b) && !blocked.has(a) && !blocked.has(b)) {
          table += 1;
          placed.push([k, slot, table, null]);
          busy.add(a); busy.add(b);
        } else {
          blocked.add(a); blocked.add(b);
          next.push(m);
        }
      }
      rest = next;
    }
    return placed;
  }
  if (!refs.length) throw new ScheduleError('Нет судей стола — матчи некому судить.');
  const capacity = Math.min(tables, refs.length);
  if (capacity < 1) throw new ScheduleError('Нужен хотя бы один стол.');
  let queue = [...matchList];
  const load = new Map<R, number>(refs.map((r) => [r, 0]));
  const order = new Map<R, number>(refs.map((r, i) => [r, i]));
  const ranked = (busy: Set<P>) => [...refs].sort((a, b) => load.get(a)! - load.get(b)! || order.get(a)! - order.get(b)!).filter((r) => !busy.has(r));
  const out: [K, number, number, R][] = [];
  let slot = 0;
  while (queue.length) {
    let busy = new Set<P>();
    const blocked = new Set<P>();
    const picked: [K, P, P][] = [];
    for (const m of queue) {
      if (picked.length === capacity) break;
      const [, a, b] = m;
      if (busy.has(a) || busy.has(b) || blocked.has(a) || blocked.has(b)) { blocked.add(a); blocked.add(b); continue; }
      picked.push(m);
      busy.add(a); busy.add(b);
    }
    let free = ranked(busy);
    while (free.length < picked.length) {
      picked.pop();
      if (!picked.length) throw new ScheduleError('Все судьи стола играют в одно время — матч некому судить.');
      busy = new Set(picked.flatMap((m) => [m[1], m[2]]));
      free = ranked(busy);
    }
    picked.forEach((m, i) => {
      out.push([m[0], slot, i + 1, free[i]]);
      load.set(free[i], load.get(free[i])! + 1);
    });
    const taken = new Set(picked);
    queue = queue.filter((m) => !taken.has(m));
    slot += 1;
  }
  return out;
}

/** Сколько групп выйдет из `n` участников. */
export const groupCount = (t: Tournament, n: number) => (t.format === 'group_playoff' ? t.poolCount : Math.ceil(n / Math.max(2, t.groupSize)));

export interface PlayDay { date: string; start: string; end: string }

const secondsOf = (time: string) => {
  const [h, m, s = '0'] = time.split(':');
  return Number(h) * 3600 + Number(m) * 60 + Number(s.split('.')[0]);
};
const two = (n: number) => String(n).padStart(2, '0');
const ddmm = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}`;

/** Начала первых `count` слотов по игровым дням (местное время «ГГГГ-ММ-ДДTЧЧ:ММ:СС»). */
export function playSlots(days: PlayDay[], minutes: number, count: number): string[] {
  const slots = allSlots(days, minutes);
  if (slots.length < count) throw new ScheduleError(`Матчи не помещаются в игровые дни: слотов нужно ${count}, есть ${slots.length} — добавьте день, часы или столы.`);
  return slots.slice(0, count);
}

/** Все слоты игровых дней по порядку дат — и групп, и плей-офф (`playoff.ts` берёт те, что после групп). */
export function allSlots(days: PlayDay[], minutes: number): string[] {
  if (!days.length) throw new ScheduleError('Нужен хотя бы один игровой день.');
  if (minutes < 1) throw new ScheduleError('Длительность матча — хотя бы минута.');
  if (new Set(days.map((d) => d.date)).size !== days.length) throw new ScheduleError('Один и тот же день указан дважды.');
  const slots: string[] = [];
  for (const day of [...days].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    const first = secondsOf(day.start);
    const perDay = Math.floor((secondsOf(day.end) - first) / (minutes * 60));
    if (perDay < 1) throw new ScheduleError(`Игровой день ${ddmm(day.date)} короче матча.`);
    for (let k = 0; k < perDay; k++) {
      const s = first + k * minutes * 60;
      slots.push(`${day.date}T${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`);
    }
  }
  return slots;
}

/** Местное время Алматы (+05:00) → метка для базы. */
export const aware = (local: string) => `${local}+05:00`;

// ── Роли ─────────────────────────────────────────────────────────────

/** Собирать и править черновик ✳ (01.12.2026, решение владельца продукта): главный судья и тот, кому он передал
 *  полномочия во вкладке «Судьи» («Доступ к правке» — секретарь или заместитель). Утверждает — председатель ГСК. */
/** Собирает и правит расписание главный судья (или тот, кому он передал полномочия) ✳ 21.12.2026 — и председатель ГСК
 *  (просьба владельца продукта: «чтобы ГСК тоже мог составлять расписание»). Администратор федерации — только смотрит. */
export const canWork = async (x: Exec, t: Tournament, user: User | null) =>
  (await isChief(x, t.id, user)) || (await holdsAuthority(x, t, user)) || (await isGsk(user));

/** Именно председатель ГСК: `isGskChairman` пускает и администратора федерации. */
const isGsk = (user: User | null) => hasRole(user, 'gsk_chairman');

/** Судьи стола турнира — они и судят матчи. */
export const tableReferees = async (x: Exec, t: Tournament) => (await referees(x, t.id)).filter((r) => r.kind === 'referee').map((r) => r.user);

// ── С базой ──────────────────────────────────────────────────────────

const setTournament = (x: Exec, t: Tournament, values: Partial<Tournament>) => x.update(tournaments).set(values).where(eq(tournaments.id, t.id));

/** Правка черновика отзывает его с согласования ГСК. */
export async function recall(x: Exec, t: Tournament) {
  if (t.scheduleSubmittedAt !== null) await setTournament(x, t, { scheduleSubmittedAt: null });
}

function draftOnly(t: Tournament) {
  if (t.scheduleStatus === FINAL) throw new ScheduleError('Расписание отправлено — его уже не изменить.');
  if (t.scheduleStatus !== DRAFT) throw new ScheduleError('Черновика расписания ещё нет.');
}

/** «На согласование» ✳ (01.12.2026): собравший отправляет черновик председателю ГСК; у всех матчей — время и судья. */
export async function submit(x: Exec, t: Tournament) {
  draftOnly(t);
  if (t.scheduleSubmittedAt !== null) throw new ScheduleError('Расписание уже на согласовании у ГСК.');
  await complete(x, t);
  await setTournament(x, t, { scheduleSubmittedAt: nowMicro(), scheduleReturnNote: '' });
}

/** У каждого матча черновика есть время и судья — иначе ни согласовывать, ни утверждать нечего. У сетки «до двух
    поражений» ✳ (04.12.2026) — у каждого её матча, кроме проходов. */
async function complete(x: Exec, t: Tournament) {
  if (isSheetFormat(t.format)) {
    const { unscheduled } = await import('./doubleElimSchedule');
    if (unscheduled(await x.select().from(bracketMatches).where(eq(bracketMatches.tournamentId, t.id)), t.noTableReferees).length) throw new ScheduleError('Не у всех матчей есть время и судья.');
    return;
  }
  // «Без судей стола» ✳ (07.12.2026) — судья не нужен, нужно время.
  const missing = t.noTableReferees ? isNull(groupMatches.scheduledAt) : or(isNull(groupMatches.refereeId), isNull(groupMatches.scheduledAt));
  if ((await tournamentMatches(x, t, missing).limit(1)).length) {
    throw new ScheduleError('Не у всех матчей есть время и судья.');
  }
}

/** Председатель ГСК утверждает черновик — оно запирается, турнир начинается (`finalize`). ✳ 21.12.2026: и не присланное —
 *  ГСК сам собирает расписание и сам себе его не отправляет; утверждать по-прежнему может только он (`scheduleRoutes`). */
export async function approve(x: Exec, t: Tournament) {
  draftOnly(t);
  await finalize(x, t);
}

/** Председатель ГСК возвращает расписание с замечанием — оно снова черновик у собиравшего. */
export async function sendBack(x: Exec, t: Tournament, note: unknown) {
  draftOnly(t);
  if (t.scheduleSubmittedAt === null) throw new ScheduleError('Расписание не на согласовании.');
  const text = typeof note === 'string' ? note.trim() : '';
  if (!text) throw new ScheduleError('Напишите, что исправить.');
  await setTournament(x, t, { scheduleSubmittedAt: null, scheduleReturnNote: text.slice(0, 1000) });
}

/** Пары группы заново — по кругам, по посеву внутри группы. У формата «Группы» ✳ (07.12.2026) — туры в порядке
    протокола федерации «Ш4» / «Ш6» (`groupSheetRounds`), у подгрупп таблицей — круговая. */
async function rebuildMatches(x: Exec, groupId: number, t: Tournament) {
  await x.delete(groupMatches).where(eq(groupMatches.groupId, groupId));
  const players = (await x.select({ u: groupParts.userId }).from(groupParts).where(eq(groupParts.groupId, groupId)).orderBy(asc(groupParts.seed), asc(groupParts.id))).map((r) => r.u);
  let number = 1;
  const rounds = t.format === 'groups' ? groupSheetRounds(players, t.groupSize) : roundRobinRounds(players);
  for (const [r, pairs] of rounds.entries()) {
    for (const [a, b] of pairs) {
      await insertGroupMatch(x, { groupId, matchNumber: number, roundNumber: r + 1, player1Id: a, player2Id: b });
      number += 1;
    }
  }
}

const tournamentMatches = (x: Exec, t: Tournament, where?: SQL) =>
  x.select({ m: groupMatches, g: groups }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId)).where(and(eq(groups.tournamentId, t.id), where));

/** Время, стол и судья каждому матчу: круг за кругом, группы вперемешку. */
async function timetable(x: Exec, tIn: Tournament) {
  const [t] = await x.select().from(tournaments).where(eq(tournaments.id, tIn.id));
  const rows = await tournamentMatches(x, t).orderBy(asc(groupMatches.roundNumber), asc(groups.order), asc(groupMatches.matchNumber), asc(groupMatches.id));
  const refs = await tableReferees(x, t);
  if (!rows.length) return;
  // Другие разряды турнира уже стоят в расписании ✳ (30.12.2026) — раскладываем вокруг них.
  const beside = await placeBeside(x, t, rows.map(({ m }) => ({ key: m.id, players: [m.player1Id, m.player2Id], round: 0 })), {
    starts: allSlots(daysOf(t.scheduleDays), t.scheduleMatchMinutes).map(aware), minutes: t.scheduleMatchMinutes, tables: t.scheduleTables, referees: t.noTableReferees ? [] : refs.map((r) => r.id),
  });
  if (beside === 'full') throw new ScheduleError(BESIDE_FULL);
  if (beside) {
    for (const [key, at, table, ref] of beside) await x.update(groupMatches).set({ tableNumber: table, refereeId: ref, scheduledAt: at }).where(eq(groupMatches.id, key));
    return;
  }
  const list = rows.map(({ m }) => [m.id, m.player1Id, m.player2Id] as [number, string, string]);
  const placed: [number, number, number, string | null][] = t.noTableReferees
    ? assignSlots(list, t.scheduleTables, [] as string[], { noReferees: true })
    : assignSlots(list, t.scheduleTables, refs.map((r) => r.id));
  const starts = playSlots(daysOf(t.scheduleDays), t.scheduleMatchMinutes, Math.max(...placed.map((p) => p[1])) + 1);
  for (const [key, slot, table, ref] of placed) {
    await x.update(groupMatches).set({ tableNumber: table, refereeId: ref, scheduledAt: aware(starts[slot]) }).where(eq(groupMatches.id, key));
  }
}

function parseTime(value: unknown, name: string): string {
  const m = /^(\d{2})(?::?(\d{2})(?::?(\d{2})(?:[.,]\d{1,6})?)?)?$/.exec(pyStr(value));
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59 || Number(m[3] ?? 0) > 59) throw new ScheduleError(`${name} — время ЧЧ:ММ.`);
  return `${m[1]}:${m[2] ?? '00'}:${m[3] ?? '00'}`;
}

function parseDate(value: unknown): string | null {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(pyStr(value));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) && Number(m[1]) >= 1 ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Игровые дни из записи турнира. */
export const daysOf = (stored: unknown): PlayDay[] => (Array.isArray(stored) ? (stored as PlayDay[]) : []);

/** Часы нового игрового дня, если их не задали, — наши, подлежат утверждению. */
export const DEFAULT_DAY = ['10:00', '18:00'] as const;

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Игровые дни по умолчанию — даты турнира с часами `DEFAULT_DAY`; без дат — сегодня. */
export function tournamentDays(t: Tournament): PlayDay[] {
  const first = t.startsAt ? localDateOf(t.startsAt)! : localToday();
  const last = t.endsAt ? (t.endsAt > first ? t.endsAt : first) : first;
  const count = Math.max(1, Math.round((Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86400000) + 1);
  return Array.from({ length: count }, (_, i) => ({ date: addDays(first, i), start: DEFAULT_DAY[0], end: DEFAULT_DAY[1] }));
}

/** Дни с экрана → запись: дата, часы ЧЧ:ММ, конец позже начала, без повторов, по порядку дат. */
export function cleanDays(days: unknown): PlayDay[] {
  if (!Array.isArray(days) || !days.length) throw new ScheduleError('Нужен хотя бы один игровой день.');
  const out: PlayDay[] = [];
  for (const d of days) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw new ScheduleError('Игровой день — дата и часы.');
    const day = d as Record<string, unknown>;
    const date = parseDate(day.date);
    if (!date) throw new ScheduleError('Дата игрового дня — ГГГГ-ММ-ДД.');
    const [start, end] = [parseTime(day.start, 'Начало дня'), parseTime(day.end, 'Конец дня')];
    if (end <= start) throw new ScheduleError(`${ddmm(date)}: конец игрового дня — позже начала.`);
    out.push({ date, start: start.slice(0, 5), end: end.slice(0, 5) });
  }
  if (new Set(out.map((d) => d.date)).size !== out.length) throw new ScheduleError('Один и тот же день указан дважды.');
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export type BuildSettings = { tables: unknown; matchMinutes: unknown; days?: unknown; noTableReferees?: unknown };

/** Проверить и запомнить параметры расписания; вернуть участников по силе. Общее у «Сформировать» и начала жеребьёвки. */
export async function prepare(x: Exec, tIn: Tournament, o: BuildSettings) {
  // «Без судей стола» — настройка «Судей» ✳ (30.12.2026: на экране расписания её больше нет); ручка по-прежнему принимает и его.
  const t = typeof o.noTableReferees === 'boolean' ? { ...tIn, noTableReferees: o.noTableReferees } : tIn;
  if (t.resultsMode === 'manual') throw new ScheduleError('Результаты этого турнира вносятся вручную — расписание не формируется.');
  if (t.scheduleStatus === FINAL) throw new ScheduleError('Расписание отправлено — его уже не изменить.');
  if (t.format !== 'groups' && t.format !== 'group_playoff' && !isSheetFormat(t.format)) throw new ScheduleError('Для этой системы расписание не строится.');
  if (t.format === 'groups' && !(GROUP_SHEET_SIZES as readonly number[]).includes(t.groupSize)) throw new ScheduleError(GROUP_SIZE_DETAIL);
  if (t.status !== 'open') throw new ScheduleError('Турнир уже начат.');
  let tables: number, minutes: number;
  try {
    [tables, minutes] = [pyInt(o.tables), pyInt(o.matchMinutes)];
  } catch {
    throw new ScheduleError('Столов и длительность матча — числами.');
  }
  if (tables < 1) throw new ScheduleError('Нужен хотя бы один стол.');
  if (minutes < 1) throw new ScheduleError('Длительность матча — хотя бы минута.');
  const days = o.days !== undefined && o.days !== null ? cleanDays(o.days) : tournamentDays(t);
  if (!t.noTableReferees && !(await tableReferees(x, t)).length) throw new ScheduleError('В коллегии нет судей стола — матчи некому судить.');
  const seeded = await byRating(x, t.id, await playing(x, t));
  if (seeded.length < 2) throw new ScheduleError(t.discipline === 'doubles' ? 'Нужно минимум 2 пары.' : t.discipline === 'team' ? 'Нужно минимум 2 команды.' : 'Нужно минимум 2 игрока.');

  const wrong = t.format === 'group_playoff' ? tableError(seeded.length, { pools: t.poolCount, advance: t.poolAdvance, finalFormat: t.finalFormat }) : null;
  if (wrong) throw new ScheduleError(wrong);

  await setTournament(x, t, { scheduleTables: tables, scheduleMatchMinutes: minutes, scheduleDays: days, noTableReferees: t.noTableReferees });
  return { t, tables, minutes, days, seeded };
}

/** Черновик заново: группы, пары, время, столы, судьи. Прежний черновик — прочь. */
export async function build(x: Exec, tIn: Tournament, o: BuildSettings) {
  const { t, tables, minutes, days, seeded } = await prepare(x, tIn, o);
  if (isSheetFormat(t.format)) {
    const { buildDoubleSchedule } = await import('./doubleElimSchedule');
    try { tournamentPlan(t, seeded.length); } catch (e) { throw new ScheduleError((e as Error).message); }
    await buildDoubleSchedule(x, t, seeded.map((p) => p.userId), { tables, minutes, days, drawn: await drawnSheet(x, t, seeded) });
    await setTournament(x, t, { scheduleStatus: DRAFT, scheduleSubmittedAt: null });
    return;
  }
  // Группы — по жеребьёвке ✳ (30.12.2026), если она проведена; иначе «змейкой».
  const split = (await drawnGroupsOf(x, t, seeded)) ?? snakeSplit(seeded, groupCount(t, seeded.length));
  await x.delete(groups).where(eq(groups.tournamentId, t.id));
  for (const [idx, members] of split.entries()) {
    const [g] = await x.insert(groups).values({ tournamentId: t.id, name: groupName(idx), order: idx }).returning();
    if (members.length) await x.insert(groupParts).values(members.map((p, seed) => ({ groupId: g.id, userId: p.userId, seed, points: 0, wins: 0, losses: 0, diff: 0 })));
    await rebuildMatches(x, g.id, t);
  }
  await timetable(x, t);
  await setTournament(x, t, { scheduleStatus: DRAFT, scheduleSubmittedAt: null });
}

/** «Начать заново» ✳ 27.12.2026 (замечание федерации: «не могу уйти назад»): черновик — прочь, турнир снова на выборе
    способа и системы. Столы, минуты, дни и «без судей стола» остаются — их не вводят второй раз. */
export async function reset(x: Exec, t: Tournament) {
  draftOnly(t);
  await x.delete(groups).where(eq(groups.tournamentId, t.id));
  await x.delete(bracketMatches).where(eq(bracketMatches.tournamentId, t.id));
  await setTournament(x, t, { scheduleStatus: 'none', scheduleSubmittedAt: null, scheduleReturnNote: '', groupDraw: null });
}

/** Кого нет в черновике ✳ 27.12.2026 (замечание федерации: «добавил всех — новое не формируется»): `missing` — добавлены
    после сборки, войдут при «Сформировать заново»; `waiting` — не допущены врачом, не войдут и тогда. */
async function leftOut(x: Exec, t: Tournament) {
  const rows = await x.select().from(participants).where(eq(participants.tournamentId, t.id));
  const users = await sideUsers(x, t.id, rows.map((p) => p.userId));
  const all = rows.map((p) => ({ p, u: users.get(p.userId)! })).sort((a, b) => a.u.name.localeCompare(b.u.name, 'ru'));
  const inGroups = await x.select({ id: groupParts.userId }).from(groupParts).innerJoin(groups, eq(groups.id, groupParts.groupId)).where(eq(groups.tournamentId, t.id));
  const inBracket = await x.select({ a: bracketMatches.player1Id, b: bracketMatches.player2Id }).from(bracketMatches).where(eq(bracketMatches.tournamentId, t.id));
  const placed = new Set([...inGroups.map((r) => r.id), ...inBracket.flatMap((r) => [r.a, r.b])]);
  const allowed = new Set((await playing(x, t)).map((p) => p.userId));
  const out = all.filter(({ p }) => !placed.has(p.userId));
  return {
    missing: out.filter(({ p }) => allowed.has(p.userId)).map(({ u }) => person(u)),
    waiting: out.filter(({ p }) => !allowed.has(p.userId)).map(({ u }) => person(u)),
  };
}

/** Перенести игрока в другую группу: пары обеих групп и всё время — заново. */
export async function move(x: Exec, t: Tournament, userId: unknown, groupId: unknown) {
  draftOnly(t);
  const uid = pyStr(userId);
  let gid: number | null = null;
  try { gid = pyInt(groupId); } catch { gid = null; }
  const [gp] = /^[0-9a-f-]{32,36}$/i.test(uid)
    ? await x.select({ gp: groupParts }).from(groupParts).innerJoin(groups, eq(groups.id, groupParts.groupId)).where(and(eq(groups.tournamentId, t.id), eq(groupParts.userId, uid))).orderBy(asc(groupParts.id)).limit(1)
    : [];
  const [target] = gid !== null ? await x.select().from(groups).where(and(eq(groups.tournamentId, t.id), eq(groups.id, gid))) : [];
  if (!gp || !target) throw new ScheduleError('Нет такого игрока или группы в турнире.');
  if (gp.gp.groupId === target.id) return;
  const source = gp.gp.groupId;
  if (t.format === 'groups') {
    const [{ n }] = await x.select({ n: count() }).from(groupParts).where(eq(groupParts.groupId, target.id));
    if (n >= t.groupSize) throw new ScheduleError(`В группе уже ${n} — по протоколу федерации больше ${t.groupSize} нельзя.`);
  }
  const [top] = await x.select({ seed: groupParts.seed }).from(groupParts).where(eq(groupParts.groupId, target.id)).orderBy(asc(groupParts.seed)).then((r) => r.slice(-1));
  await x.update(groupParts).set({ groupId: target.id, seed: (top?.seed || 0) + 1 }).where(eq(groupParts.id, gp.gp.id));
  await rebuildMatches(x, source, t);
  await rebuildMatches(x, target.id, t);
  await timetable(x, t);
  await recall(x, t);
}

export function parseWhen(value: unknown): string {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2})(?::?(\d{2})(?::?(\d{2})(?:[.,](\d{1,6}))?)?)?)?(Z|[+-]\d{2}(?::?\d{2})?)?$/.exec(pyStr(value));
  if (!m || !parseDate(m[1])) throw new ScheduleError('Время — дата и время.');
  const time = `${m[2] ?? '00'}:${m[3] ?? '00'}:${m[4] ?? '00'}${m[5] ? `.${m[5]}` : ''}`;
  const zone = !m[6] ? '+05:00' : m[6] === 'Z' ? '+00:00' : m[6].length === 3 ? `${m[6]}:00` : m[6].includes(':') ? m[6] : `${m[6].slice(0, 3)}:${m[6].slice(3)}`;
  const iso = `${m[1]}T${time}${zone}`;
  if (Number.isNaN(Date.parse(iso))) throw new ScheduleError('Время — дата и время.');
  return iso;
}

const eqOrNull = <T>(col: Parameters<typeof eq>[0], value: T | null) => (value === null ? isNull(col) : eq(col, value));

/** Судья, стол, время матча вручную. В то же время — ни занятого судьи, стола, игрока. */
export async function editMatch(x: Exec, t: Tournament, matchIn: GroupMatch, o: { refereeId?: unknown; table?: unknown; scheduledAt?: unknown }) {
  draftOnly(t);
  const match = { ...matchIn };
  if (o.refereeId !== undefined && o.refereeId !== null) {
    const ref = (await tableReferees(x, t)).find((r) => r.id === pyStr(o.refereeId));
    if (!ref) throw new ScheduleError('Матч судит только судья стола этого турнира.');
    match.refereeId = ref.id;
  }
  if (o.table !== undefined && o.table !== null) {
    let table: number;
    try { table = pyInt(o.table); } catch { throw new ScheduleError('Стол — числом.'); }
    if (table < 1 || table > t.scheduleTables) throw new ScheduleError(`Стол — от 1 до ${t.scheduleTables}.`);
    match.tableNumber = table;
  }
  if (o.scheduledAt !== undefined && o.scheduledAt !== null) match.scheduledAt = parseWhen(o.scheduledAt);

  const same = (await tournamentMatches(x, t, and(eqOrNull(groupMatches.scheduledAt, match.scheduledAt), ne(groupMatches.id, match.id)))).map((r) => r.m);
  if (same.some((m) => m.refereeId === match.refereeId)) throw new ScheduleError('Этот судья в это время судит другой матч.');
  if (same.some((m) => m.tableNumber === match.tableNumber)) throw new ScheduleError('Этот стол в это время занят.');
  const players = new Set([match.player1Id, match.player2Id]);
  if (same.some((m) => players.has(m.player1Id) || players.has(m.player2Id))) throw new ScheduleError('У игрока в это время другой матч.');
  if ((match.refereeId !== null && players.has(match.refereeId)) || same.some((m) => match.refereeId === m.player1Id || match.refereeId === m.player2Id)) {
    throw new ScheduleError('Судья в это время играет сам.');
  }
  // То же — с матчами других разрядов ✳ (30.12.2026): столы, судьи и игроки у них общие.
  if (match.scheduledAt) {
    const start = Date.parse(match.scheduledAt);
    const now = (await takenByOthers(x, t)).filter((o) => o.start < start + t.scheduleMatchMinutes * 60_000 && start < o.end);
    const people = [...(await sidePlayers(x, t.id, [...players])).values()].flat();
    if (match.tableNumber !== null && now.some((o) => o.table === match.tableNumber)) throw new ScheduleError('Этот стол в это время занят другим разрядом.');
    if (now.some((o) => o.players.some((u) => people.includes(u)))) throw new ScheduleError('Игрок в это время может играть в другом разряде.');
    if (match.refereeId !== null && now.some((o) => o.referee === match.refereeId || o.players.includes(match.refereeId!))) throw new ScheduleError('Судья в это время занят в другом разряде.');
  }
  await x.update(groupMatches).set({ refereeId: match.refereeId, tableNumber: match.tableNumber, scheduledAt: match.scheduledAt }).where(eq(groupMatches.id, match.id));
  await recall(x, t);
}

/** Отправить: расписание и состав запираются, турнир начинается; отмеченные неявкой — сразу неявкой. */
export async function finalize(x: Exec, t: Tournament) {
  draftOnly(t);
  await complete(x, t);
  await setTournament(x, t, { scheduleStatus: FINAL, status: 'in_progress', scheduleReturnNote: '' });
  const [fresh] = await x.select().from(tournaments).where(eq(tournaments.id, t.id));
  const absent = await x.select({ u: participants.userId }).from(participants).where(and(eq(participants.tournamentId, t.id), eq(participants.isAbsent, true)));
  for (const { u } of absent) await applyAbsence(x, fresh, u, true);
}

// ── Плей-офф по итогам групп (карта) ─────────────────────────────────

/** Сколько выходит из группы — наше значение по умолчанию (QUESTIONS 10.2). */
export const ADVANCE = 2;

/** Позиции сетки сверху вниз: `[группа, место]` или null — пропуск круга (`playoffDraw.ts`). */
export function playoffDraw(groupSizes: number[], advance = ADVANCE): ([number, number] | null)[] {
  if (groupSizes.reduce((n, size) => n + Math.min(size, advance), 0) < 2) throw new ScheduleError('Для сетки нужно хотя бы два вышедших из групп.');
  return drawOf(groupSizes, advance);
}
export { meetRound };

type Member = typeof groupParts.$inferSelect & { user: SideUser };

/** Строки группы с тем, кто за ними стоит: игрок, пара или команда. */
export async function withUsers(x: Exec, tournamentId: string, rows: (typeof groupParts.$inferSelect)[]): Promise<Member[]> {
  const users = await sideUsers(x, tournamentId, rows.map((r) => r.userId));
  return rows.map((r) => ({ ...r, user: users.get(r.userId)! }));
}

/** Порядок мест в группе: очки, победы, разница партий, затем посев. */
export const rankCompare = (a: Member, b: Member) => b.points - a.points || b.wins - a.wins || b.diff - a.diff || a.seed - b.seed;

type Side = { label: string; player: ReturnType<typeof person> } | null;

function playoffPreview(gs: (typeof groups.$inferSelect)[], members: Member[], matchRows: GroupMatch[], advance: number) {
  const byGroup = new Map(gs.map((g) => [g.id, members.filter((m) => m.groupId === g.id).sort(rankCompare)]));
  const done = new Map(gs.map((g) => {
    const ms = matchRows.filter((m) => m.groupId === g.id);
    return [g.id, ms.length > 0 && ms.every((m) => m.status === FINISHED)];
  }));
  let slots: ([number, number] | null)[];
  try {
    slots = playoffDraw(gs.map((g) => byGroup.get(g.id)!.length), advance);
  } catch {
    return { advance, rounds: 0, matches: [] };
  }
  const side = (slot: [number, number] | null): Side => {
    if (!slot) return null;
    const g = gs[slot[0]];
    const player = done.get(g.id) ? byGroup.get(g.id)![slot[1] - 1].user : null;
    return { label: `${g.name}${slot[1]}`, player: player ? person(player) : null };
  };
  const rounds = bitLength(slots.length - 1);
  let sides = slots.map(side);
  const out: { round: number; slot: number; a: Side; b: Side }[] = [];
  for (let r = 0; r < rounds; r++) {
    const nxt: Side[] = Array(sides.length / 2).fill(null);
    for (let i = 0; i < sides.length; i += 2) {
      const [a, b] = [sides[i], sides[i + 1]];
      out.push({ round: r, slot: i / 2, a, b });
      if (r === 0 && (a === null) !== (b === null)) nxt[i / 2] = a ?? b;
    }
    sides = nxt;
  }
  return { advance, rounds, matches: out };
}

// ── Снимок для экрана ────────────────────────────────────────────────

/** Человек в матче: фото рядом с фамилией; нет — заглушка на экране. */
export const person = (u: SideUser | null | undefined) => (u ? { id: u.id, name: u.name, avatar: fileUrl(u.avatar), sex: u.sex ?? '', ...(u.members ? { members: u.members } : {}) } : null);

export async function snapshot(x: Exec, t: Tournament, user: User | null) {
  const gs = await x.select().from(groups).where(eq(groups.tournamentId, t.id)).orderBy(asc(groups.order), asc(groups.id));
  const gids = gs.map((g) => g.id);
  const members: Member[] = gids.length
    ? await withUsers(x, t.id, await x.select().from(groupParts).where(inArray(groupParts.groupId, gids)).orderBy(asc(groupParts.seed), asc(groupParts.id)))
    : [];
  const matchRows = (await tournamentMatches(x, t).orderBy(asc(groupMatches.scheduledAt), asc(groupMatches.tableNumber), asc(groups.order), asc(groupMatches.matchNumber), asc(groupMatches.id)));
  const users = await sideUsers(x, t.id, matchRows.flatMap(({ m }) => [m.player1Id, m.player2Id]));
  const judges = await usersOf(x, matchRows.map(({ m }) => m.refereeId));
  const standing = new Map<number, { place: number; points: number; wins: number; losses: number; diff: number }>();
  for (const g of gs) {
    members.filter((m) => m.groupId === g.id).sort(rankCompare).forEach((m, i) => {
      standing.set(m.id, { place: i + 1, points: m.points, wins: m.wins, losses: m.losses, diff: m.diff });
    });
  }
  const canManual = t.scheduleStatus === 'none' && t.status !== 'finished' && (await manual.canEnter(x, t, user));
  const draft = t.scheduleStatus === DRAFT;
  const work = await canWork(x, t, user);
  const gsk = (await isGsk(user)) && !(await isChief(x, t.id, user));
  // Плей-офф по итогам групп ✳ (30.11.2026): заведён — карта из настоящих матчей, их строки — к матчам групп.
  // Импорт по месту: `playoff.ts` сам берёт отсюда карту и раскладку.
  const { playoffView } = await import('./playoff');
  const po = await playoffView(x, t);
  const players = canManual
    ? [...(await sideUsers(x, t.id, (await x.select({ u: participants.userId }).from(participants).where(eq(participants.tournamentId, t.id))).map((r) => r.u))).values()]
      .sort((a, b) => a.name.localeCompare(b.name, 'ru')).map(person)
    : [];
  return {
    status: t.scheduleStatus,
    can_edit: t.scheduleStatus !== FINAL && work,
    // Согласование с ГСК ✳ (01.12.2026): отправляет собравший, утверждает или возвращает председатель ГСК.
    // ГСК утверждает и присланное, и собранное им самим ✳ 21.12.2026.
    can_approve: draft && (t.scheduleSubmittedAt !== null || gsk) && (await isGskChairman(user)),
    submitted_at: draft && t.scheduleSubmittedAt ? isoPy(t.scheduleSubmittedAt) : null,
    // Отправлять ГСК самому себе незачем — он утверждает сразу.
    can_submit: draft && t.scheduleSubmittedAt === null && work && !gsk,
    // Замечание ГСК видит только тот, кто собирает ✳ (01.12.2026).
    return_note: draft && work && t.scheduleReturnNote ? t.scheduleReturnNote : null,
    can_run: t.scheduleStatus === FINAL && (await canRun(x, t, user)),
    can_correct: t.scheduleStatus === FINAL && (await canCorrect(x, t, user)),
    // Итог несыгранного матча вносит главный судья, секретарь или администратор ✳ (07.12.2026, 27.12.2026).
    can_enter: t.scheduleStatus === FINAL && t.status !== 'finished' && (await canEnterScores(x, t, user)),
    // Вызов пары на стол ✳ (09.12.2026, flows/06 Э6.6).
    can_call: t.scheduleStatus === FINAL && t.status !== 'finished' && (await canCall(x, t, user)),
    // Без судей стола ✳ (07.12.2026) экраны не показывают «судья не назначен» — его и не будет.
    no_table_referees: t.noTableReferees,
    mode: t.resultsMode,
    can_manual: canManual,
    can_build: t.scheduleStatus === 'none' && t.resultsMode !== 'manual' && work,
    manual_matches: await manual.manualSnapshot(x, t, person),
    can_finish: await manual.canFinish(x, t, user),
    can_unfinish: await manual.canUnfinish(x, t, user),
    tournament_status: t.status,
    rating_changes: t.resultsMode === 'manual' ? await manual.ratingChanges(x, t, person) : [],
    games_to_win: t.gamesToWin,
    discipline: t.discipline,
    players,
    playoff: po
      ? { advance: po.advance, rounds: po.rounds, matches: po.map, ...(po.kind ? { kind: po.kind, sections: po.sections } : {}) }
      : // У «Групп» ✳ (07.12.2026) плей-офф нет — и предпросмотра сетки по итогам групп тоже.
        // Финал «до двух поражений» плакатом не рисуется — его видно, когда группы сыграны ✳ (31.12.2026).
        t.format === 'groups' || (t.format === 'group_playoff' && t.finalFormat === 'double_elimination') ? { advance: 0, rounds: [], matches: [] }
          : playoffPreview(gs, members, matchRows.map((r) => r.m), t.format === 'group_playoff' ? t.poolAdvance : ADVANCE),
    settings: {
      tables: t.scheduleTables,
      days: daysOf(t.scheduleDays).length ? t.scheduleDays : tournamentDays(t),
      match_minutes: t.scheduleMatchMinutes,
    },
    groups: gs.map((g) => ({
      id: g.id,
      name: g.name,
      players: members.filter((m) => m.groupId === g.id).map((m) => ({ ...person(m.user)!, standing: standing.get(m.id) })),
    })),
    matches: [...matchRows.map(({ m, g }) => ({
      id: m.id, stage: 'group', group: m.groupId, group_name: g.name, round: m.roundNumber, number: m.matchNumber,
      player1: person(users.get(m.player1Id)), player2: person(users.get(m.player2Id)), referee: person(m.refereeId ? judges.get(m.refereeId) : null),
      table: m.tableNumber, scheduled_at: isoPy(m.scheduledAt), status: m.status, score1: m.score1, score2: m.score2,
      winner: m.winnerId, is_walkover: m.isWalkover, games: m.games ?? [], called_at: isoPy(m.calledAt), no_referee: m.noReferee,
    })), ...(po?.list ?? [])],
    referees: (await tableReferees(x, t)).map(person),
    // Жеребьёвка идёт ✳ (30.12.2026) — её видит тот, кто собирает расписание.
    draw: work ? await drawView(x, t) : null,
    // Подгруппы сыграны — финал ждёт жеребьёвки ✳ (30.12.2026).
    final_due: work && (await finalDue(x, t)),
    drawn: draft && t.groupDraw !== null,
    squad: work && t.scheduleStatus === 'none' ? await squadOf(x, t, (await playing(x, t)).map((p) => p.userId)) : null,
    left_out: draft && work ? await leftOut(x, t) : { missing: [], waiting: [] },
    // Кого можно поменять местами ✳ (31.12.2026).
    swap: work ? await swappable(x, t) : [],
  };
}

export { PENDING };
