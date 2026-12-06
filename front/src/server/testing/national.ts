import { db } from '../db/client';
import { ratingRatingprofile } from '../db/schema';
import { makeUser } from './factories';
import { callJson } from './http';

/* Помощники тестов сборной ✳ (29.11.2026) — те же, что в back/national/tests: учётка с ролями, спортсмен с
   рейтинговой карточкой, вызов ручки от имени человека. */

export const NATIONAL_TABLES = [
  'users_user', 'users_role', 'rating_ratingprofile', 'rating_ratingentry', 'tournaments_tournament', 'national_nationalteammember',
  'national_medicalrecord', 'national_sportrecord', 'national_trainingevent', 'national_trainingplan', 'national_planitem',
  'national_travelreport', 'national_travelreport_athletes', 'national_reportaction', 'national_umoexam', 'national_umovalue', 'national_umocard',
];

export const person = (name: string, ...roles: string[]) => makeUser({ name, roles });

export async function athlete(name: string, value = '500.00', fields: Partial<typeof ratingRatingprofile.$inferInsert> = {}) {
  const u = await makeUser({ name });
  await db().insert(ratingRatingprofile).values({
    userId: u.id, value, origin: 'new', startValue: '1.00', matchesPlayed: 0, wins: 0, losses: 0, noShows: 0, status: 'no_matches',
    sex: 'm', birthYear: 2005, region: 'Астана', updatedAt: new Date().toISOString(), ittfPosition: null, lastMatchAt: null, birthDate: null, removedAt: null, ...fields,
  });
  return u;
}

type Route = Parameters<typeof callJson>[0];

/** Ручки от имени человека; параметры адреса — объектом (`pk`, `kind`). */
export const as = (user: string) => ({
  get: (route: Route, params: Record<string, string> = {}, url?: string) => callJson(route, { user, params, url }),
  post: (route: Route, body: Record<string, unknown>, params: Record<string, string> = {}) => callJson(route, { user, body, params }),
  patch: (route: Route, body: Record<string, unknown>, params: Record<string, string> = {}) => callJson(route, { user, method: 'PATCH', body, params }),
  put: (route: Route, body: Record<string, unknown>, params: Record<string, string> = {}) => callJson(route, { user, method: 'PUT', body, params }),
  delete: (route: Route, params: Record<string, string> = {}) => callJson(route, { user, method: 'DELETE', params }),
});

const pad = (n: number) => String(n).padStart(2, '0');
/** День относительно сегодняшнего (местного) — ГГГГ-ММ-ДД. */
export function dayFrom(offset: number) {
  const now = new Date(Date.now() + 5 * 3600000);
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
