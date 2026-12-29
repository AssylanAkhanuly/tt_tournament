import { randomUUID } from 'node:crypto';

import { db } from '../db/client';
import { clubsClub, clubsClubadmin, ratingRatingprofile } from '../db/schema';
import { callJson } from './http';

/* Помощники тестов Лиги ✳ (29.11.2026) — те же, что в back/league/tests: клуб, его администратор,
   спортсмен с рейтинговой карточкой, команда и состав через ручки. */

export const LEAGUE_TABLES = [
  'users_user', 'users_role', 'clubs_club', 'clubs_clubadmin', 'rating_ratingprofile', 'league_leaguerules', 'league_leagueseason',
  'league_leaguedivision', 'league_team', 'league_teammember', 'league_leaguetour', 'league_leaguetour_referees', 'league_teammatch',
  'league_seasonresult', 'league_official', 'league_player', 'league_toursquad', 'league_transfer',
];

export async function club(name: string, adminId?: string) {
  const [c] = await db().insert(clubsClub).values({ id: randomUUID(), name, description: '', createdAt: new Date().toISOString(), createdById: null, photo: null }).returning();
  if (adminId) await db().insert(clubsClubadmin).values({ clubId: c.id, userId: adminId, addedAt: new Date().toISOString(), addedById: null });
  return c;
}

export async function ratingCard(userId: string, fields: Partial<typeof ratingRatingprofile.$inferInsert> = {}) {
  await db().insert(ratingRatingprofile).values({
    userId, value: '100.00', origin: 'new', startValue: '1.00', matchesPlayed: 0, wins: 0, losses: 0, noShows: 0, status: 'no_matches',
    sex: 'm', birthYear: 2000, region: '', updatedAt: new Date().toISOString(), ittfPosition: null, lastMatchAt: null, birthDate: null, removedAt: null, ...fields,
  });
}

type Route = Parameters<typeof callJson>[0];

/** Вызов ручки Лиги: тело — JSON, параметр адреса — `pk` (и `userId`, если нужен). */
export const as = (user: string) => ({
  get: (route: Route, pk?: string, url?: string) => callJson(route, { user, params: pk ? { pk } : {}, url }),
  post: (route: Route, body: Record<string, unknown>, pk?: string, item?: string) => callJson(route, { user, body, params: { ...(pk && { pk }), ...(item && { item }) } }),
  patch: (route: Route, body: Record<string, unknown>, pk?: string) => callJson(route, { user, method: 'PATCH', body, params: pk ? { pk } : {} }),
  delete: (route: Route, params: Record<string, string>) => callJson(route, { user, method: 'DELETE', params }),
});
