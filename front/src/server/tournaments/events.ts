import 'server-only';

import { and, eq, inArray, ne, or, sql, type SQL } from 'drizzle-orm';

import { eventOrder, type EventKind } from '@/shared/lib/events';

import type { Exec } from '../db/client';
import { tournamentsSidemember as sideMembers, tournamentsTournament as tournaments, tournamentsTournamentparticipant as participants } from '../db/schema';
import type { Tournament } from './admission';

/* Несколько разрядов в одном турнире ✳ (30.12.2026, просьба федерации; ENGINE.md «Несколько разрядов в одном турнире»).
   Разряд — своя строка турнира: у неё состав, формат, расписание и итоги, и всё, что умеет один турнир, работает как было.
   Первый разряд — главная строка (`event_id` пуст): её видно в календаре, на ней судьи, врач, их заявки и документы. Общие
   сведения (`SHARED`) одинаковы у всех строк: правка любой меняет все. */

type Ref = Pick<Tournament, 'id' | 'eventId'>;
export const mainId = (t: Ref) => t.eventId ?? t.id;
export const isMain = (t: Ref) => t.eventId === null;
export const kindOf = (t: Pick<Tournament, 'discipline' | 'sex'>) => ({ discipline: t.discipline, sex: t.sex }) as EventKind;

/** Главная строка по id любого разряда — для ролей турнира (`users_role.scope_id`). */
export const scopeOf = (id: string): SQL => sql`coalesce((select ev.event_id from tournaments_tournament ev where ev.id = ${id}::uuid), ${id}::uuid)`;

/** Все разряды турнира, по порядку; у обычного — он сам. */
export async function familyOf(x: Exec, t: Ref): Promise<Tournament[]> {
  const id = mainId(t);
  return (await x.select().from(tournaments).where(or(eq(tournaments.id, id), eq(tournaments.eventId, id)))).sort((a, b) => eventOrder(kindOf(a), kindOf(b)));
}
export const siblingsOf = async (x: Exec, t: Ref) => (await familyOf(x, t)).filter((r) => r.id !== t.id);

/** Разряды сразу многих турниров: главный id → строки по порядку. */
export async function familiesOf(x: Exec, rows: Ref[]): Promise<Map<string, Tournament[]>> {
  const ids = [...new Set(rows.map(mainId))];
  const all = ids.length ? await x.select().from(tournaments).where(or(inArray(tournaments.id, ids), inArray(tournaments.eventId, ids))) : [];
  return new Map(ids.map((id) => [id, all.filter((t) => mainId(t) === id).sort((a, b) => eventOrder(kindOf(a), kindOf(b)))]));
}

/** Состояние турнира целиком: идёт, пока не сыграны все разряды. */
export function wholeStatus(statuses: string[]): string {
  const live = statuses.filter((s) => s !== 'cancelled');
  if (!live.length) return 'cancelled';
  if (live.every((s) => s === live[0])) return live[0];
  return 'in_progress';
}

/** Общее у всех разрядов. Своё у каждого — пол, формат, группы, победы, рейтинг, ценз, предел и квота. */
export const SHARED = [
  'name', 'description', 'startsAt', 'endsAt', 'region', 'city', 'venue', 'level', 'division', 'templateId', 'category', 'ageMin', 'ageMax',
  'annualFeeRequired', 'documentsRequired', 'noTableReferees', 'refereeRecruitmentOpen',
  'refereeRecruitmentUntil', 'brigadeRecruitmentPositions', 'brigadeRecruitmentUntil', 'authorityHolderId', 'authoritySince',
] as const satisfies readonly (keyof Tournament)[];

/** Общее у разрядов одного вида ✳ (30.12.2026, просьба федерации: «пары составляют уже на месте, в первые два-три дня»): кто подаёт
    заявку и до какого дня — у одиночного, парного и командного своё, у мужчин и женщин — одно. */
export const SHARED_BY_DISCIPLINE = ['applicantKinds', 'playerRecruitmentOpen', 'playerRecruitmentUntil'] as const satisfies readonly (keyof Tournament)[];

/** Общие поля из правки одного разряда — остальным. */
export async function shareWith(x: Exec, t: Ref & Pick<Tournament, 'discipline'>, set: Partial<Tournament>) {
  const id = mainId(t);
  const rest = and(or(eq(tournaments.id, id), eq(tournaments.eventId, id)), ne(tournaments.id, t.id));
  const pick = (keys: readonly (keyof Tournament)[]) => Object.fromEntries(keys.filter((k) => k in set).map((k) => [k, set[k]]));
  const [common, own] = [pick(SHARED), pick(SHARED_BY_DISCIPLINE)];
  if (Object.keys(common).length) await x.update(tournaments).set(common).where(rest);
  if (Object.keys(own).length) await x.update(tournaments).set(own).where(and(rest, eq(tournaments.discipline, t.discipline)));
}

/** Сколько разных людей в турнире: играющий в трёх разрядах — один. */
export async function peopleCount(x: Exec, ids: string[]): Promise<number> {
  const people = new Set<string>();
  for (const table of [participants, sideMembers]) for (const r of await x.select({ u: table.userId }).from(table).where(inArray(table.tournamentId, ids))) people.add(r.u);
  return people.size;
}
