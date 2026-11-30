import 'server-only';

import { asc, eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  ratingRatingprofile as profiles, tournamentsGroupmatch as groupMatches, tournamentsGroupparticipant as groupParts, tournamentsMatch as matches,
  tournamentsTournamentgroup as groups, tournamentsTournamentparticipant as participants, tournamentsTournamenttemplate as templates, usersUser as users,
} from '../db/schema';
import { isoDateTime, isUuid, localDateOf } from '../http/drf';
import { num } from '../rating/decimal';
import { fio } from '../rating/routes';
import { kindsOf, playersOpen, REGISTRY } from '../tournaments/admission';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import { tournamentRow } from '../tournaments/wire';

/* Страница соревнования для гостя — `/competitions/<id>` ✳ (30.11.2026; SITE.md «Страница соревнования»;
   «ТЗ новый сайт» — «Карточка соревнования»: название, даты, место, описание, положение, программа,
   расписание, результаты).

   - Только опубликованное: черновика для гостя нет (`null` → 404), сведения — из последней версии
     публикации, как у остальных зрителей (`publication.ts`), а не живые поля правки.
   - Состав — участники турнира: ФИО как в рейтинг-листе, регион, год рождения, рейтинг карточки; место — когда
     оно есть (итоговый протокол).
   - Группы — таблицы групп (победы, поражения, очки), как их считает сервер (`standings.ts`).
   - Матчи: сыгранные — со счётом всегда; несыгранные — только когда расписание отправлено (`schedule_status =
     final`): черновик расписания главного судьи гостю не показывается.
   - Отменённый турнир показывается с причиной отмены (TZ.md §4.3: остаётся в календаре с отметкой). */

export type CompetitionParticipant = { id: string; name: string; region: string; birthYear: number | null; rating: number | null; place: number | null; sex: string };
export type CompetitionGroup = { name: string; rows: { id: string; name: string; wins: number; losses: number; points: number }[] };
export type CompetitionMatch = {
  key: string;
  stage: 'group' | 'playoff';
  label: string;
  at: string | null;
  table: number | null;
  player1: string | null;
  player2: string | null;
  /** Кто играет (id учётки) — кабинет спортсмена отмечает свои матчи ✳ (30.11.2026). */
  player1Id: string | null;
  player2Id: string | null;
  score1: number | null;
  score2: number | null;
  winner: 1 | 2 | null;
  finished: boolean;
  walkover: boolean;
};

export type Competition = {
  id: string;
  name: string;
  description: string;
  startsOn: string | null;
  endsOn: string | null;
  region: string;
  city: string;
  venue: string;
  status: string;
  category: string | null;
  kind: string | null;
  format: string;
  groupSize: number;
  gamesToWin: number;
  level: string;
  isRating: boolean;
  sex: string;
  ageMin: number | null;
  ageMax: number | null;
  ratingMin: number | null;
  ratingMax: number | null;
  participantLimit: number | null;
  regionQuota: number | null;
  applicants: string[];
  recruitmentOpen: boolean;
  cancelReason: string | null;
  version: number;
  publishedAt: string | null;
  participants: CompetitionParticipant[];
  groups: CompetitionGroup[];
  matches: CompetitionMatch[];
};

/** Подпись круга плей-офф: последний — «Финал», перед ним — «Полуфинал», «1/4 финала»… `bracket` — это
 *  сетка на выбывание (в последнем круге один матч); у матчей протокола, внесённых списком, кругов нет —
 *  подпись «Круг N» или пусто. */
export function roundLabel(round: number, rounds: number, consolation: boolean, bracket = true): string {
  if (consolation) return 'Утешительный';
  if (!bracket) return rounds > 1 ? `Круг ${round}` : '';
  const left = rounds - round;
  if (left <= 0) return 'Финал';
  if (left === 1) return 'Полуфинал';
  return `1/${2 ** left} финала`;
}

const winnerSide = (winner: string | null, p1: string | null, p2: string | null): 1 | 2 | null =>
  !winner ? null : winner === p1 ? 1 : winner === p2 ? 2 : null;

export async function competition(x: Exec, id: string): Promise<Competition | null> {
  if (!isUuid(id)) return null;
  const live = await tournamentRow(x, id);
  if (!live) return null;
  const p = (await latestOf(x, [live.id])).get(live.id);
  if (!p) return null;
  const t = overlay(live, p.data as Snapshot);

  const [kind] = t.templateId !== null ? await x.select({ name: templates.name }).from(templates).where(eq(templates.id, t.templateId)) : [];
  const roster = await x.select({ p: participants, name: users.name, prof: profiles }).from(participants)
    .innerJoin(users, eq(users.id, participants.userId)).leftJoin(profiles, eq(profiles.userId, participants.userId))
    .where(eq(participants.tournamentId, t.id));
  const nameOf = new Map(roster.map((r) => [r.p.userId, fio(r.name)]));
  const people = roster
    .map(({ p: part, name, prof }) => ({
      id: part.userId, name: fio(name), region: prof?.region ?? '', birthYear: prof?.birthYear ?? null,
      rating: prof && !prof.removedAt ? num(prof.value) : null, place: part.place, sex: prof?.sex ?? '',
    }))
    .sort((a, b) => (a.place ?? 1e9) - (b.place ?? 1e9) || (b.rating ?? -1) - (a.rating ?? -1) || a.name.localeCompare(b.name, 'ru'));

  const groupRows = await x.select().from(groups).where(eq(groups.tournamentId, t.id)).orderBy(asc(groups.order), asc(groups.id));
  const gIds = groupRows.map((g) => g.id).concat([-1]);
  const [members, gMatches, bMatches] = await Promise.all([
    x.select().from(groupParts).where(inArray(groupParts.groupId, gIds)),
    x.select().from(groupMatches).where(inArray(groupMatches.groupId, gIds)),
    x.select().from(matches).where(eq(matches.tournamentId, t.id)),
  ]);
  const extra = [...gMatches, ...bMatches].flatMap((m) => [m.player1Id, m.player2Id]).filter((u): u is string => !!u && !nameOf.has(u));
  if (extra.length) for (const u of await x.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, extra))) nameOf.set(u.id, fio(u.name));
  const who = (u: string | null) => (u ? nameOf.get(u) ?? null : null);

  const groupName = new Map(groupRows.map((g) => [g.id, g.name]));
  const tables: CompetitionGroup[] = groupRows.map((g) => ({
    name: g.name,
    rows: members.filter((m) => m.groupId === g.id)
      .sort((a, b) => b.points - a.points || b.diff - a.diff || b.wins - a.wins || a.seed - b.seed)
      .map((m) => ({ id: m.userId, name: who(m.userId) ?? '—', wins: m.wins, losses: m.losses, points: m.points })),
  }));

  const scheduled = t.scheduleStatus === 'final';
  const shown = (finished: boolean) => finished || scheduled;
  const rounds = Math.max(0, ...bMatches.filter((m) => !m.isConsolation).map((m) => m.roundNumber));
  const bracket = bMatches.filter((m) => !m.isConsolation && m.roundNumber === rounds).length === 1;
  const list: CompetitionMatch[] = [
    ...gMatches.filter((m) => shown(m.status === 'finished')).map((m): CompetitionMatch => ({
      key: 'g' + m.id, stage: 'group', label: `Группа ${groupName.get(m.groupId) ?? ''}`.trim(), at: isoDateTime(m.scheduledAt), table: m.tableNumber,
      player1: who(m.player1Id), player2: who(m.player2Id), player1Id: m.player1Id, player2Id: m.player2Id, score1: m.score1, score2: m.score2, winner: winnerSide(m.winnerId, m.player1Id, m.player2Id),
      finished: m.status === 'finished', walkover: m.isWalkover,
    })),
    ...bMatches.filter((m) => (m.player1Id || m.player2Id) && shown(m.status === 'finished')).map((m): CompetitionMatch => ({
      key: 'b' + m.id, stage: 'playoff', label: roundLabel(m.roundNumber, rounds, m.isConsolation, bracket), at: isoDateTime(m.scheduledAt), table: m.tableNumber,
      player1: who(m.player1Id), player2: who(m.player2Id), player1Id: m.player1Id, player2Id: m.player2Id, score1: m.score1, score2: m.score2, winner: winnerSide(m.winnerId, m.player1Id, m.player2Id),
      finished: m.status === 'finished', walkover: m.isWalkover,
    })),
  ];
  // Группы раньше плей-офф; внутри — по времени (без времени — в конце), плей-офф — по кругам.
  const roundOf = new Map(bMatches.map((m) => ['b' + m.id, m.roundNumber * 1000 + m.matchNumber]));
  list.sort((a, b) => (a.stage === b.stage ? 0 : a.stage === 'group' ? -1 : 1)
    || (a.at ?? '9').localeCompare(b.at ?? '9') || (roundOf.get(a.key) ?? 0) - (roundOf.get(b.key) ?? 0) || a.key.localeCompare(b.key));

  const kinds = kindsOf(t);
  return {
    id: t.id, name: t.name, description: t.description, startsOn: localDateOf(t.startsAt), endsOn: t.endsAt, region: t.region, city: t.city,
    venue: t.venue, status: live.status, category: t.category || null, kind: kind?.name ?? null, format: t.format, groupSize: t.groupSize,
    gamesToWin: t.gamesToWin, level: t.level, isRating: t.isRating, sex: t.sex, ageMin: t.ageMin, ageMax: t.ageMax,
    ratingMin: t.ratingMin === null ? null : num(t.ratingMin), ratingMax: t.ratingMax === null ? null : num(t.ratingMax),
    participantLimit: t.participantLimit, regionQuota: t.regionQuota,
    applicants: REGISTRY.filter((a) => kinds.includes(a.key)).map((a) => a.label),
    recruitmentOpen: !!p && playersOpen(live), cancelReason: live.status === 'cancelled' ? live.cancelReason : null,
    version: p.number, publishedAt: isoDateTime(p.publishedAt), participants: people, groups: tables, matches: list,
  };
}
