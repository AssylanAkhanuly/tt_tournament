import 'server-only';

import { and, asc, eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  ratingRatingprofile as profiles, tournamentsSidemember as members, tournamentsTournament as tournaments, tournamentsTournamentparticipant as participants, usersUser,
} from '../db/schema';
import type { User } from '../auth/session';
import { fileUrl } from '../files/storage';
import { sideError, sideName, type Discipline } from '@/shared/lib/side';
import type { Tournament } from './admission';
import { freshParticipant, type ParticipantInsert } from './model';

/* Стороны турнира ✳ (30.12.2026, ENGINE.md «Разряд: одиночный, парный, командный»). Участник — строка состава; у пары и команды её
   `user_id` — первый игрок, а все игроки — в `tournaments_sidemember`. Матчи, группы, сетка и таблицы ссылаются на первого
   игрока и о разряде не знают; кто за ним стоит, говорит `sideUsers`. У одиночного турнира строк игроков нет. */

export type SideMember = { id: string; name: string; avatar: string | null; sex: string };
/** `sex` — из рейтинговой карточки, без неё — пол разряда: без снимка по нему выбирается контур ✳ (31.12.2026, замечание федерации). */
export type SideUser = User & { sex?: string; members?: SideMember[] };

export const disciplineOf = (t: Pick<Tournament, 'discipline'>) => t.discipline as Discipline;
export const isSides = (t: Pick<Tournament, 'discipline'>) => t.discipline !== 'singles';

/** Учётки по id, как их зовут в этом турнире: первый игрок пары — именем пары, команды — её названием, с игроками. */
export async function sideUsers(x: Exec, tournamentId: string, ids: (string | null | undefined)[]): Promise<Map<string, SideUser>> {
  const want = [...new Set(ids.filter((v): v is string => !!v))];
  if (!want.length) return new Map();
  const [[event], found, team] = await Promise.all([
    x.select({ sex: tournaments.sex }).from(tournaments).where(eq(tournaments.id, tournamentId)),
    x.select({ u: usersUser, sex: profiles.sex }).from(usersUser).leftJoin(profiles, eq(profiles.userId, usersUser.id)).where(inArray(usersUser.id, want)),
    x.select({ lead: participants.userId, title: participants.title, u: usersUser, sex: profiles.sex }).from(participants)
      .innerJoin(members, eq(members.participantId, participants.id)).innerJoin(usersUser, eq(usersUser.id, members.userId))
      .leftJoin(profiles, eq(profiles.userId, usersUser.id))
      .where(and(eq(participants.tournamentId, tournamentId), inArray(participants.userId, want))).orderBy(asc(members.position)),
  ]);
  const all = event?.sex === 'm' || event?.sex === 'f' ? event.sex : '';
  const out = new Map<string, SideUser>(found.map(({ u, sex }) => [u.id, { ...u, sex: sex || all }]));
  for (const lead of new Set(team.map((r) => r.lead))) {
    const mine = team.filter((r) => r.lead === lead);
    out.set(lead, {
      ...out.get(lead)!, name: sideName(mine[0].title, mine.map((r) => r.u.name)),
      members: mine.map(({ u, sex }) => ({ id: u.id, name: u.name, avatar: fileUrl(u.avatar), sex: sex || all })),
    });
  }
  return out;
}

/** Учётки по id своими именами — судьи, кто внёс счёт. */
export async function usersOf(x: Exec, ids: (string | null)[]): Promise<Map<string, User>> {
  const want = [...new Set(ids.filter((v): v is string => !!v))];
  return new Map(want.length ? (await x.select().from(usersUser).where(inArray(usersUser.id, want))).map((u) => [u.id, u]) : []);
}

/** Игроки сторон: первый игрок → все (у одиночки — он сам). */
export async function sidePlayers(x: Exec, tournamentId: string, leads: (string | null)[]): Promise<Map<string, string[]>> {
  const want = leads.filter((v): v is string => !!v);
  const rows = want.length ? await x.select({ lead: participants.userId, u: members.userId }).from(participants).innerJoin(members, eq(members.participantId, participants.id))
    .where(and(eq(participants.tournamentId, tournamentId), inArray(participants.userId, want))).orderBy(asc(members.position)) : [];
  return new Map(want.map((lead) => {
    const mine = rows.filter((r) => r.lead === lead).map((r) => r.u);
    return [lead, mine.length ? mine : [lead]];
  }));
}

/** Имя в журнале счёта — не длиннее колонки. */
const NAME_MAX = 150;

/** Имена сторон для журнала счёта и уведомлений. */
export const sideNames = async (x: Exec, tournamentId: string, ids: (string | null)[]) =>
  new Map([...(await sideUsers(x, tournamentId, ids)).values()].map((u) => [u.id, u.name.slice(0, NAME_MAX)]));

/** Все люди турнира: и первые игроки, и остальные. */
export async function peopleOf(x: Exec, tournamentId: string): Promise<string[]> {
  const [leads, rest] = await Promise.all([
    x.select({ u: participants.userId }).from(participants).where(eq(participants.tournamentId, tournamentId)),
    x.select({ u: members.userId }).from(members).where(eq(members.tournamentId, tournamentId)),
  ]);
  return [...new Set([...leads, ...rest].map((r) => r.u))];
}

/** Строки состава, где человек играет, — сам или в паре и команде. */
export async function entriesOf(x: Exec, userId: string, tournamentId?: string) {
  const [own, inSide] = await Promise.all([
    x.select().from(participants).where(and(eq(participants.userId, userId), tournamentId ? eq(participants.tournamentId, tournamentId) : undefined)),
    x.select({ p: participants }).from(members).innerJoin(participants, eq(participants.id, members.participantId))
      .where(and(eq(members.userId, userId), tournamentId ? eq(members.tournamentId, tournamentId) : undefined)),
  ]);
  return [...new Map([...own, ...inSide.map((r) => r.p)].map((p) => [p.id, p])).values()];
}

export type Side = { title: string; athletes: User[] };

/** Почему сторону не собрать: число игроков, название команды (своё у каждой), мужчина и женщина в смешанной паре. */
export async function sideRefusal(x: Exec, t: Tournament, side: Side): Promise<string | null> {
  const ids = side.athletes.map((a) => a.id);
  const sex = new Map((await x.select({ u: profiles.userId, sex: profiles.sex }).from(profiles).where(inArray(profiles.userId, ids))).map((p) => [p.u, p.sex]));
  const wrong = sideError(disciplineOf(t), side.title, ids.map((id) => sex.get(id) ?? ''), t.sex === 'x');
  if (wrong || t.discipline !== 'team') return wrong;
  const titles = await x.select({ title: participants.title }).from(participants).where(eq(participants.tournamentId, t.id));
  return titles.some((r) => r.title.toLocaleLowerCase('ru') === side.title.trim().toLocaleLowerCase('ru')) ? `Команда «${side.title.trim()}» уже в турнире.` : null;
}

/** Поставить сторону в состав: строка участника и, у пары и команды, её игроки. */
export async function insertSide(x: Exec, t: Tournament, side: Side, fields: Partial<ParticipantInsert> = {}) {
  const [p] = await x.insert(participants).values(freshParticipant({
    ...fields, tournamentId: t.id, userId: side.athletes[0].id, title: t.discipline === 'team' ? side.title.trim().slice(0, 120) : '',
  })).returning();
  if (isSides(t)) {
    await x.insert(members).values(side.athletes.map((a, position) => ({ participantId: p.id, tournamentId: t.id, userId: a.id, position })));
  }
  return p;
}
