import 'server-only';

import { and, asc, eq, gt, inArray, isNull, max, ne, notInArray, or } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  ratingRatingentry as entries, ratingRatingprofile as profiles, tournamentsMatch as matches,
  tournamentsTournament as tournaments, tournamentsTournamentagecategory as ageCats,
  tournamentsTournamentparticipant as participants, usersUser as users,
} from '../db/schema';
import { localToday, nowMicro } from '../http/drf';
import { LOCKED, locked } from '../tournaments/admission';
import { freshParticipant, freshTournament } from '../tournaments/model';
import { publishAtOnce } from '../tournaments/publication';
import { ageLabel, parseDate } from './ages';
import * as engine from './engine';
import {
  createAthlete, getOrCreateProfile, protocolBlockReason, protocolDetail, ProtocolError, previewProtocol,
  RatingError, revertTournament, setProtocol, tournamentDate, withRollback, type AthleteInput,
} from './services';

/* Турнир протоколом вручную ✳ (11.09.2026; перенос back/rating/manual.py 29.11.2026). Председатель ГСК
   заводит турнир, вносит участников и матчи и утверждает протокол — рейтинг тем же движком, что у
   турнира из сетки (`setProtocol` → `applyTournament`). Утверждённый закрыт до «вернуть на доработку». */

export class ManualError extends RatingError {}

type Tournament = typeof tournaments.$inferSelect;

/** До скольких побед: от 2 до 7 (до пяти — 16.09.2026, до семи — 07.12.2026). */
export const GAMES_TO_WIN = [2, 3, 4, 5, 6, 7];
/** Возрастных категорий не больше — наш предел против опечатки. */
export const MAX_AGE_CATEGORIES = 12;

const applied = async (x: Exec, id: string) =>
  (await x.select({ id: entries.id }).from(entries).where(and(eq(entries.tournamentId, id), eq(entries.isReverted, false))).limit(1)).length > 0;

export const isEditable = async (x: Exec, t: Tournament) => t.format === 'manual' && !(await applied(x, t.id));

async function checkEditable(x: Exec, t: Tournament) {
  if (t.format !== 'manual') throw new ManualError('Участников и матчи вручную правят только у турнира, заведённого протоколом');
  if (await applied(x, t.id)) throw new ManualError('Турнир уже учтён в рейтинге — чтобы править, верните его на доработку');
}

function parseAgeCategories(raw: unknown): [string, string, string][] {
  if (raw === null || raw === undefined || raw === '') return [];
  if (!Array.isArray(raw)) throw new ManualError('Возрастные ограничения — список диапазонов дат рождения');
  if (raw.length > MAX_AGE_CATEGORIES) throw new ManualError(`Возрастных категорий не больше ${MAX_AGE_CATEGORIES}`);
  const out: [string, string, string][] = [];
  raw.forEach((item, idx) => {
    const i = idx + 1;
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new ManualError(`Категория ${i}: нужны даты рождения «от» и «до»`);
    const o = item as Record<string, unknown>;
    const from = parseDate(o.born_from);
    const to = parseDate(o.born_to);
    if (from === null || to === null) throw new ManualError(`Категория ${i}: даты рождения «от» и «до» обязательны`);
    if (from > to) throw new ManualError(`Категория ${i}: дата «от» позже даты «до»`);
    out.push([String(o.name ?? '').trim().slice(0, 80), from, to]);
  });
  // В отборе страницы категория выбирается по подписи — две одинаковые не различить.
  const seen = new Map<string, number>();
  out.forEach(([name, a, b], idx) => {
    const key = (name || ageLabel(a, b)).toLocaleLowerCase('ru');
    if (seen.has(key)) throw new ManualError(`Категории ${seen.get(key)} и ${idx + 1}: одинаковое название — в отборе их не различить`);
    seen.set(key, idx + 1);
  });
  return out;
}

/** Завести турнир протоколом. Дата — не позже сегодняшней: вносится сыгранный турнир. */
export async function createManualTournament(x: Exec, o: { name: string; date: string | null; level: string; gamesToWin: unknown; ageCategories: unknown; actorId: string }) {
  const name = (o.name ?? '').trim();
  if (!name) throw new ManualError('Название турнира обязательно');
  if (!(engine.LEVELS as readonly string[]).includes(o.level)) throw new ManualError('Уровень соревнования не из таблицы п. 13');
  const g = typeof o.gamesToWin === 'number' ? o.gamesToWin : /^\s*-?\d+\s*$/.test(String(o.gamesToWin ?? '')) ? Number(o.gamesToWin) : 0;
  if (!GAMES_TO_WIN.includes(g)) throw new ManualError('Матч играется до 2–7 побед');
  const today = localToday();
  const when = o.date ?? today;
  if (when > today) throw new ManualError('Дата турнира — не позже сегодняшней: вносится сыгранный турнир');
  const categories = parseAgeCategories(o.ageCategories);
  // Полдень по местному времени (+05:00) — как `make_aware(datetime.combine(when, time(12, 0)))`.
  const startsAt = new Date(`${when}T12:00:00+05:00`).toISOString();
  return x.transaction(async (tx) => {
    const [t] = await tx.insert(tournaments).values(freshTournament({
      name, createdById: o.actorId, startsAt, level: o.level, isRating: true, format: 'manual', status: 'open', gamesToWin: g,
    })).returning();
    // Сыгранный турнир, внесённый протоколом, черновиком не бывает — публикуется сразу (publication.ts).
    await publishAtOnce(tx as unknown as Exec, t, o.actorId);
    if (categories.length) {
      await tx.insert(ageCats).values(categories.map(([label, a, b], i) => ({ tournamentId: t.id, name: label, bornFrom: a, bornTo: b, order: i })));
    }
    return t;
  });
}

/** Заменить возрастные категории турнира ✳ (30.11.2026, RATING.md 3.10) — тем же разбором, что при заведении,
 *  весь список разом (пустой — без ограничений). Категории — условие допуска (ADMISSION.md, проверка `age`),
 *  поэтому закрыты тем же правилом, что остальные условия: турнир не открыт или в нём уже есть участники.
 *  Турнир вручную — исключение: участников туда вносит сам председатель, и категория там — фильтр кандидатов;
 *  он закрыт, только когда учтён в рейтинге. */
export async function setAgeCategories(x: Exec, t: Tournament, raw: unknown): Promise<void> {
  const categories = parseAgeCategories(raw);
  if (t.format === 'manual') {
    if (await applied(x, t.id)) throw new ManualError('Турнир уже учтён в рейтинге — категории уже не меняются');
  } else if (await locked(x, t)) {
    throw new ManualError(LOCKED);
  }
  await x.transaction(async (tx) => {
    await tx.delete(ageCats).where(eq(ageCats.tournamentId, t.id));
    if (categories.length) {
      await tx.insert(ageCats).values(categories.map(([label, a, b], i) => ({ tournamentId: t.id, name: label, bornFrom: a, bornTo: b, order: i })));
    }
  });
}

/** Добавить спортсмена; карточки нет — заводится со старта 1,00 (п. 6.1). */
export async function addParticipant(x: Exec, t: Tournament, userId: string) {
  await checkEditable(x, t);
  const exists = await x.select({ id: participants.id }).from(participants).where(and(eq(participants.tournamentId, t.id), eq(participants.userId, userId))).limit(1);
  if (exists.length) throw new ManualError('Спортсмен уже в турнире');
  await getOrCreateProfile(x, userId);
  await x.insert(participants).values(freshParticipant({ tournamentId: t.id, userId, joinedAt: nowMicro() }));
}

/** Новый спортсмен сразу участником — одной транзакцией: не принят турниром — карточки не остаётся. */
export async function addNewAthlete(x: Exec, t: Tournament, athlete: AthleteInput) {
  await checkEditable(x, t);
  await x.transaction(async (tx) => addParticipant(tx as unknown as Exec, t, await createAthlete(tx as unknown as Exec, athlete)));
}

export async function removeParticipant(x: Exec, t: Tournament, userId: string) {
  await checkEditable(x, t);
  const has = await x.select({ id: matches.id }).from(matches)
    .where(and(eq(matches.tournamentId, t.id), or(eq(matches.player1Id, userId), eq(matches.player2Id, userId)))).limit(1);
  if (has.length) throw new ManualError('У спортсмена есть матчи в турнире — сначала удалите их');
  await x.delete(participants).where(and(eq(participants.tournamentId, t.id), eq(participants.userId, userId)));
}

const intOrNull = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^\s*-?\d+\s*$/.test(v) ? Number(v) : null);

/** Кто с кем и счёт; победитель — у кого больше. У победителя ровно N партий, у проигравшего меньше. */
export async function addMatch(x: Exec, t: Tournament, a: string, b: string, scoreA: unknown, scoreB: unknown) {
  await checkEditable(x, t);
  const ids = new Set((await x.select({ u: participants.userId }).from(participants).where(eq(participants.tournamentId, t.id))).map((r) => r.u));
  if (!ids.has(a) || !ids.has(b)) throw new ManualError('Матч — только между участниками турнира');
  if (a === b) throw new ManualError('Спортсмен не играет сам с собой');
  const sa = intOrNull(scoreA);
  const sb = intOrNull(scoreB);
  if (sa === null || sb === null) throw new ManualError('Счёт — целые числа');
  if (sa < 0 || sb < 0) throw new ManualError('Счёт не может быть отрицательным');
  if (sa === sb) throw new ManualError('В настольном теннисе ничьих нет — у матча есть победитель');
  const n = t.gamesToWin;
  if (Math.max(sa, sb) !== n || Math.min(sa, sb) >= n) throw new ManualError(`Матч до ${n} побед: у победителя ровно ${n} партии, у проигравшего меньше`);
  const [{ top }] = await x.select({ top: max(matches.matchNumber) }).from(matches).where(eq(matches.tournamentId, t.id));
  await x.insert(matches).values({
    tournamentId: t.id, roundNumber: 1, matchNumber: (top ?? 0) + 1, player1Id: a, player2Id: b, score1: sa, score2: sb,
    winnerId: sa > sb ? a : b, status: 'finished', tableNumber: null, isConsolation: false, loserNextId: null, loserNextSlot: null,
    winnerNextId: null, winnerNextSlot: null, placeHi: null, placeLo: null, isWalkover: false, proposedAt: null, proposedById: null,
    proposedScore1: null, proposedScore2: null, proposedWinnerId: null,
  });
}

export async function removeMatch(x: Exec, t: Tournament, matchId: number) {
  await checkEditable(x, t);
  const gone = await x.delete(matches).where(and(eq(matches.tournamentId, t.id), eq(matches.id, matchId))).returning({ id: matches.id });
  if (!gone.length) throw new ManualError('Матч не найден');
}

/** Турнир вручную не встаёт раньше уже учтённого у его участников: пересчёта цепочкой нет (п. 21.6). */
async function dateBlockReason(x: Exec, t: Tournament): Promise<string | null> {
  const when = tournamentDate(t);
  const userIds = (await x.select({ u: participants.userId }).from(participants).where(eq(participants.tournamentId, t.id))).map((r) => r.u);
  if (!userIds.length) return null;
  const [later] = await x.select({ name: users.name }).from(entries)
    .innerJoin(profiles, eq(profiles.id, entries.profileId)).innerJoin(users, eq(users.id, profiles.userId))
    .where(and(inArray(profiles.userId, userIds), eq(entries.isReverted, false), gt(entries.occurredAt, when),
      or(isNull(entries.tournamentId), ne(entries.tournamentId, t.id)), notInArray(entries.kind, ['start', 'merge'])))
    .orderBy(asc(entries.occurredAt), asc(entries.id)).limit(1);
  if (!later) return null;
  const dmy = `${when.slice(8, 10)}.${when.slice(5, 7)}.${when.slice(0, 4)}`;
  return `У спортсмена ${later.name} есть изменения рейтинга после даты турнира (${dmy}): турниры вносятся по порядку дат, пересчёта задним числом нет (п. 21.6)`;
}

/** Утвердить: у турнира вручную — завершить и учесть; у любого — уровень, места и пересчёт. */
export async function approve(x: Exec, t: Tournament, o: { level: string; places: Record<string, number>; noThirdPlaceMatch: boolean; actorId?: string | null }) {
  return x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    let current = t;
    if (t.format === 'manual' && !(await applied(tx, t.id))) {
      const any = await tx.select({ id: matches.id }).from(matches).where(eq(matches.tournamentId, t.id)).limit(1);
      if (!any.length) throw new ManualError('В протоколе нет матчей — учитывать нечего');
      const late = await dateBlockReason(tx, t);
      if (late) throw new ManualError(late);
      if (t.status !== 'finished') {
        [current] = await tx.update(tournaments).set({ status: 'finished', finishedAt: nowMicro() }).where(eq(tournaments.id, t.id)).returning();
      }
    }
    return setProtocol(tx, current, o);
  });
}

/** Предпросмотр утверждения. У черновика вручную — через `approve` (он ещё и завершает турнир). */
export async function preview(x: Exec, t: Tournament, o: { level: string; places: Record<string, number>; noThirdPlaceMatch: boolean }) {
  if (!(await isEditable(x, t))) return previewProtocol(x, t, o);
  return withRollback(x, async (tx) => {
    try {
      return protocolDetail(tx, await approve(tx, t, o));
    } catch (e) {
      if (!(e instanceof ProtocolError || e instanceof ManualError)) throw e;
      return { ...(await protocolDetail(tx, t)), blocked: e.message };
    }
  });
}

/** Снять учёт турнира вручную, чтобы поправить участников и матчи. */
export async function returnForRework(x: Exec, t: Tournament, actorId: string | null = null) {
  if (t.format !== 'manual') throw new ManualError('На доработку возвращается только турнир, заведённый протоколом вручную');
  const blocked = await protocolBlockReason(x, t);
  if (blocked) throw new ManualError(blocked);
  return x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    await revertTournament(tx, t, actorId);
    const [saved] = await tx.update(tournaments).set({ status: 'open', finishedAt: null }).where(eq(tournaments.id, t.id)).returning();
    return saved;
  });
}
