import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { ratingRatingparams, ratingRatingprofile, tournamentsMatch, tournamentsPublication, tournamentsTournament, tournamentsTournamentparticipant } from '../db/schema';
import { activeParams } from '../rating/params';
import { freshParticipant, freshTournament } from '../tournaments/model';
import { snapshotOf } from '../tournaments/publication';
import { makeUser } from './factories';

/* Помощники тестов рейтинга ✳ (29.11.2026) — те же, что в back/rating/tests: игрок, турнир, участник,
   сыгранный матч и известный набор коэффициентов. */

export const RATING_TABLES = [
  'users_user', 'users_role', 'rating_ratingparams', 'rating_ratingprofile', 'rating_ratingentry', 'tournaments_tournament',
  'tournaments_tournamentparticipant', 'tournaments_match', 'tournaments_groupmatch', 'tournaments_tournamentgroup',
  'tournaments_tournamentagecategory', 'clubs_clubadmin',
];

export const x = (): Exec => db();

/** Известный набор коэффициентов: D 15, K 0,6 / 3, потолок 1. */
export async function knownParams() {
  await db().delete(ratingRatingparams);
  return activeParams(db());
}

export const player = (name = 'Игрок', phone?: string) => makeUser({ name, phone });

/** Турнир для теста — опубликованный (версия 1), как всё, что заведено до публикаций ✳ 30.11.2026;
 *  черновик — `{ draft: true }`. */
export async function tournament(ownerId: string, fields: Partial<typeof tournamentsTournament.$inferInsert> = {}, opts: { draft?: boolean } = {}) {
  const [t] = await db().insert(tournamentsTournament).values(freshTournament({
    name: 'Чемпионат РК', createdById: ownerId, status: 'finished', level: 'republic', startsAt: new Date().toISOString(),
    // Подгруппы под малый состав тестов ✳ (31.12.2026): значения базы (4 подгруппы, выходят 4) рассчитаны на турнир от 20 человек.
    poolCount: 2, poolAdvance: 2, finalFormat: 'single_elimination',
    // Без встреч за места — только группам: чистые сетки проверяются полным листом федерации.
    ...(fields.format === 'group_playoff' ? { noThirdPlaceMatch: true, playPlaces: false } : {}), ...fields,
  })).returning();
  if (!opts.draft) {
    await db().insert(tournamentsPublication).values({ id: randomUUID(), tournamentId: t.id, number: 1, data: snapshotOf(t), note: '', publishedById: null, publishedAt: new Date().toISOString() });
  }
  return t;
}

export async function enroll(tournamentId: string, userId: string, place: number | null = null) {
  const [p] = await db().insert(tournamentsTournamentparticipant).values(freshParticipant({ tournamentId, userId, place })).returning();
  return p;
}

export async function play(tournamentId: string, a: string, b: string, s1 = 3, s2 = 1, n = 1) {
  const [m] = await db().insert(tournamentsMatch).values({
    tournamentId, roundNumber: 1, matchNumber: n, player1Id: a, player2Id: b, score1: s1, score2: s2, winnerId: s1 > s2 ? a : b,
    status: 'finished', tableNumber: null, isConsolation: false, loserNextId: null, loserNextSlot: null, winnerNextId: null,
    winnerNextSlot: null, placeHi: null, placeLo: null, isWalkover: false, proposedAt: null, proposedById: null,
    proposedScore1: null, proposedScore2: null, proposedWinnerId: null,
  }).returning();
  return m;
}

export async function card(userId: string) {
  const [p] = await db().select().from(ratingRatingprofile).where(eq(ratingRatingprofile.userId, userId));
  return p;
}

export const reload = async (id: string) => (await db().select().from(tournamentsTournament).where(eq(tournamentsTournament.id, id)))[0];
