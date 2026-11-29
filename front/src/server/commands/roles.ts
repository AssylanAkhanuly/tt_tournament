import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, eq, isNull, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { clubsClub, clubsClubadmin, tournamentsTournament, usersRole, usersUser } from '../db/schema';
import { makePassword } from '../auth/password';
import { REGIONS } from '../rating/regions';
import { ROLE_LABELS } from '../users/service';
import { CommandError, type Args, type Out } from './cli';

/* Учётка с ролью и входом по почте и паролю ✳ (перенос users/management/commands/_role_account.py и
   create_* — 29.11.2026). Экрана выдачи ролей нет, поэтому учётки с ролью заводят команды. Есть
   пользователь с такой почтой — ему выдаётся роль и, если передан, меняется пароль; нет — заводится
   (нужен пароль). Вход по паролю — временный (ТЗ §2, до Smart Bridge). */

interface RoleSpec {
  kind: string;
  /** Область роли и её поля; по умолчанию — вся система. */
  scope?: (a: Args) => { scope: string; region?: string; ageGroup?: string };
  /** Донастроить пользователя сверх роли. */
  extra?: (x: Exec, user: typeof usersUser.$inferSelect, a: Args, out: Out) => Promise<void>;
  options?: string[];
}

const AGE_GROUPS = ['cadet', 'junior', 'adult'];

export const ROLE_COMMANDS: Record<string, RoleSpec> = {
  create_gsk_chairman: { kind: 'gsk_chairman' },
  create_federation_admin: {
    kind: 'federation_admin',
    // Администратор получает и `is_staff` + `is_superuser` — как у Django (админка, staff-права в ручках).
    extra: async (x, user) => {
      if (!(user.isStaff && user.isSuperuser)) await x.update(usersUser).set({ isStaff: true, isSuperuser: true }).where(eq(usersUser.id, user.id));
    },
  },
  create_player: { kind: 'player' },
  create_referee: { kind: 'referee' },
  create_national_head_coach: { kind: 'national_head_coach' },
  create_national_consultant: { kind: 'national_consultant' },
  create_national_doctor: { kind: 'national_doctor' },
  create_national_psychologist: { kind: 'national_psychologist' },
  create_personal_coach: { kind: 'personal_coach' },
  create_national_team_coach: {
    kind: 'national_team_coach',
    options: ['age-group'],
    scope: (a) => {
      const group = a['age-group'];
      if (!group || !AGE_GROUPS.includes(group)) throw new CommandError(`--age-group: одно из ${AGE_GROUPS.join(', ')}`);
      return { scope: 'system', ageGroup: group };
    },
  },
  create_regional_head_coach: {
    kind: 'regional_head_coach',
    options: ['region'],
    scope: (a) => {
      const region = (a.region ?? '').trim();
      if (!REGIONS.includes(region)) throw new CommandError(`Регион — из списка: ${REGIONS.join(', ')}`);
      return { scope: 'region', region };
    },
  },
  create_club_admin: {
    kind: 'club_admin',
    options: ['club'],
    // Клуб — по названию; нет такого — заводится. Членство — `clubs_clubadmin`, роль — пропуск в кабинет.
    extra: async (x, user, a, out) => {
      const name = (a.club ?? '').trim();
      let [club] = await x.select().from(clubsClub).where(eq(clubsClub.name, name)).limit(1);
      const created = !club;
      if (!club) [club] = await x.insert(clubsClub).values({ id: randomUUID(), name, description: '', createdAt: new Date().toISOString(), createdById: user.id, photo: null }).returning();
      const member = await x.select({ id: clubsClubadmin.id }).from(clubsClubadmin).where(and(eq(clubsClubadmin.clubId, club.id), eq(clubsClubadmin.userId, user.id))).limit(1);
      if (!member.length) await x.insert(clubsClubadmin).values({ clubId: club.id, userId: user.id, addedAt: new Date().toISOString(), addedById: null });
      out((created ? 'Заведён клуб: ' : 'Клуб: ') + club.name);
    },
  },
};

/** Выполнить команду роли: `--email --name [--password] [--phone]` и параметры роли. */
export async function roleAccount(x: Exec, command: string, a: Args, out: Out) {
  const spec = ROLE_COMMANDS[command];
  for (const required of ['email', 'name', ...(spec.options ?? [])]) {
    if (!a[required]) throw new CommandError(`Нужен параметр --${required}`);
  }
  const scope = spec.scope ? spec.scope(a) : { scope: 'system' };
  const email = a.email!.trim().toLowerCase();
  let [user] = await x.select().from(usersUser).where(sql`lower(${usersUser.email}) = ${email}`).limit(1);
  if (!user) {
    if (!a.password) throw new CommandError('Новому пользователю нужен пароль: --password');
    // Телефон обязателен и уникален; входят по почте, поэтому без номера ставится служебная метка.
    const phone = a.phone || `${spec.kind.slice(0, 5)}-${randomUUID().replace(/-/g, '').slice(0, 8)}`;
    [user] = await x.insert(usersUser).values({
      id: randomUUID(), phone, name: a.name!, email, password: makePassword(a.password), isActive: true, isStaff: false, isSuperuser: false,
      createdAt: new Date().toISOString(), avatar: null,
    }).returning();
    out(`Заведён пользователь: ${user.name} <${email}>`);
  } else if (a.password) {
    await x.update(usersUser).set({ password: makePassword(a.password) }).where(eq(usersUser.id, user.id));
    out(`Пароль обновлён: ${user.name} <${email}>`);
  }
  const match = and(
    eq(usersRole.userId, user.id), eq(usersRole.kind, spec.kind), eq(usersRole.scope, scope.scope), isNull(usersRole.scopeId),
    ...(scope.region !== undefined ? [eq(usersRole.region, scope.region)] : []),
    ...(scope.ageGroup !== undefined ? [eq(usersRole.ageGroup, scope.ageGroup)] : []),
  );
  const exists = (await x.select({ id: usersRole.id }).from(usersRole).where(match).limit(1)).length > 0;
  if (!exists) {
    await x.insert(usersRole).values({
      id: randomUUID(), userId: user.id, kind: spec.kind, scope: scope.scope, scopeId: null, region: scope.region ?? '', ageGroup: scope.ageGroup ?? '',
      grantedById: null, createdAt: new Date().toISOString(),
    });
  }
  if (spec.extra) await spec.extra(x, user, a, out);
  out(`${exists ? 'Роль уже была' : 'Роль выдана'}: ${ROLE_LABELS[spec.kind] ?? spec.kind}`);
}

/** `grant_tournament_role --email --tournament "Название" [--kind referee]` — должность в турнире (роль с
    областью «турнир»); заменяет вставку через `manage.py shell` в засеве сквозных проверок. */
export async function grantTournamentRole(x: Exec, a: Args, out: Out) {
  for (const required of ['email', 'tournament']) if (!a[required]) throw new CommandError(`Нужен параметр --${required}`);
  const kind = a.kind ?? 'referee';
  if (!ROLE_LABELS[kind]) throw new CommandError(`Неизвестная роль: ${kind}`);
  const [user] = await x.select().from(usersUser).where(sql`lower(${usersUser.email}) = ${a.email!.trim().toLowerCase()}`).limit(1);
  if (!user) throw new CommandError(`Нет пользователя с почтой ${a.email}`);
  const [t] = await x.select().from(tournamentsTournament).where(eq(tournamentsTournament.name, a.tournament!)).limit(1);
  if (!t) throw new CommandError(`Нет турнира «${a.tournament}»`);
  const match = and(eq(usersRole.userId, user.id), eq(usersRole.kind, kind), eq(usersRole.scope, 'tournament'), eq(usersRole.scopeId, t.id));
  if ((await x.select({ id: usersRole.id }).from(usersRole).where(match).limit(1)).length) { out('Роль уже была'); return; }
  await x.insert(usersRole).values({
    id: randomUUID(), userId: user.id, kind, scope: 'tournament', scopeId: t.id, region: '', ageGroup: '', grantedById: null, createdAt: new Date().toISOString(),
  });
  out(`Роль выдана: ${ROLE_LABELS[kind]} — ${t.name}`);
}
