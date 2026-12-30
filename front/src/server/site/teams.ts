import 'server-only';

import { notDemo } from '@/server/auth/demo';
import { and, asc, desc, eq, inArray, isNull, lte, notInArray, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  nationalNationalteammember as members, ratingRatingprofile as profiles, tournamentsTournament as tournaments,
  tournamentsSidemember as sideMembers, tournamentsTournamentparticipant as participants, usersRole, usersUser,
} from '../db/schema';
import { fileUrl } from '../files/storage';
import { localDateOf, localToday } from '../http/drf';
import { num } from '../rating/decimal';
import * as engine from '../rating/engine';
import { fio } from '../rating/routes';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import type { Division } from '../../shared/lib/divisions';

/* Сборные на сайте — `/teams` ✳ (03.12.2026, «ТЗ новый сайт» — «Сборные»: национальная, юношеская до 19,
   кадетская до 15; структура, тренерский состав, достижения; карточка спортсмена — фото, ФИО, возраст, регион,
   рейтинг, достижения; SITE.md).

   Источник — состав национальной команды платформы (NATIONAL.md): возрастная группа члена сборной
   (`adult` — национальная, `junior` — юниоры до 19, `cadet` — кадеты до 15), основной или расширенный состав,
   пол и рейтинг — из рейтинговой карточки. Наружу идут **только поля, названные ТЗ сайта**: медкарта, планы,
   спортивная карточка психолога, личный тренер, контакты — нет. Сам состав в платформе виден только штабу;
   публикацию на сайте должна подтвердить федерация — открытый вопрос (SITE.md).

   - **Возраст** — полных лет по дате рождения карточки; без даты — по году рождения (на конец года).
   - **Рейтинг** — значение и место в листе своего пола (тот же отбор и порядок, что у `/api/rating/`).
   - **Достижения** — призовые места (1–3) в завершённых опубликованных турнирах платформы, новые первыми.
     Своих записей «достижений» у сборной в платформе нет: медали международных стартов сюда не попадают.
   - **Тренерский состав** — главный тренер и тренер-консультант (у всех сборных) и тренеры сборной по возрастам.
     Врач и психолог — не тренерский состав, их имена не публикуются. */

export const TEAM_KEYS = ['adult', 'junior', 'cadet'] as const;
export type TeamKey = (typeof TEAM_KEYS)[number];

/* ✳ 24.12.2026 — структура сайта федерации от 19.12.2026: «Основная команда · Юношеская (до 19/17 лет) · Кадетская (до 15/13
   лет)» и три команды — национальная, пара- и сурдо-национальная (`division` члена сборной, миграция 0028). «До 19/17» и
   «до 15/13» читаем как одну команду с двумя возрастами — открытый вопрос 1 в docs/refs/struktura-sayta-2026-12-19.md. */
export const TEAM_TITLE: Record<TeamKey, string> = {
  adult: 'Основная команда',
  junior: 'Юношеская команда (до 19/17 лет)',
  cadet: 'Кадетская команда (до 15/13 лет)',
};

export type TeamAchievement = { place: number; tournamentId: string; tournament: string; year: number | null };

export type TeamAthlete = {
  id: string;
  name: string;
  sex: 'm' | 'f' | '';
  age: number | null;
  birthYear: number | null;
  region: string;
  rating: number | null;
  listPlace: number | null;
  squad: 'main' | 'extended';
  photo: string | null;
  figure: string | null;
  achievements: TeamAchievement[];
};

export type TeamCoach = { id: string; name: string; role: string; photo: string | null; /** Снимок «в рост» без фона ✳ 12.12.2026. */ figure: string | null };

export type Team = { key: TeamKey; division: Division; title: string; men: TeamAthlete[]; women: TeamAthlete[]; coaches: TeamCoach[] };

const ACHIEVEMENTS = 5;

/** Полных лет на `today`: по дате рождения, без неё — по году. */
export function ageOn(today: string, birthDate: string | null, birthYear: number | null): number | null {
  const year = Number(today.slice(0, 4));
  if (birthDate) {
    const [y, m, d] = birthDate.split('-').map(Number);
    const [, tm, td] = today.split('-').map(Number);
    return year - y - (tm < m || (tm === m && td < d) ? 1 : 0);
  }
  return birthYear ? year - birthYear : null;
}

const listed = () => and(notDemo(profiles.userId), isNull(profiles.removedAt), notInArray(profiles.status, [engine.STATUS_INACTIVE, engine.STATUS_VOID]));

/** Место каждого спортсмена листа в своём поле — порядок листа: рейтинг ↓, фамилия, id. */
async function listPlaces(x: Exec): Promise<Map<string, number>> {
  const rows = await x.select({ userId: profiles.userId, sex: profiles.sex }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId))
    .where(listed()).orderBy(desc(profiles.value), asc(usersUser.name), asc(profiles.id));
  const counter = new Map<string, number>();
  const out = new Map<string, number>();
  for (const r of rows) {
    const n = (counter.get(r.sex) ?? 0) + 1;
    counter.set(r.sex, n);
    out.set(r.userId, n);
  }
  return out;
}

/** Призовые места в завершённых опубликованных турнирах; название — опубликованное. */
async function achievementsOf(x: Exec, userIds: string[]): Promise<Map<string, TeamAchievement[]>> {
  const out = new Map<string, TeamAchievement[]>();
  if (!userIds.length) return out;
  const person = sql<string>`coalesce(${sideMembers.userId}, ${participants.userId})`;
  // Место пары и команды — у каждого её игрока ✳ (30.12.2026).
  const rows = await x.select({ userId: person, place: participants.place, t: tournaments }).from(participants)
    .innerJoin(tournaments, eq(tournaments.id, participants.tournamentId)).leftJoin(sideMembers, eq(sideMembers.participantId, participants.id))
    .where(and(inArray(person, userIds), lte(participants.place, 3), eq(tournaments.status, 'finished')))
    .orderBy(desc(tournaments.startsAt));
  const published = await latestOf(x, [...new Set(rows.map((r) => r.t.id))]);
  for (const r of rows) {
    const p = published.get(r.t.id);
    if (!p || r.place === null || r.place < 1) continue;
    const t = overlay(r.t, p.data as Snapshot);
    const day = localDateOf(t.startsAt);
    const list = out.get(r.userId) ?? [];
    if (list.length < ACHIEVEMENTS) list.push({ place: r.place, tournamentId: t.id, tournament: t.name, year: day ? Number(day.slice(0, 4)) : null });
    out.set(r.userId, list);
  }
  return out;
}

const COACH_ROLES: Record<string, string> = {
  national_head_coach: 'Главный тренер',
  national_consultant: 'Тренер-консультант',
  national_team_coach: 'Тренер сборной',
};

/** Сборные одной команды (`division`) по возрастам. Тренерский состав — у основной: тренерские роли платформы деления на
 *  пара и сурдо не знают, приписать их туда значило бы выдумать состав. */
export async function nationalTeams(x: Exec, division: Division = 'main', today = localToday()): Promise<Team[]> {
  const rows = await x.select({ m: members, u: usersUser, p: profiles }).from(members).innerJoin(usersUser, eq(usersUser.id, members.userId))
    .leftJoin(profiles, eq(profiles.userId, members.userId)).where(and(eq(members.division, division), notDemo(members.userId))).orderBy(asc(usersUser.name));
  const [places, achievements, roles] = await Promise.all([
    listPlaces(x),
    achievementsOf(x, rows.map((r) => r.m.userId)),
    x.select({ r: usersRole, u: usersUser }).from(usersRole).innerJoin(usersUser, eq(usersUser.id, usersRole.userId))
      .where(and(inArray(usersRole.kind, Object.keys(COACH_ROLES)), eq(usersUser.isActive, true), notDemo(usersRole.userId))).orderBy(asc(usersUser.name)),
  ]);
  const athletes = rows.map(({ m, u, p }): TeamAthlete & { group: string } => {
    const live = p && !p.removedAt;
    return {
      group: m.ageGroup, id: u.id, name: fio(u.name), sex: p?.sex === 'm' || p?.sex === 'f' ? p.sex : '',
      age: ageOn(today, p?.birthDate ?? null, p?.birthYear ?? null), birthYear: p?.birthYear ?? null, region: p?.region ?? '',
      rating: live ? num(p.value) : null, listPlace: p?.sex === 'm' || p?.sex === 'f' ? (places.get(u.id) ?? null) : null, squad: m.squad === 'extended' ? 'extended' : 'main',
      photo: fileUrl(m.avatar || u.avatar || null), figure: fileUrl(m.figure || null), achievements: achievements.get(u.id) ?? [],
    };
  });
  // Основной состав раньше расширенного, внутри — по рейтингу.
  const order = (a: TeamAthlete, b: TeamAthlete) =>
    (a.squad === b.squad ? 0 : a.squad === 'main' ? -1 : 1) || (b.rating ?? -1) - (a.rating ?? -1) || a.name.localeCompare(b.name, 'ru');
  const head = division === 'main' ? roles.filter(({ r }) => r.kind !== 'national_team_coach') : [];
  return TEAM_KEYS.map((key) => {
    const mine = athletes.filter((a) => a.group === key).map(({ group: _g, ...a }) => a).sort(order);
    // Один человек — одна строка: роли через запятую (главный тренер бывает и тренером сборной).
    const coaches = new Map<string, TeamCoach>();
    for (const { r, u } of [...head, ...(division === 'main' ? roles.filter(({ r }) => r.kind === 'national_team_coach' && r.ageGroup === key) : [])]) {
      const c = coaches.get(u.id);
      const role = COACH_ROLES[r.kind];
      if (!c) coaches.set(u.id, { id: u.id, name: u.name, role, photo: fileUrl(u.avatar || null), figure: fileUrl(u.figure || null) });
      else if (!c.role.toLowerCase().includes(role.toLowerCase())) c.role += ', ' + role.toLowerCase();
    }
    return {
      key, division, title: TEAM_TITLE[key],
      men: mine.filter((a) => a.sex !== 'f'), women: mine.filter((a) => a.sex === 'f'),
      coaches: [...coaches.values()],
    };
  });
}
