import 'server-only';

import { and, count, eq, gte, inArray, isNull, lte, ne, type SQL } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { unpaidRequired } from '../fees/service';
import { UNCONFIRMED, unconfirmedAmong } from '../registration/service';
import { missingFor } from './applicationDocuments';
import {
  ratingRatingprofile as profiles, tournamentsTournament as tournaments, tournamentsTournamentgroup as groups,
  tournamentsTournamentparticipant as participants, tournamentsTournamenttemplate as templates, usersRole, usersUser,
} from '../db/schema';
import type { User } from '../auth/session';
import { localToday } from '../http/drf';
import { anyCategory } from '../rating/ages';
import { ageCategoriesOf } from '../rating/services';
import { categoryLabel } from '../rating/ages';
import { freshParticipant } from './model';
import { latestOf, publishedRow } from './publication';

/* Допуск заявки на турнир ✳ (19.11.2026, ТЗ §4.1, §8.2; перенос back/tournaments/admission — ADMISSION.md).
   Один путь для всех заявителей; заявка проходит целиком или не проходит вовсе. Порядок: заявитель
   разрешён турниром и у подающего его роль → приём открыт → каждый спортсмен «его» и не в турнире →
   проверки (возраст, пол, ценз, предел, квота). */

export type Tournament = typeof tournaments.$inferSelect;
export interface AthleteError { athlete_id: string | null; name: string | null; detail: string }

export class AdmissionError extends Error {
  constructor(public readonly detail: string, public readonly errors: AthleteError[] = [], public readonly status = 400) {
    super(detail);
  }
}

export const PLAYERS_CLOSED = 'Приём заявок игроков закрыт.';
export const LOCKED = 'Заявки уже поданы — условия допуска не меняются.';
export const UNPUBLISHED = 'Турнир ещё не опубликован — заявки не принимаются.';
/** Состояние «Отменён» ✳ (30.11.2026, TZ.md §4.3; `cancellation.ts`). */
export const CANCELLED = 'cancelled';
export const CANCELLED_DETAIL = 'Турнир отменён — заявки не принимаются.';

const athleteError = (a: Pick<User, 'id' | 'name'>, detail: string): AthleteError => ({ athlete_id: a.id, name: a.name, detail });
const commonError = (detail: string): AthleteError => ({ athlete_id: null, name: null, detail });

/** Приём идёт: переключатель включён и срок (включительно) не прошёл. */
export const recruitmentActive = (open: boolean, until: string | null, today = localToday()) => open && (until === null || today <= until);
/** ✳ 30.11.2026: у отменённого турнира приёма нет, что бы ни стояло в переключателе (TZ.md §4.3). */
export const playersOpen = (t: Tournament) => t.status !== CANCELLED && recruitmentActive(t.playerRecruitmentOpen, t.playerRecruitmentUntil);
/** Приём заявок судей стола (у турнира «без судей стола» — закрыт всегда). */
export const refereesOpen = (t: Tournament) => t.status !== CANCELLED && !t.noTableReferees && recruitmentActive(t.refereeRecruitmentOpen, t.refereeRecruitmentUntil);
/** Должности бригады, которые принимают заявки ✳ (07.12.2026): каждая — своим переключателем, срок общий. */
export const BRIGADE_POSITIONS = ['chief_referee', 'deputy_chief_referee', 'chief_secretary'] as const;
export const brigadeOpenPositions = (t: Tournament): string[] => {
  const list = Array.isArray(t.brigadeRecruitmentPositions) ? (t.brigadeRecruitmentPositions as string[]) : [];
  return t.status !== CANCELLED && recruitmentActive(list.length > 0, t.brigadeRecruitmentUntil) ? list : [];
};

// ── Заявители ────────────────────────────────────────────────────────

interface Applicant {
  key: string;
  label: string;
  notOwned: string;
  acts(x: Exec, user: User | null): Promise<boolean>;
  owns(x: Exec, user: User, athlete: User): Promise<boolean>;
  /** Условие на `users_user` (с присоединённой карточкой) — кого он может заявить. */
  candidates(x: Exec, user: User): Promise<SQL | null>;
}

async function coachRegions(x: Exec, user: User | null): Promise<string[]> {
  if (!user) return [];
  const rows = await x.select({ region: usersRole.region }).from(usersRole)
    .where(and(eq(usersRole.userId, user.id), eq(usersRole.kind, 'regional_head_coach'), eq(usersRole.scope, 'region'), ne(usersRole.region, '')));
  return [...new Set(rows.map((r) => r.region))];
}

/** Спортсмен записывается сам — открытые турниры. */
const SELF: Applicant = {
  key: 'self', label: 'Спортсмен сам', notOwned: 'Спортсмен заявляет только себя.',
  acts: async (_x, user) => Boolean(user),
  owns: async (_x, user, athlete) => athlete.id === user.id,
  candidates: async (_x, user) => eq(usersUser.id, user.id),
};

/** Старший тренер региона — главные старты, одна заявка списком за свой регион (регион — из карточки). */
const REGIONAL: Applicant = {
  key: 'regional_head_coach', label: 'Старший тренер региона', notOwned: 'Спортсмен не из вашего региона.',
  acts: async (x, user) => (await coachRegions(x, user)).length > 0,
  owns: async (x, user, athlete) => {
    const regions = await coachRegions(x, user);
    if (!regions.length) return false;
    return (await x.select({ id: profiles.id }).from(profiles).where(and(eq(profiles.userId, athlete.id), inArray(profiles.region, regions))).limit(1)).length > 0;
  },
  candidates: async (x, user) => {
    const regions = await coachRegions(x, user);
    return regions.length ? and(eq(usersUser.isActive, true), inArray(profiles.region, regions))! : eq(usersUser.id, '00000000-0000-0000-0000-000000000000');
  },
};

/** Порядок — порядок показа в настройках турнира. */
export const REGISTRY: Applicant[] = [SELF, REGIONAL];
export const applicant = (key: string) => {
  const a = REGISTRY.find((r) => r.key === key);
  if (!a) throw new AdmissionError('Неизвестный заявитель.');
  return a;
};
export const labels = (keys: string[]) => REGISTRY.filter((a) => keys.includes(a.key)).map((a) => a.label.toLowerCase()).join(', ');

/** Ключи заявителей: только из реестра, без повторов, в порядке реестра; пусто — ошибка настройки. */
export function cleanKinds(value: unknown, allowEmpty = false): string[] {
  if (!Array.isArray(value) || value.some((k) => typeof k !== 'string')) throw new AdmissionError('Заявители — списком.');
  const unknown = (value as string[]).filter((k) => !REGISTRY.some((a) => a.key === k));
  if (unknown.length) throw new AdmissionError(`Неизвестный заявитель: ${unknown.join(', ')}.`);
  if (!value.length && !allowEmpty) throw new AdmissionError('Укажите, кто подаёт заявку.');
  return REGISTRY.filter((a) => value.includes(a.key)).map((a) => a.key);
}

export async function actingKinds(x: Exec, user: User | null): Promise<string[]> {
  if (!user) return [];
  const out: string[] = [];
  for (const a of REGISTRY) if (await a.acts(x, user)) out.push(a.key);
  return out;
}

export const kindsOf = (t: Tournament) => (Array.isArray(t.applicantKinds) ? (t.applicantKinds as string[]) : []);

// ── Вид соревнования ─────────────────────────────────────────────────

export async function findTemplate(x: Exec, code: string) {
  const [t] = await x.select().from(templates).where(eq(templates.code, code));
  if (!t) throw new AdmissionError('Неизвестный вид соревнования.');
  if (t.isTeam) throw new AdmissionError('Командные соревнования пока не заводятся.');
  return t;
}

/** Значения вида копируются в турнир (не читаются на лету): правка вида не трогает заведённые турниры. */
export const seeded = (t: typeof templates.$inferSelect) => ({
  templateId: t.id, category: t.category, applicantKinds: [...((t.applicantKinds as string[]) ?? [])],
  participantLimit: t.participantLimit, regionQuota: t.regionQuota, annualFeeRequired: t.annualFeeRequired,
});

// ── Проверки ─────────────────────────────────────────────────────────

const hasGroups = async (x: Exec, tid: string) => (await x.select({ id: groups.id }).from(groups).where(eq(groups.tournamentId, tid)).limit(1)).length > 0;

/** Принимает ли турнир заявки вообще — общее для всех заявителей. */
export async function gate(x: Exec, t: Tournament) {
  // ✳ 30.11.2026: черновик заявок не принимает (publication.ts).
  if (!(await latestOf(x, [t.id])).has(t.id)) throw new AdmissionError(UNPUBLISHED);
  if (t.status === CANCELLED) throw new AdmissionError(CANCELLED_DETAIL);
  if (t.status === 'finished') throw new AdmissionError('Турнир завершён — нельзя зарегистрироваться.');
  if (!playersOpen(t)) throw new AdmissionError(PLAYERS_CLOSED);
  if (t.scheduleStatus === 'final') throw new AdmissionError('Расписание отправлено — состав не меняется.');
  if (t.status === 'in_progress' && !(await hasGroups(x, t.id))) throw new AdmissionError('Плей-офф уже идёт — присоединиться нельзя.');
}

/** Разрешён ли турниром этот заявитель и есть ли у подающего его роль. */
export async function permit(x: Exec, t: Tournament, by: User | null, key: string) {
  const a = applicant(key);
  if (!kindsOf(t).includes(a.key)) throw new AdmissionError(`Заявку на этот турнир подаёт: ${labels(kindsOf(t)) || 'никто — приём не настроен'}.`);
  if (!(await a.acts(x, by))) throw new AdmissionError(`У вас нет роли «${a.label}».`, [], 403);
  return a;
}

const num2 = (v: string) => Number(v).toFixed(2).replace('.', ',');
const listedProfiles = (x: Exec, ids: string[]) =>
  ids.length ? x.select().from(profiles).where(and(inArray(profiles.userId, ids), isNull(profiles.removedAt))) : Promise.resolve([]);

type Check = (x: Exec, t: Tournament, athletes: User[]) => Promise<AthleteError[]>;

/** Возраст: хотя бы одна возрастная категория турнира (то же правило, что у отбора протокола). */
const age: Check = async (x, t, athletes) => {
  const cats = await ageCategoriesOf(x, t.id);
  if (!cats.length) return [];
  const fits = new Set((await x.select({ u: profiles.userId }).from(profiles)
    .where(and(inArray(profiles.userId, athletes.map((a) => a.id)), isNull(profiles.removedAt), anyCategory(cats)))).map((r) => r.u));
  const allowed = cats.map(categoryLabel).join('; ');
  return athletes.filter((a) => !fits.has(a.id)).map((a) => athleteError(a, `Не проходит по возрасту (${allowed}).`));
};

const SEX_LABEL: Record<string, string> = { m: 'мужчины', f: 'женщины' };
/** Пол участников по рейтинговой карточке; пол не указан — не проходит. */
const sex: Check = async (x, t, athletes) => {
  if (!t.sex) return [];
  const fits = new Set((await listedProfiles(x, athletes.map((a) => a.id))).filter((p) => p.sex === t.sex).map((p) => p.userId));
  return athletes.filter((a) => !fits.has(a.id)).map((a) => athleteError(a, `Турнир для: ${SEX_LABEL[t.sex]}.`));
};

/** Ценз по рейтингу, границы включительно; без карточки — не проходит. */
const ratingCutoff: Check = async (x, t, athletes) => {
  const lo = t.ratingMin;
  const hi = t.ratingMax;
  if (lo === null && hi === null) return [];
  const values = new Map((await listedProfiles(x, athletes.map((a) => a.id))).map((p) => [p.userId, p.value]));
  const bounds = [lo !== null ? 'от ' + num2(lo) : '', hi !== null ? 'до ' + num2(hi) : ''].filter(Boolean).join(' — ');
  return athletes.flatMap((a) => {
    const v = values.get(a.id);
    const bad = v === undefined || (lo !== null && Number(v) < Number(lo)) || (hi !== null && Number(v) > Number(hi));
    return bad ? [athleteError(a, `Ценз по рейтингу ${bounds}, у спортсмена ${v === undefined ? 'нет' : num2(v)}.`)] : [];
  });
};

const countParticipants = async (x: Exec, tid: string) => (await x.select({ n: count() }).from(participants).where(eq(participants.tournamentId, tid)))[0].n;

/** Предел участников по положению. */
const participantLimit: Check = async (x, t, athletes) => {
  if (t.participantLimit === null) return [];
  const already = await countParticipants(x, t.id);
  if (already + athletes.length <= t.participantLimit) return [];
  return [commonError(`Предел участников — ${t.participantLimit}, мест осталось: ${Math.max(t.participantLimit - already, 0)}.`)];
};

/** Не больше N от региона с учётом уже заявленных; отказ — последним по порядку заявки. */
const regionQuota: Check = async (x, t, athletes) => {
  const quota = t.regionQuota;
  if (quota === null) return [];
  const regions = new Map((await listedProfiles(x, athletes.map((a) => a.id))).filter((p) => p.region).map((p) => [p.userId, p.region]));
  const asked = new Map<string, number>();
  for (const a of athletes) { const r = regions.get(a.id); if (r) asked.set(r, (asked.get(r) ?? 0) + 1); }
  const errors: AthleteError[] = [];
  for (const [region, n] of asked) {
    const [{ already }] = await x.select({ already: count() }).from(participants).innerJoin(profiles, eq(profiles.userId, participants.userId))
      .where(and(eq(participants.tournamentId, t.id), eq(profiles.region, region)));
    if (already + n > quota) {
      const over = athletes.filter((a) => regions.get(a.id) === region).slice(Math.max(quota - already, 0));
      const text = `Сверх квоты региона «${region}»: квота ${quota}, уже заявлено ${already}, в заявке ${n}.`;
      errors.push(...over.map((a) => athleteError(a, text)));
    }
  }
  return errors;
};

/** Годовой взнос ✳ (08.12.2026; TZ §9.2, решение совещания 04.11.2026, FEES.md): у турнира с флагом «годовой взнос»
    неоплаченный обязательный взнос года турнира блокирует заявку, а не регистрацию. Год — по началу турнира, без
    даты — текущий. Нет обязательного вида на год — не проверяется. */
/** Год взноса турнира — год его начала (без даты — текущий). */
export const feeYearOf = (t: Pick<Tournament, 'startsAt'>) => (t.startsAt ? Number(String(t.startsAt).slice(0, 4)) : new Date().getFullYear());

const annualFee: Check = async (x, t, athletes) => {
  if (!t.annualFeeRequired) return [];
  const year = feeYearOf(t);
  const unpaid = await unpaidRequired(x, year, athletes.map((a) => a.id));
  return athletes.filter((a) => unpaid.has(a.id)).map((a) => athleteError(a, `Не оплачен регистрационный взнос за ${year} год.`));
};

/** Регистрация подтверждена техническим специалистом ✳ (20.12.2026, ACCESS.md «Регистрация спортсмена»). */
const confirmed: Check = async (x, _t, athletes) => {
  const waiting = await unconfirmedAmong(x, athletes.map((a) => a.id));
  return athletes.filter((a) => waiting.has(a.id)).map((a) => athleteError(a, UNCONFIRMED));
};

/** Порядок — порядок сообщений на экране. */
export const CHECKS: Check[] = [confirmed, annualFee, age, sex, ratingCutoff, participantLimit, regionQuota];

/** Карточки, проходящие условия турнира, которые от состава не зависят: пол, ценз, возраст. */
export async function eligibleWhere(x: Exec, t: Tournament): Promise<SQL[]> {
  const where: SQL[] = [isNull(profiles.removedAt)];
  if (t.sex) where.push(eq(profiles.sex, t.sex));
  if (t.ratingMin !== null) where.push(gte(profiles.value, t.ratingMin));
  if (t.ratingMax !== null) where.push(lte(profiles.value, t.ratingMax));
  const cats = await ageCategoriesOf(x, t.id);
  if (cats.length) where.push(anyCategory(cats));
  return where;
}

export async function hasConditions(x: Exec, t: Tournament) {
  return Boolean(t.sex || t.ratingMin !== null || t.ratingMax !== null || (await ageCategoriesOf(x, t.id)).length);
}

// ── Заявка ───────────────────────────────────────────────────────────

/** Подать заявку: все спортсмены встают в состав или никто. Турнир блокируется — две заявки разом не
 *  пройдут квоту вдвоём. */
export async function apply(x: Exec, t: Tournament, by: User | null, key: string, athletesIn: User[]) {
  const a = await permit(x, t, by, key);
  // Заявка за других — одна: поданную не дополняют ✳ (09.12.2026, решение владельца продукта).
  if (a.key !== 'self' && by && (await x.select({ id: participants.id }).from(participants).where(and(eq(participants.tournamentId, t.id), eq(participants.enteredById, by.id))).limit(1)).length) {
    throw new AdmissionError(FINAL_APPLICATION);
  }
  const athletes = [...new Map(athletesIn.map((u) => [u.id, u])).values()];
  if (!athletes.length) throw new AdmissionError('В заявке нет спортсменов.');
  return x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const [row] = await tx.select().from(tournaments).where(eq(tournaments.id, t.id)).for('update');
    await gate(tx, row);
    // Условия допуска — опубликованные, а не черновик правки (publication.ts).
    const locked = await publishedRow(tx, row);
    const errors: AthleteError[] = [];
    for (const u of athletes) if (!(await a.owns(tx, by!, u))) errors.push(athleteError(u, a.notOwned));
    const already = new Set((await tx.select({ u: participants.userId }).from(participants)
      .where(and(eq(participants.tournamentId, t.id), inArray(participants.userId, athletes.map((u) => u.id))))).map((r) => r.u));
    errors.push(...athletes.filter((u) => already.has(u.id)).map((u) => athleteError(u, 'Уже в турнире.')));
    if (!errors.length) for (const check of CHECKS) errors.push(...(await check(tx, locked, athletes)));
    // Документы к заявке ✳ (09.12.2026; TZ «флаги турнира», flows/12 Э12.3): у турнира с флагом заявитель за других
    // прикладывает файлы до подачи; спортсмен сам их не прикладывает — экрана для этого у него нет.
    if (!errors.length && locked.documentsRequired && a.key !== 'self' && by) {
      // Документ — у каждого спортсмена заявки ✳ (09.12.2026): без него отказ называет спортсмена.
      const missing = await missingFor(tx, t.id, by.id, athletes.map((u) => u.id));
      errors.push(...athletes.filter((u) => missing.has(u.id)).map((u) => athleteError(u, 'Приложите документы.')));
    }
    if (errors.length) throw new AdmissionError('Заявка не прошла проверку.', errors);
    const created = [];
    for (const u of athletes) {
      const [p] = await tx.insert(participants).values(freshParticipant({ tournamentId: t.id, userId: u.id, enteredById: by?.id ?? null, enteredAs: a.key })).returning();
      created.push(p);
    }
    return created;
  });
}

/** Почему заявленного не отозвать (null — можно): только тот, кто заявил, пока приём открыт и турнир не
 *  начат. Одно правило на ручку отзыва и на «можно ли отозвать» в ответе спортсмену (`myEntry.ts`). */
/** Поданная заявка за других не меняется ✳ (09.12.2026, решение владельца продукта: «тренер после заявки не правит,
 *  включая отзыв»): отзывает только спортсмен свою собственную заявку. */
export const FINAL_APPLICATION = 'Заявка подана — состав не меняется.';

export function withdrawRefusal(t: Tournament, entry: Pick<typeof participants.$inferSelect, 'enteredById' | 'enteredAs'> | null, byId: string): string | null {
  if (!entry || entry.enteredById !== byId) return 'Отозвать можно только заявленного вами.';
  if (entry.enteredAs !== 'self') return FINAL_APPLICATION;
  if (t.status !== 'open' || t.scheduleStatus === 'final') return 'Турнир уже начат — состав не меняется.';
  if (!playersOpen(t)) return PLAYERS_CLOSED;
  return null;
}

/** Отозвать заявленного: только тот, кто заявил, пока приём открыт и турнир не начат. */
export async function withdraw(x: Exec, t: Tournament, by: User, athleteId: string) {
  await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const [locked] = await tx.select().from(tournaments).where(eq(tournaments.id, t.id)).for('update');
    const [entry] = await tx.select().from(participants)
      .where(and(eq(participants.tournamentId, t.id), eq(participants.userId, athleteId), eq(participants.enteredById, by.id)));
    const refusal = withdrawRefusal(locked, entry ?? null, by.id);
    if (refusal) throw new AdmissionError(refusal);
    await tx.delete(participants).where(eq(participants.id, entry.id));
  });
}

/** Условия допуска заморожены: заявки уже есть или турнир начат. */
export const locked = async (x: Exec, t: Tournament) => t.status !== 'open' || (await countParticipants(x, t.id)) > 0;
