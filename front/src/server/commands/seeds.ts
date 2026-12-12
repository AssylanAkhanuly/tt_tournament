import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, desc, eq, inArray, isNull, like, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  attestationTopic,
  feePayment,
  clubsClub, leagueLeaguedivision, leagueLeagueseason, leagueLeaguetour, leagueLeaguetourReferees, leagueTeam, leagueTeammatch,
  nationalNationalteammember as members, nationalPlanitem as items, nationalTrainingevent as events, nationalTrainingplan as plans,
  nationalTravelreport, nationalUmoexam as umoExams, nationalUmovalue as umoValues, ratingRatingparams, ratingRatingprofile as profiles,
  tournamentsMatch, tournamentsTournament as tournaments, tournamentsTournamentparticipant as participants, usersInvitation, usersRole, usersUser, siteNews, legalTemplateversion,
  siteBanner, siteFeedback, siteLeader, sitePartner,
} from '../db/schema';
import type { User } from '../auth/session';
import { localToday, nowMicro } from '../http/drf';
import * as engine from '../rating/engine';
import { activeParams } from '../rating/params';
import { applyTournament, getOrCreateProfile, registerNoShow } from '../rating/services';
import * as league from '../league/services';
import { blankMatch } from '../tournaments/bracket';
import { freshParticipant, freshTournament } from '../tournaments/model';
import { publishAtOnce } from '../tournaments/publication';
import { PARAMS, pyRound } from '../national/umo';
import type { Args, Out } from './cli';

/* Показательные данные ✳ (перенос rating/league/national management/commands/seed_* — 29.11.2026). Нужны
   сквозным проверкам (предсказуемые числа) и показу федерации. Считает боевой расчёт, а не подставленные
   значения. Удаление идёт правилами внешних ключей базы (миграция `0001_fk_on_delete`); то, что Django делал
   сигналом, — роли с областью удалённого турнира — снимается здесь же. */

const day = (offset: number, from = localToday()) => new Date(Date.parse(`${from}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);

/** Пользователь по телефону; нет — заводится (как `get_or_create` Django: без пароля). */
async function userByPhone(x: Exec, phone: string, name: string) {
  const [found] = await x.select().from(usersUser).where(eq(usersUser.phone, phone));
  if (found) return found;
  return (await x.insert(usersUser).values({
    id: randomUUID(), phone, name, email: null, password: '', isActive: true, isStaff: false, isSuperuser: false, createdAt: nowMicro(), avatar: null,
  }).returning())[0];
}

/** Удалить турниры и роли с их областью (сигнал `tournaments/signals.py`). */
async function dropTournaments(x: Exec, prefix: string) {
  const ids = (await x.select({ id: tournaments.id }).from(tournaments).where(like(tournaments.name, `${prefix}%`))).map((r) => r.id);
  if (!ids.length) return;
  await x.delete(usersRole).where(and(eq(usersRole.scope, 'tournament'), inArray(usersRole.scopeId, ids)));
  await x.delete(tournaments).where(inArray(tournaments.id, ids));
}

// ── Рейтинг ──────────────────────────────────────────────────────────

const PREFIX = '+7799000';

/** Спортсмены: телефон, имя, происхождение, значение, регион, пол, год рождения. */
const ROSTER: [string, string, string, number, string, string, number][] = [
  ['01', 'Ахметов Ерлан', engine.ORIGIN_LEGACY, 82, 'Алматы', 'm', 1998],
  ['02', 'Сулейменов Азамат', engine.ORIGIN_LEGACY, 50, 'Астана', 'm', 2001],
  ['03', 'Ким Виктор', engine.ORIGIN_LEGACY, 40, 'Шымкент', 'm', 2006],
  ['04', 'Нурланов Данияр', engine.ORIGIN_LEGACY, 33, 'Караганда', 'm', 2010],
  ['05', 'Оспанов Тимур', engine.ORIGIN_NEW, 1, 'Актобе', 'm', 2012],
  ['06', 'Ли Александр', engine.ORIGIN_ITTF, 0, 'Алматы', 'm', 2000],
  ['07', 'Жумабаева Айна', engine.ORIGIN_LEGACY, 47, 'Алматы', 'f', 2002],
  ['08', 'Оралбек Дана', engine.ORIGIN_LEGACY, 38, 'Астана', 'f', 2008],
];

/** Пара дублей для показа объединения (п. 5.3); у дубля одна неявка. */
const DUPLICATES: [string, string, number][] = [['09', 'Сейтказы Арман', 30], ['10', 'Сейтказы Арман (дубль)', 28]];

/** Матчи турнира: и ожидаемые исходы, и сенсация — иначе поведение шкалы не разглядеть. */
const MATCHES: [string, string, number, number][] = [
  ['01', '02', 3, 1], ['03', '04', 3, 0], ['01', '03', 3, 2], ['02', '04', 3, 1], ['05', '04', 3, 2], ['06', '05', 3, 0], ['07', '08', 3, 1], ['01', '06', 3, 2],
];

/** Итоговые места — от них коэффициент P (п. 10). */
const PLACES: Record<string, number> = { '01': 1, '02': 2, '03': 3, '06': 4 };

async function finishedTournament(x: Exec, name: string, ownerId: string, level: string) {
  const [t] = await x.insert(tournaments).values(freshTournament({ name, createdById: ownerId, status: 'finished', level, startsAt: nowMicro() })).returning();
  await publishAtOnce(x, t, ownerId);
  return t;
}

async function playedMatch(x: Exec, tournamentId: string, n: number, a: string, b: string, s1: number, s2: number) {
  await x.insert(tournamentsMatch).values(blankMatch({
    tournamentId, roundNumber: 1, matchNumber: n, player1Id: a, player2Id: b, score1: s1, score2: s2, winnerId: s1 > s2 ? a : b, status: 'finished',
  }));
}

/** `seed_rating_demo [--reset]` — показательный рейтинг. */
export async function seedRatingDemo(x: Exec, a: Args, out: Out) {
  if (a.reset === 'true') {
    await dropTournaments(x, '[demo] ');
    await x.delete(usersUser).where(like(usersUser.phone, `${PREFIX}%`));
    // Что заводили сквозные проверки — «[e2e] » в названии: иначе каждый прогон добавлял бы строки в живой лист.
    await dropTournaments(x, '[e2e] ');
    // Лига: лиги сезонов проверок, сезоны (лига держит сезон), команды и клубы — до пользователей.
    const e2eSeasons = (await x.select({ id: leagueLeagueseason.id }).from(leagueLeagueseason).where(like(leagueLeagueseason.name, '[e2e] %'))).map((r) => r.id);
    if (e2eSeasons.length) await x.delete(leagueLeaguedivision).where(inArray(leagueLeaguedivision.seasonId, e2eSeasons));
    await x.delete(leagueLeagueseason).where(like(leagueLeagueseason.name, '[e2e] %'));
    await x.delete(leagueLeaguedivision).where(like(leagueLeaguedivision.name, '[e2e] %'));
    const e2eClubs = (await x.select({ id: clubsClub.id }).from(clubsClub).where(like(clubsClub.name, '[e2e] %'))).map((r) => r.id);
    if (e2eClubs.length) await x.delete(leagueTeam).where(inArray(leagueTeam.clubId, e2eClubs));
    // Роли с областью «клуб» проверок ✳ (30.11.2026: руководитель и тренеры клуба) — внешнего ключа на клуб у роли
    // нет, без этого остались бы роли несуществующих клубов. Команды тренеров уходят каскадом.
    if (e2eClubs.length) await x.delete(usersRole).where(and(eq(usersRole.scope, 'club'), inArray(usersRole.scopeId, e2eClubs)));
    await x.delete(clubsClub).where(like(clubsClub.name, '[e2e] %'));
    // Сборная: рапорты по мероприятиям проверок (рапорт держит мероприятие), затем мероприятия.
    const e2eEvents = (await x.select({ id: events.id }).from(events).where(like(events.title, '[e2e] %'))).map((r) => r.id);
    if (e2eEvents.length) await x.delete(nationalTravelreport).where(inArray(nationalTravelreport.eventId, e2eEvents));
    await x.delete(events).where(like(events.title, '[e2e] %'));
    // Приглашения проверок ✳ (30.11.2026, e2e/access.spec.ts) — тоже «[e2e] »; строки журнала действий не удаляются никогда.
    await x.delete(usersInvitation).where(like(usersInvitation.name, '[e2e] %'));
    // Новости проверок ✳ (30.11.2026, e2e/news.spec.ts).
    await x.delete(siteNews).where(like(siteNews.title, '[e2e] %'));
    // Руководство, партнёры, баннеры и обращения проверок ✳ (03.12.2026, e2e/site-federation.spec.ts).
    await x.delete(siteLeader).where(like(siteLeader.lastName, '[e2e] %'));
    await x.delete(sitePartner).where(like(sitePartner.name, '[e2e] %'));
    await x.delete(siteBanner).where(like(siteBanner.title, '[e2e] %'));
    await x.delete(siteFeedback).where(like(siteFeedback.name, '[e2e] %'));
    // Шаблоны документов, загруженные проверками ✳ (30.11.2026, e2e/role-cabinets.spec.ts): имя файла «[e2e] …».
    await x.delete(legalTemplateversion).where(like(legalTemplateversion.originalName, '[e2e] %'));
    // Темы аттестации проверок ✳ (08.12.2026, e2e/attestation.spec.ts) — вопросы уходят каскадом.
    await x.delete(attestationTopic).where(like(attestationTopic.title, '[e2e] %'));
    // Взносы проверок ✳ (09.12.2026, e2e/economist.spec.ts): виды платежа — постоянный список, удалять нечего; платежи
    // учёток проверок («e2e-…@») стираются, чтобы следующий прогон начинал с «не оплачен».
    const e2eUsers = x.select({ id: usersUser.id }).from(usersUser).where(like(usersUser.email, 'e2e-%'));
    await x.delete(feePayment).where(inArray(feePayment.payerUserId, e2eUsers));
    await x.delete(usersUser).where(like(usersUser.name, '[e2e] %'));
    // Коэффициенты — к значениям по умолчанию, иначе показательные числа зависели бы от калибровки.
    await x.delete(ratingRatingparams);
  }
  const params = await activeParams(x);
  const users: Record<string, typeof usersUser.$inferSelect> = {};
  for (const [suffix, name, origin, value, region, sex, year] of ROSTER) {
    const user = await userByPhone(x, PREFIX + suffix, name);
    users[suffix] = user;
    const [existing] = await x.select().from(profiles).where(eq(profiles.userId, user.id));
    if (!existing) {
      await getOrCreateProfile(x, user.id, {
        origin, region, sex, birthYear: year,
        ...(origin === engine.ORIGIN_ITTF ? { ittfPosition: 100 } : origin === engine.ORIGIN_LEGACY ? { legacy: value } : {}),
      });
    } else await x.update(profiles).set({ region, sex, birthYear: year }).where(eq(profiles.id, existing.id));
  }
  const champ = await finishedTournament(x, '[demo] Чемпионат Республики Казахстан', users['01'].id, 'top');
  for (const [suffix, user] of Object.entries(users)) await x.insert(participants).values(freshParticipant({ tournamentId: champ.id, userId: user.id, place: PLACES[suffix] ?? null }));
  for (const [i, [p, q, s1, s2]] of MATCHES.entries()) await playedMatch(x, champ.id, i + 1, users[p].id, users[q].id, s1, s2);
  const written = await applyTournament(x, champ);

  for (const [suffix, name, value] of DUPLICATES) {
    const user = await userByPhone(x, PREFIX + suffix, name);
    const profile = await getOrCreateProfile(x, user.id, { origin: engine.ORIGIN_LEGACY, legacy: value, region: 'Павлодар', sex: 'm', birthYear: 2004 });
    if (name.includes('(дубль)') && !profile.noShows) await registerNoShow(x, user.id, { reason: 'Показательная неявка дубля' });
  }

  // Отдельный областной турнир для показа утверждения протокола (п. 10, 13): 25,00 + 0,60 × 0,80 × 0,50 = 25,24.
  const cupPlayers: typeof usersUser.$inferSelect[] = [];
  for (const [suffix, name] of [['11', 'Бекова Алия'], ['12', 'Нурпеисова Жанар']]) {
    const user = await userByPhone(x, PREFIX + suffix, name);
    await getOrCreateProfile(x, user.id, { origin: engine.ORIGIN_LEGACY, legacy: 25, region: 'Костанай', sex: 'f', birthYear: 2003 });
    cupPlayers.push(user);
  }
  const cup = await finishedTournament(x, '[demo] Кубок Костанайской области', cupPlayers[0].id, 'region');
  for (const user of cupPlayers) await x.insert(participants).values(freshParticipant({ tournamentId: cup.id, userId: user.id }));
  await playedMatch(x, cup.id, 1, cupPlayers[0].id, cupPlayers[1].id, 3, 1);
  await applyTournament(x, cup);

  out(`Коэффициенты: D=${params.d} K=${params.kStandard}`);
  out(`Записей в журнале: ${written}`);
  for (const [suffix] of ROSTER) {
    const [p] = await x.select().from(profiles).where(eq(profiles.userId, users[suffix].id));
    out(`  ${users[suffix].name.padEnd(22)} ${p.value.padStart(6)}  матчей ${p.matchesPlayed}  ${p.wins}/${p.losses}`);
  }
  out('Показательный рейтинг засеян');
}

// ── Лига ─────────────────────────────────────────────────────────────

const SEASON = 'Показ 2026';
const LEAGUES: [string, string][] = [
  ['m', 'Суперлига'], ['m', 'Высшая лига'], ['m', '1 лига'], ['m', '2 лига'], ['m', '3 лига'], ['m', '4 лига'], ['m', '5 лига'], ['m', '6 лига'],
  ['f', 'Ж Суперлига'], ['f', 'Ж 1 лига'], ['f', 'Ж 2 лига'], ['m', 'Ветераны 40+'], ['m', 'Ветераны 50+'], ['m', 'Юниоры U19'], ['f', 'Девушки U19'],
];
const CITIES = ['Астана', 'Алматы', 'Шымкент', 'Караганда', 'Актобе', 'Тараз', 'Павлодар', 'Костанай'];
const CLUBS = ['Алматы ТТ', 'Астана Спин', 'Шымкент ТТК', 'Караганда', 'Актобе', 'Тараз', 'Павлодар', 'Костанай', 'Кокшетау', 'Семей', 'Атырау', 'Орал',
  'Туркестан', 'Петропавл', 'Талдыкорган', 'Жезказган'];

/** Туры лиги `i`: сдвиг даты от сегодня и что с ним сделать — туры во всех состояниях обзора сезона. */
function leaguePlan(i: number): [number, string][] {
  const first = i === 3 ? 'unscored' : 'played';
  const second = i % 4 === 1 ? 'live' : i === 6 ? 'unscored' : 'played';
  const third = ['ready', 'draft', 'draft_noref', 'none', 'ready'][i % 5];
  const tours: [number, string][] = [[-56, first], [second === 'live' ? 0 : -21, second], [10, third]];
  if (i % 3 !== 2) tours.push([38, i % 6 === 0 ? 'draft' : 'none']);
  if (i === 0) tours.push([66, 'none'], [94, 'none']);
  return tours;
}

async function firstWithRole(x: Exec, kind: string) {
  const [row] = await x.select({ u: usersUser }).from(usersUser).innerJoin(usersRole, eq(usersRole.userId, usersUser.id)).where(eq(usersRole.kind, kind))
    .orderBy(asc(usersUser.createdAt), asc(usersUser.id)).limit(1);
  return row?.u ?? null;
}

/** `seed_league_demo` — показательный сезон Лиги: 15 лиг, туры во всех состояниях. */
export async function seedLeagueDemo(x: Exec, _a: Args, out: Out) {
  const admin = (await firstWithRole(x, 'federation_admin')) ?? (await firstWithRole(x, 'gsk_chairman'));
  if (!admin) { out('Нет администратора федерации или председателя ГСК.'); return; }
  const refRows = await x.selectDistinct({ u: usersUser }).from(usersUser).innerJoin(usersRole, eq(usersRole.userId, usersUser.id)).where(eq(usersRole.kind, 'referee')).limit(4);
  const referees = refRows.length ? refRows.map((r) => r.u) : [admin];
  const old = (await x.select({ id: leagueLeagueseason.id }).from(leagueLeagueseason).where(eq(leagueLeagueseason.name, SEASON))).map((r) => r.id);
  if (old.length) {
    await x.delete(leagueLeaguedivision).where(inArray(leagueLeaguedivision.seasonId, old));
    await x.delete(leagueLeagueseason).where(inArray(leagueLeagueseason.id, old));
  }
  const today = localToday();
  const by = admin as User;
  const season = await league.createSeason(x, Number(today.slice(0, 4)), SEASON, null, by);
  const clubs = [];
  for (const n of CLUBS) {
    const name = `[показ] ${n}`;
    const [found] = await x.select().from(clubsClub).where(eq(clubsClub.name, name)).limit(1);
    clubs.push(found ?? (await x.insert(clubsClub).values({ id: randomUUID(), name, description: '', createdAt: nowMicro(), createdById: null, photo: null }).returning())[0]);
  }
  for (const [i, [gender, name]] of LEAGUES.entries()) {
    const division = await league.createDivision(x, season, gender, name, i + 1, by);
    for (let k = 0; k < 4; k++) {
      const club = clubs[(i * 3 + k) % clubs.length];
      await league.registerTeam(x, division, season, club, club.name.replace('[показ] ', ''), by);
    }
    for (const [n, [offset, plan]] of leaguePlan(i).entries()) {
      const tour = await league.createTour(x, division, season, n + 1, CITIES[(i + (n + 1) * 3) % CITIES.length], day(offset, today), by);
      await applyTourPlan(x, tour, plan, referees);
    }
  }
  out(`Сезон «${SEASON}»: ${season.id}`);
}

async function applyTourPlan(x: Exec, tour: league.Tour, plan: string, referees: { id: string }[]) {
  const ms = await x.select().from(leagueTeammatch).where(eq(leagueTeammatch.tourId, tour.id)).orderBy(asc(leagueTeammatch.id));
  let status: string;
  if (['played', 'unscored', 'live'].includes(plan)) {
    const done = plan === 'played' ? ms : plan === 'unscored' ? ms.slice(0, -1) : ms.slice(0, 2);
    for (const m of done) await x.update(leagueTeammatch).set({ status: 'finished', rubbersA: 3, rubbersB: 1, winner: 'a' }).where(eq(leagueTeammatch.id, m.id));
    status = 'final';
  } else if (['ready', 'draft', 'draft_noref'].includes(plan)) status = plan === 'ready' ? 'final' : 'draft';
  else return;
  const start = Date.parse(`${tour.startsOn}T10:00:00+05:00`);
  for (const [k, m] of ms.entries()) {
    await x.update(leagueTeammatch).set({
      roundNumber: Math.floor(k / 2) + 1, table: (k % 2) + 1, scheduledAt: new Date(start + 120 * 60000 * Math.floor(k / 2)).toISOString(),
      refereeId: plan === 'draft_noref' && k % 2 ? null : referees[k % referees.length].id,
    }).where(eq(leagueTeammatch.id, m.id));
  }
  await x.delete(leagueLeaguetourReferees).where(eq(leagueLeaguetourReferees.leaguetourId, tour.id));
  await x.insert(leagueLeaguetourReferees).values(referees.map((r) => ({ leaguetourId: tour.id, userId: r.id })));
  await x.update(leagueLeaguetour).set({ scheduleStatus: status }).where(eq(leagueLeaguetour.id, tour.id));
}

// ── Сборная ──────────────────────────────────────────────────────────

const TAG = '[показ] ';
const GROUPS = ['adult', 'adult', 'adult', 'junior', 'junior', 'junior', 'cadet', 'cadet', 'adult', 'junior'];
const WORK = ['Тест ОФП', 'Видеоразбор соперников', 'Подача: короткая в середину', 'Скорость ног', 'Приём подачи', 'Контроль веса', 'Игра с левшой', 'Восстановление после старта'];

/** Детерминированный генератор по строке (значения УМО выдуманы для показа и только должны повторяться). */
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const UMO_TEXT: Record<string, string> = {
  menstrual: 'регулярный', appetite: 'нормальный', ketones: 'отрицательно', rank: 'МС', results: 'улучшается', tolerance: 'хорошая', recovery: 'своевременное',
  sleep: 'нормальный', pain: 'нет', posture: 'без особенностей', ecg_rhythm: 'синусовый', ecg_axis: 'нормальное положение', echo_conclusion: 'без структурных изменений',
  urine_protein: 'отрицательно', urine_glucose: 'отрицательно', urine_rbc: 'отрицательно', urine_wbc: 'отрицательно', visus_od: '1,0', visus_os: '1,0',
};
const UMO_PLAIN: Record<string, [number, number]> = {
  weight: [55, 80], sessions: [8, 12], session_hours: [2, 3], hr_rest: [50, 72], bp_sys: [100, 125], bp_dia: [60, 80], ecg_hr_min: [45, 60], ecg_hr_max: [65, 85],
  echo_vmax: [1.1, 1.5], echo_pg: [5, 9],
};
const WHOLE = new Set(['sessions', 'session_hours', 'hr_rest', 'bp_sys', 'bp_dia', 'ecg_hr_min', 'ecg_hr_max']);

/** Три выдуманных осмотра: база полгода назад, потом через 3 месяца. */
async function demoUmo(x: Exec, member: typeof members.$inferSelect, sex: string, today: string) {
  const rnd = rng(member.id);
  const base: Record<string, number> = {};
  const height = 158 + Math.floor(rnd() * 29);
  for (let n = 0; n < 3; n++) {
    const [exam] = await x.insert(umoExams).values({
      id: randomUUID(), memberId: member.id, date: day(-182 + 91 * n, today), heightCm: String(height), stage: ['подготовительный', 'УТС', 'соревновательный'][n],
      loadNote: '', illnesses: '', conditions: '', supplements: '', note: `${TAG}выдуманные значения для показа`, createdById: null, createdAt: nowMicro(),
    }).returning();
    const rows: { examId: string; code: string; value: string }[] = [];
    for (const p of PARAMS.values()) {
      if (p.calc || (p.female_only && sex !== 'f')) continue;
      if (p.kind === 'text') { if (UMO_TEXT[p.code]) rows.push({ examId: exam.id, code: p.code, value: UMO_TEXT[p.code] }); continue; }
      let [lo, hi] = UMO_PLAIN[p.code] ?? p.ref;
      if (lo === null && hi === null) continue;
      lo = lo ?? hi! * 0.6;
      hi = hi ?? lo * 1.6;
      base[p.code] ??= lo + rnd() * (hi - lo);
      const value = base[p.code] * (1 + (rnd() * 0.16 - 0.08) * n) * (rnd() < 0.04 ? 1.25 : 1);
      const digits = WHOLE.has(p.code) ? 0 : hi - lo < 0.5 ? 3 : hi >= 100 ? 0 : hi >= 10 ? 1 : 2;
      const rounded = pyRound(value, digits);
      rows.push({ examId: exam.id, code: p.code, value: Number.isInteger(rounded) ? `${rounded}.0` : String(rounded) });
    }
    if (rows.length) await x.insert(umoValues).values(rows);
  }
}

async function memberFor(x: Exec, userId: string, defaults: { ageGroup: string; squad?: string }) {
  const [found] = await x.select().from(members).where(eq(members.userId, userId));
  if (found) return { member: found, made: false };
  const [member] = await x.insert(members).values({
    id: randomUUID(), userId, squad: defaults.squad ?? 'main', ageGroup: defaults.ageGroup, personalCoachId: null, addedById: null, addedAt: nowMicro(), avatar: '', figure: '',
  }).returning();
  return { member, made: true };
}

async function demoPlan(x: Exec, memberId: string, today: string, status: string) {
  const at = nowMicro();
  return (await x.insert(plans).values({
    id: randomUUID(), memberId, startsOn: day(-20, today), endsOn: day(40, today), goal: `${TAG}Подготовка к Чемпионату РК`, status, reviewComment: '',
    reviewedById: null, reviewedAt: null, createdById: null, createdAt: at, updatedAt: at,
  }).returning())[0];
}

const planItem = (x: Exec, planId: string, f: { kind?: string; title: string; due?: string | null; done?: boolean; eventId?: string | null }) =>
  x.insert(items).values({ id: randomUUID(), planId, kind: f.kind ?? 'work', title: f.title, due: f.due ?? null, startsOn: null, eventId: f.eventId ?? null, done: !!f.done, doneAt: null, createdAt: nowMicro() });

/** `seed_national_demo [--extra N]` — показательные планы сборной для доски планов и УМО. */
export async function seedNationalDemo(x: Exec, a: Args, out: Out) {
  const extraCount = a.extra ? Number(a.extra) : 30;
  const today = localToday();
  await x.delete(plans).where(like(plans.goal, `${TAG}%`));
  await x.delete(events).where(like(events.title, `${TAG}%`));
  const event = async (kind: string, title: string, city: string, from: number, to: number, ageGroup = '') =>
    (await x.insert(events).values({ id: randomUUID(), kind, title: TAG + title, city, startsOn: day(from, today), endsOn: day(to, today), ageGroup, tournamentId: null, createdById: null, createdAt: nowMicro() }).returning())[0];
  const camp = await event('camp', 'УТС Алматы', 'Алматы', -2, 4);
  const start = await event('start', 'Чемпионат РК', 'Астана', 12, 15);
  const camp2 = await event('camp', 'УТС Шымкент', 'Шымкент', 20, 27, 'junior');

  const listed = await x.select().from(profiles).where(isNull(profiles.removedAt)).orderBy(desc(profiles.value), asc(profiles.id)).limit(10 + extraCount);
  const top = listed.slice(0, 10);
  for (const [k, prof] of top.entries()) {
    const { member } = await memberFor(x, prof.userId, { ageGroup: GROUPS[k] });
    if (k === 9) continue; // без плана — строка «Нет плана на этот период»
    const plan = await demoPlan(x, member.id, today, k === 3 || k === 7 ? 'submitted' : 'approved');
    for (let n = 0; n < 4; n++) {
      const due = day(((k * 3 + n * 5) % 24) - 9, today);
      await planItem(x, plan.id, { title: WORK[(k + n) % WORK.length], due, done: due < today && (k + n) % 3 !== 0 });
    }
    await planItem(x, plan.id, { kind: 'camp', title: 'Сбор: УТС Алматы', eventId: camp.id });
    if (k % 2 === 0) await planItem(x, plan.id, { kind: 'start', title: 'Чемпионат РК', eventId: start.id });
    if (member.ageGroup === 'junior') await planItem(x, plan.id, { kind: 'camp', title: 'Сбор: УТС Шымкент', eventId: camp2.id });
  }
  const extra = listed.slice(10);
  let added = 0;
  for (const [k, prof] of extra.entries()) {
    const age = prof.birthYear ? Number(today.slice(0, 4)) - prof.birthYear : 20;
    const { made } = await memberFor(x, prof.userId, { ageGroup: age <= 15 ? 'cadet' : age <= 18 ? 'junior' : 'adult', squad: k < Math.floor(extra.length / 2) ? 'main' : 'extended' });
    if (made) added += 1;
  }
  await x.delete(umoExams).where(like(umoExams.note, `${TAG}%`));
  for (const prof of top) {
    const [member] = await x.select().from(members).where(eq(members.userId, prof.userId));
    await demoUmo(x, member, prof.sex || '', today);
  }
  // Учётка проверок спортсмена — член сборной для показа своего профиля.
  const [player] = await x.select().from(usersUser).where(sql`lower(${usersUser.email}) = 'e2e-player@fnt.kz'`);
  if (player) {
    await getOrCreateProfile(x, player.id, { sex: 'm', region: 'Алматы', birthYear: 2004, birthDate: '2004-03-14' });
    const { member } = await memberFor(x, player.id, { ageGroup: 'adult' });
    const plan = await demoPlan(x, member.id, today, 'approved');
    for (const [n, title] of ['Тест ОФП', 'Подача: короткая в середину', 'Приём подачи', 'Восстановление после старта'].entries()) {
      const due = day(n * 6 - 8, today);
      await planItem(x, plan.id, { title, due, done: due < today });
    }
    await planItem(x, plan.id, { kind: 'camp', title: 'Сбор: УТС Алматы', eventId: camp.id });
    await demoUmo(x, member, 'm', today);
  }
  out(`Показательные планы: ${top.length} спортсменов; в состав внесено ещё ${added}`);
}
