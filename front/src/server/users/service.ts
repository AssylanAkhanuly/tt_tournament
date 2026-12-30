import 'server-only';

import { asc, eq, inArray } from 'drizzle-orm';

import { db } from '../db/client';
import { clubsClubadmin, playerRegistration, ratingRatingprofile, tournamentsTournament, usersRole, usersUser } from '../db/schema';
import { fileUrl } from '../files/storage';
import type { User } from '../auth/session';

/* Учётки ✳ (29.11.2026, перенос back/users — MIGRATION.md): ответ `UserSerializer` и профиль человека. */

export const ROLE_LABELS: Record<string, string> = {
  gsk_chairman: 'Председатель Главной судейской коллегии',
  federation_admin: 'Администратор федерации',
  player: 'Спортсмен',
  referee: 'Судья',
  chief_referee: 'Главный судья соревнований',
  deputy_chief_referee: 'Заместитель главного судьи',
  chief_secretary: 'Главный секретарь соревнований',
  competition_doctor: 'Врач соревнований',
  regional_head_coach: 'Старший тренер региона',
  region_representative: 'Тренер-представитель',
  national_head_coach: 'Главный тренер национальной команды',
  national_doctor: 'Врач сборной',
  national_consultant: 'Тренер-консультант',
  national_team_coach: 'Тренер сборной',
  national_psychologist: 'Психолог сборной',
  personal_coach: 'Личный тренер',
  club_admin: 'Администратор клуба',
  // Кабинеты ролей 3–4, 15, 23–25 ✳ (30.11.2026, ROLES.md; flows/03-04, 15, 23–25).
  sports_manager: 'Менеджер по спортивной работе',
  competitions_manager: 'Менеджер по организации соревнований',
  regional_referee_chair: 'Председатель судейской коллегии региона',
  club_head: 'Руководитель клуба',
  club_coach: 'Тренер клуба',
  club_head_coach: 'Главный тренер клуба',
  lawyer: 'Юрист',
  economist: 'Экономист / бухгалтер',
  // Проверяет регистрации спортсменов ✳ (20.12.2026, роль 26; registration/service.ts).
  technician: 'Технический специалист',
  // Ведёт контент сайта ✳ (28.12.2026, роль 27; users/admin.ts `SITE_ROLES`).
  technical_admin: 'Технический админ',
  // Роли Лиги ✳ (29.12.2026, документ ЕЛНТ; права — league/rights.ts).
  league_admin: 'Администратор ЕЛНТ',
  league_division_admin: 'Администратор лиги',
  league_applications: 'Менеджер по заявкам',
  league_registry: 'Менеджер реестра',
  league_finance: 'Финансовый менеджер ЕЛНТ',
  league_tours: 'Менеджер турниров ЕЛНТ',
  league_judge: 'Главный судья ЕЛНТ',
  league_support: 'Оператор поддержки ЕЛНТ',
  league_observer: 'Наблюдатель ЕЛНТ',
  team_owner: 'Представитель команды',
  team_coach: 'Тренер команды',
};

export const roleLabel = (kind: string) => ROLE_LABELS[kind] ?? kind;

export async function rolesOf(userIds: string[]) {
  if (!userIds.length) return new Map<string, (typeof usersRole.$inferSelect)[]>();
  const rows = await db().select().from(usersRole).where(inArray(usersRole.userId, userIds))
    .orderBy(asc(usersRole.createdAt), asc(usersRole.id));
  const by = new Map<string, (typeof usersRole.$inferSelect)[]>();
  for (const r of rows) by.set(r.userId, [...(by.get(r.userId) ?? []), r]);
  return by;
}

/** `UserSerializer` для нескольких учёток разом — четыре запроса на всех, а не по три на каждого. */
export async function serializeUsers(users: User[], request?: Request) {
  const ids = users.map((u) => u.id);
  if (!ids.length) return [];
  const [roles, profiles, clubs, registrations] = await Promise.all([
    rolesOf(ids),
    db().select({ userId: ratingRatingprofile.userId, value: ratingRatingprofile.value }).from(ratingRatingprofile)
      .where(inArray(ratingRatingprofile.userId, ids)),
    db().select({ userId: clubsClubadmin.userId, clubId: clubsClubadmin.clubId }).from(clubsClubadmin)
      .where(inArray(clubsClubadmin.userId, ids)).orderBy(asc(clubsClubadmin.id)),
    db().select({ userId: playerRegistration.userId, status: playerRegistration.status }).from(playerRegistration)
      .where(inArray(playerRegistration.userId, ids)),
  ]);
  // Роль турнира стоит на главной строке, а страницы — у каждого разряда ✳ (30.12.2026): в ответе она есть на каждый.
  const scopes = [...new Set([...roles.values()].flat().filter((r) => r.scope === 'tournament' && r.scopeId).map((r) => r.scopeId!))];
  const events = new Map<string, string[]>();
  if (scopes.length) {
    const rows = await db().select({ id: tournamentsTournament.id, main: tournamentsTournament.eventId }).from(tournamentsTournament).where(inArray(tournamentsTournament.eventId, scopes));
    for (const r of rows) events.set(r.main!, [...(events.get(r.main!) ?? []), r.id]);
  }
  const rating = new Map(profiles.map((p) => [p.userId, p.value]));
  const registration = new Map(registrations.map((r) => [r.userId, r.status]));
  return users.map((u) => ({
    id: u.id,
    phone: u.phone,
    name: u.name,
    email: u.email,
    rating: rating.get(u.id) ?? null,
    is_staff: u.isStaff,
    // `region` ✳ (09.12.2026) — у ролей с областью «регион» (старший тренер, председатель коллегии): кабинет открывает свой регион.
    roles: (roles.get(u.id) ?? []).flatMap((r) => [r, ...(events.get(r.scopeId ?? '') ?? []).map((scopeId) => ({ ...r, scopeId }))]).map((r) => ({ kind: r.kind, label: roleLabel(r.kind), scope: r.scope, scope_id: r.scopeId, region: r.region })),
    club_ids_admin: clubs.filter((c) => c.userId === u.id).map((c) => String(c.clubId)),
    avatar: fileUrl(u.avatar, request),
    // Состояние регистрации спортсмена ✳ (20.12.2026): `pending` | `changes` | `confirmed`; заведён иначе — `null`.
    registration: registration.get(u.id) ?? null,
  }));
}

export const serializeUser = async (user: User, request?: Request) => (await serializeUsers([user], request))[0];

export async function userById(id: string): Promise<User | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const [u] = await db().select().from(usersUser).where(eq(usersUser.id, id));
  return u ?? null;
}

/** Профиль человека (`PersonView`): телефон — только настоящий номер, служебные метки учёток по почте
 *  («feder-1a2b…») номером не являются. */
export async function person(user: User) {
  const roles = (await rolesOf([user.id])).get(user.id) ?? [];
  const ids = roles.filter((r) => r.scope === 'tournament' && r.scopeId).map((r) => r.scopeId!);
  const names = new Map(
    ids.length
      ? (await db().select({ id: tournamentsTournament.id, name: tournamentsTournament.name }).from(tournamentsTournament)
          .where(inArray(tournamentsTournament.id, ids))).map((t) => [t.id, t.name])
      : [],
  );
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: /^\+?\d/.test(user.phone) ? user.phone : null,
    roles: roles.map((r) => ({
      kind: r.kind,
      label: roleLabel(r.kind),
      scope: r.scope,
      tournament: r.scope === 'tournament' ? { id: r.scopeId, name: names.get(r.scopeId!) ?? '' } : null,
    })),
  };
}
