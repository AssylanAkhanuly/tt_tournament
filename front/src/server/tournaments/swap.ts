import 'server-only';

import { and, eq, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  tournamentsGroupmatch as groupMatches, tournamentsGroupparticipant as groupParts, tournamentsMatch as matches,
  tournamentsTournamentgroup as groups, tournamentsTournamentparticipant as participants,
} from '../db/schema';
import { actingRole, audit } from '../audit/log';
import type { User } from '../auth/session';
import { pyStr } from '../http/py';
import type { Tournament } from './admission';
import { FINISHED, PENDING } from './bracket';
import { takenByOthers, toPlay } from './eventSchedule';
import { playing } from './medical';
import { DRAFT, FINAL, person, recall, ScheduleError } from './schedule';
import { sidePlayers, sideUsers } from './sides';

/* Замена вручную ✳ (31.12.2026, просьба федерации: «группы объявлены, а кто-то не попадает — чтобы мы могли сами заменить»; ENGINE.md
   «Замена участника»). Двое меняются местами в группах, подгруппах или сетке — или на место одного встаёт участник, которого в
   расписании нет. Меняются люди, а не матчи: время, столы, судьи и номера встреч остаются. Можно и в черновике, и после объявления
   расписания, пока ни один из двоих не играл и не вызван к столу. */

type Seat = { id: string; group: number | null };
type Slot = { at: string | null; referee: string | null; leads: string[] };

/** Можно ли сейчас менять: расписание есть, турнир не закончен, протокол не закрыт. */
const open = (t: Tournament) => (t.scheduleStatus === DRAFT || t.scheduleStatus === FINAL) && !['finished', 'cancelled'].includes(t.status) && !t.protocolClosedAt;

async function read(x: Exec, t: Tournament) {
  const parts = await x.select({ id: groupParts.userId, group: groupParts.groupId }).from(groupParts).innerJoin(groups, eq(groups.id, groupParts.groupId)).where(eq(groups.tournamentId, t.id));
  const inGroups = (await x.select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId)).where(eq(groups.tournamentId, t.id))).map((r) => r.m);
  const bracket = await x.select().from(matches).where(eq(matches.tournamentId, t.id));
  // Проход без соперника — не встреча: он завершён без счёта и замене не мешает.
  const busy = new Set([
    ...inGroups.filter((m) => m.status !== PENDING || m.calledAt).flatMap((m) => [m.player1Id, m.player2Id]),
    ...bracket.filter((m) => m.calledAt || m.score1 !== null || (m.games as unknown[] | null)?.length || (m.status === FINISHED && m.player1Id && m.player2Id)).flatMap((m) => [m.player1Id, m.player2Id]),
  ]);
  const seats: Seat[] = parts.length ? parts : [...new Set(bracket.flatMap((m) => [m.player1Id, m.player2Id]))].filter((v): v is string => !!v).map((id) => ({ id, group: null }));
  const may = new Map(toPlay(bracket).map((j) => [j.key, j.players]));
  const slots: Slot[] = [
    ...inGroups.map((m) => ({ at: m.scheduledAt, referee: m.refereeId, leads: [m.player1Id, m.player2Id] })),
    ...bracket.map((m) => ({ at: m.scheduledAt, referee: m.refereeId, leads: may.get(m.id) ?? [] })),
  ];
  const taken = new Set(seats.map((s) => s.id));
  const absent = new Set((await x.select({ id: participants.userId }).from(participants).where(and(eq(participants.tournamentId, t.id), eq(participants.isAbsent, true)))).map((r) => r.id));
  const reserve = (await playing(x, t)).map((p) => p.userId).filter((id) => !taken.has(id) && !absent.has(id));
  return { free: seats.filter((s) => !busy.has(s.id)), reserve, slots };
}

/** Кого можно заменить (`placed`) и кем: другим из расписания или тем, кого в нём нет (`placed: false`). */
export async function swappable(x: Exec, t: Tournament) {
  if (!open(t)) return [];
  const { free, reserve } = await read(x, t);
  const users = await sideUsers(x, t.id, [...free.map((s) => s.id), ...reserve]);
  const names = new Map((await x.select({ id: groups.id, name: groups.name }).from(groups).where(eq(groups.tournamentId, t.id))).map((g) => [g.id, g.name]));
  return [...free.map((s) => ({ ...person(users.get(s.id))!, placed: true, group: s.group, group_name: s.group === null ? null : names.get(s.group) ?? null })),
    ...reserve.map((id) => ({ ...person(users.get(id))!, placed: false, group: null, group_name: null }))]
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

/** Поменять `aIn` и `bIn` местами; `aIn` — из расписания, `bIn` — из расписания или запасной. */
export async function swap(x: Exec, t: Tournament, user: User, aIn: unknown, bIn: unknown) {
  if (!open(t)) throw new ScheduleError('Менять участников сейчас нельзя.');
  const [a, b] = [pyStr(aIn), pyStr(bIn)];
  const { free, reserve, slots } = await read(x, t);
  const [from, to] = [a, b].map((id) => free.find((s) => s.id === id));
  if (!from || (!to && !reserve.includes(b)) || a === b) throw new ScheduleError('Заменить можно только тех, кто ещё не играл.');
  if (to && from.group !== null && from.group === to.group) throw new ScheduleError('Оба уже в одной группе.');

  // Каждый получает встречи другого: в это время он не должен ни судить, ни играть в другом разряде.
  const people = await sidePlayers(x, t.id, [a, b]);
  const users = await sideUsers(x, t.id, [a, b]);
  const others = await takenByOthers(x, t);
  const length = t.scheduleMatchMinutes * 60_000;
  for (const [who, old] of to ? [[a, b], [b, a]] : [[b, a]]) {
    const mine = people.get(who)!;
    const name = users.get(who)?.name ?? '—';
    const next = slots.filter((s) => s.at && s.leads.includes(old));
    if (next.some((s) => s.referee && mine.includes(s.referee))) throw new ScheduleError(`${name} судит одну из этих встреч.`);
    for (const s of next) {
      const start = Date.parse(s.at!);
      if (slots.some((o) => o !== s && o.at && Date.parse(o.at) === start && o.referee && mine.includes(o.referee))) throw new ScheduleError(`${name} в это время судит другую встречу.`);
      if (others.some((o) => o.start < start + length && start < o.end && (o.players.some((u) => mine.includes(u)) || (o.referee && mine.includes(o.referee))))) throw new ScheduleError(`${name} в это время занят в другом разряде.`);
    }
  }

  const other = (col: unknown) => sql`case when ${col} = ${a}::uuid then ${b}::uuid when ${col} = ${b}::uuid then ${a}::uuid else ${col} end`;
  const mineGroups = sql`(select id from tournaments_tournamentgroup where tournament_id = ${t.id}::uuid)`;
  await x.update(groupParts).set({ userId: other(groupParts.userId) }).where(sql`${groupParts.groupId} in ${mineGroups} and ${groupParts.userId} in (${a}::uuid, ${b}::uuid)`);
  await x.update(groupMatches).set({ player1Id: other(groupMatches.player1Id), player2Id: other(groupMatches.player2Id) }).where(sql`${groupMatches.groupId} in ${mineGroups}`);
  await x.update(matches).set({ player1Id: other(matches.player1Id), player2Id: other(matches.player2Id), winnerId: other(matches.winnerId) }).where(eq(matches.tournamentId, t.id));
  if (t.scheduleStatus === DRAFT) await recall(x, t);
  await audit(x, {
    actor: user, role: await actingRole(x, user, ['chief_referee', 'gsk_chairman']), action: 'schedule_swapped', object: { type: 'tournament', id: t.id, label: t.name },
    details: [{ label: to ? 'Поменялись местами' : 'Замена', before: users.get(a)?.name ?? '—', after: users.get(b)?.name ?? '—' }],
  });
}
