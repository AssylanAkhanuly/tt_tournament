import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, eq, ilike, inArray, isNull, ne, or, sql } from 'drizzle-orm';

import { actingRole, audit, type Change } from '../audit/log';
import type { User } from '../auth/session';
import type { Exec } from '../db/client';
import {
  leagueLeaguedivision as divisions, leagueLeaguetour as tours, leagueOfficial as officials, leaguePlayer as players, leagueTeam as teams, leagueTeammatch as teamMatches,
  leagueTeammember as members, leagueToursquad as tourSquads, notificationsNotification as notes, ratingRatingprofile as profiles, usersRole, usersUser as users,
} from '../db/schema';
import { localToday, nowMicro } from '../http/drf';
import { cleanRegion } from '../rating/regions';
import { getOrCreateProfile } from '../rating/services';
import { unusablePassword } from '../auth/password';
import { samePhone } from '../users/accounts';
import { allowed, sideOf, STAFF_KINDS, TEAM_COACH, TEAM_OWNER } from './access';
import { feeRequired, missing, POSITIONS, settled, type Payment, type Status } from './application';
import {
  ACCEPTED, activeRules, addMember, clip, DRAFT, LeagueError, open, recheckSquad, registrationActive, REJECTED, runsTours, seasonPlayers, squadCheck, SUBMITTED, teamContext, teamCountry, type Division, type Season, type Team, type TeamContext, type Tour,
} from './services';

/* Заявка команды ✳ (29.12.2026, LEAGUE.md «Заявка команды»): действия команды (владелец и тренер) и две проверки Лиги — взнос и
   состав. Состояния — `application.ts`, права — `rights.ts`. Каждое решение — в журнал и уведомлением владельцу. */

const text = (v: unknown, max: number) => clip(String(v ?? '').trim(), max);

/** Свежая строка команды под замком: две проверки одновременно не затирают друг друга. */
async function locked(x: Exec, c: TeamContext): Promise<TeamContext> {
  const [team] = await x.select().from(teams).where(eq(teams.id, c.team.id)).for('update');
  if (!team) throw new LeagueError('Команда не найдена.', 404);
  return { ...c, team };
}

export async function notify(x: Exec, userId: string | null, title: string, body: string) {
  if (!userId) return;
  await x.insert(notes).values({ userId, type: 'league', title, body: clip(body, 400), matchKind: '', matchId: null, tableNumber: null, tournamentId: null, isRead: false, createdAt: nowMicro() });
}

export const teamLabel = (c: TeamContext) => `${c.team.name} · ${c.division.name} · ${c.season.name}`;

export async function log(x: Exec, by: User, action: string, c: TeamContext, details: Change[] = [], subjectId: string | null = null) {
  await audit(x, {
    actor: by, role: await actingRole(x, by, [...STAFF_KINDS, 'club_admin', 'club_head', TEAM_OWNER, TEAM_COACH]), action: action as never,
    object: { type: 'league_team', id: c.team.id, label: teamLabel(c) }, details, subjectId,
  });
}

/** Человек по почте или телефону, точным совпадением: перебирать людей системы командам незачем. */
export async function byContact(x: Exec, contact: unknown) {
  const v = text(contact, 254);
  if (!v) throw new LeagueError('Укажите почту или телефон человека.');
  const [u] = await x.select().from(users).where(v.includes('@') ? sql`lower(${users.email}) = ${v.toLowerCase()}` : samePhone(v)).limit(1);
  if (!u) throw new LeagueError('Учётной записи с такой почтой или телефоном нет.', 404);
  return u;
}

// ── Сторона команды ──────────────────────────────────────────────────

async function ownerOnly(x: Exec, c: TeamContext, by: User, what: string) {
  if ((await sideOf(x, by, c.team)) !== 'owner') throw new LeagueError(`${what} — только представитель команды.`, 403);
}

function running(c: TeamContext) {
  open(c.season);
  if (!registrationActive(c.season)) throw new LeagueError('Регистрация команд сезона закрыта.');
}

export interface Roster { id: string; name: string; status: string; comment: string }

export const rosterOf = async (x: Exec, teamId: string): Promise<Roster[]> =>
  (await x.select({ id: users.id, name: users.name, status: players.status, comment: players.comment }).from(members).innerJoin(users, eq(users.id, members.userId))
    .leftJoin(players, eq(players.userId, members.userId)).where(eq(members.teamId, teamId)).orderBy(asc(members.id)))
    .map((r) => ({ ...r, status: r.status ?? 'confirmed', comment: r.comment ?? '' }));

/** Чего не хватает заявке. */
export async function gaps(x: Exec, c: TeamContext): Promise<string[]> {
  const [roster, staff] = [await rosterOf(x, c.team.id), await x.select({ id: officials.id }).from(officials).where(eq(officials.teamId, c.team.id))];
  return missing({
    players: roster.length, officials: staff.length, rejectedPlayers: roster.filter((r) => r.status === 'rejected').map((r) => r.name),
    receipt: !!c.team.receiptFile, payment: c.team.paymentStatus as Payment,
  }, await activeRules(x), feeRequired(c.division.fee));
}

/** Название, город и лига — пока черновик или возвращена. После закрытия регистрации не меняются (Положение п. 3.15). */
export async function editTeam(x: Exec, c0: TeamContext, d: Record<string, unknown>, by: User) {
  const c = await locked(x, c0);
  await ownerOnly(x, c, by, 'Меняет данные команды');
  running(c);
  if (c.team.status !== DRAFT && c.team.status !== REJECTED) throw new LeagueError('Заявка подана — данные команды не меняются.');
  const set: Partial<Team> = {};
  if ('name' in d) {
    set.name = text(d.name, 120);
    if (!set.name) throw new LeagueError('Укажите название команды.');
  }
  if ('country' in d) set.country = teamCountry(d.country);
  if ('city' in d) set.city = text(d.city, 120);
  if ('division_id' in d && d.division_id !== c.division.id) {
    const target = (await x.select().from(divisions).where(eq(divisions.seasonId, c.season.id))).find((v) => v.id === d.division_id);
    if (!target) throw new LeagueError('Такой лиги в сезоне нет.');
    if (target.gender !== c.division.gender && (await rosterOf(x, c.team.id)).length) throw new LeagueError('Розыгрыш меняется только при пустом составе.');
    set.divisionId = target.id;
  }
  await uniqueName(x, set.divisionId ?? c.division.id, set.name ?? c.team.name, c.team.id);
  if (Object.keys(set).length) await x.update(teams).set(set).where(eq(teams.id, c.team.id));
}

async function uniqueName(x: Exec, divisionId: string, name: string, except: string) {
  if ((await x.select({ id: teams.id }).from(teams).where(and(eq(teams.divisionId, divisionId), eq(teams.name, name), ne(teams.id, except))).limit(1)).length) throw new LeagueError(`Команда «${name}» в этой лиге уже есть.`);
}

/** Подать черновик или исправленную заявку. Подтверждённый взнос остаётся подтверждённым; состав проверяют заново. */
export async function submitTeam(x: Exec, c0: TeamContext, by: User) {
  const c = await locked(x, c0);
  await ownerOnly(x, c, by, 'Подаёт заявку');
  if (c.team.status !== DRAFT && c.team.status !== REJECTED) throw new LeagueError('Заявка уже подана.');
  running(c);
  const lacks = await gaps(x, c);
  if (lacks.length) throw new LeagueError(lacks.join('. ') + '.');
  await x.update(teams).set({ status: SUBMITTED, submittedAt: nowMicro(), submittedById: by.id, squadOk: false, decisionComment: '' }).where(eq(teams.id, c.team.id));
  await log(x, by, 'league_team_submitted', c);
}

/** Удалить команду можно, пока заявку ни разу не приняли: принятая — участник истории лиги. */
export async function deleteTeam(x: Exec, c0: TeamContext, by: User): Promise<string> {
  const c = await locked(x, c0);
  await ownerOnly(x, c, by, 'Удаляет команду');
  if (c.team.status !== DRAFT) throw new LeagueError('Удалить можно только черновик.');
  if (c.team.decidedAt || c.team.paymentStatus === 'confirmed') throw new LeagueError('По заявке уже есть решение — команда остаётся в истории.');
  await log(x, by, 'league_team_deleted', c);
  await x.delete(usersRole).where(and(eq(usersRole.kind, TEAM_COACH), eq(usersRole.scopeId, c.team.id)));
  await x.delete(teams).where(eq(teams.id, c.team.id));
  return c.team.receiptFile;
}

/** Чек об оплате взноса: уходит на проверку. Возвращает прежний файл. */
export async function setReceipt(x: Exec, c0: TeamContext, file: string, by: User): Promise<string> {
  const c = await locked(x, c0);
  await ownerOnly(x, c, by, 'Прикладывает чек');
  open(c.season);
  if (c.team.paymentStatus === 'confirmed') throw new LeagueError('Взнос уже подтверждён.');
  if (c.team.status === SUBMITTED && c.team.receiptFile) throw new LeagueError('Заявка подана — чек не заменить.');
  if (!registrationActive(c.season)) throw new LeagueError('Регистрация команд сезона закрыта.');
  await x.update(teams).set({ receiptFile: file, receiptAt: nowMicro(), paymentStatus: 'review', paymentReason: '' }).where(eq(teams.id, c.team.id));
  await log(x, by, 'league_receipt_uploaded', c);
  return c.team.receiptFile;
}

async function earlierTeam(x: Exec, fromId: unknown, by: User) {
  const from = typeof fromId === 'string' ? await teamContext(x, fromId) : null;
  if (!from || !(await sideOf(x, by, from.team))) throw new LeagueError('Прошлая команда не найдена.', 404);
  return from;
}

/** Игроки прошлой команды для новой заявки — кого взять можно: занятых в этом сезоне и отклонённых пропускаем. */
export async function earlierRoster(x: Exec, c: Pick<TeamContext, 'season' | 'division'>, fromId: unknown, by: User): Promise<string[]> {
  const from = await earlierTeam(x, fromId, by);
  if (from.division.gender !== c.division.gender) return [];
  const taken = new Set((await seasonPlayers(x, c.season.id)).map((p) => p.u));
  return (await rosterOf(x, from.team.id)).filter((p) => !taken.has(p.id) && p.status !== 'rejected').map((p) => p.id);
}

/** Официальные лица прошлой команды — в новую заявку. */
export async function copyOfficials(x: Exec, c: TeamContext, fromId: unknown, by: User) {
  const from = await earlierTeam(x, fromId, by);
  const staff = await x.select().from(officials).where(eq(officials.teamId, from.team.id));
  if (staff.length) await x.insert(officials).values(staff.map((o) => ({ ...o, id: randomUUID(), teamId: c.team.id, createdAt: nowMicro() })));
}

/** Игроки, выбранные при заявке ✳ (29.12.2026): кого-то взять нельзя — не заводится и команда, ошибка называет человека. */
export async function addPlayers(x: Exec, c: TeamContext, ids: unknown, by: User) {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string' || !/^[0-9a-f-]{32,36}$/i.test(id))) throw new LeagueError('Игроки — списком.');
  for (const id of new Set(ids as string[])) {
    const [u] = await x.select().from(users).where(eq(users.id, id));
    if (!u) throw new LeagueError('Игрок не найден.', 404);
    await addMember(x, c, u, by);
  }
}

export async function addOfficial(x: Exec, c: TeamContext, d: Record<string, unknown>, by: User) {
  await squadCheck(x, c, by);
  const [name, position] = [text(d.name, 150), String(d.position ?? '')];
  if (!name) throw new LeagueError('Укажите фамилию и имя.');
  if (!(position in POSITIONS)) throw new LeagueError('Выберите должность.');
  const limit = (await activeRules(x)).officialsMax;
  if ((await x.select({ id: officials.id }).from(officials).where(eq(officials.teamId, c.team.id))).length >= limit) throw new LeagueError(`Официальных лиц — не больше ${limit}.`);
  await x.insert(officials).values({ id: randomUUID(), teamId: c.team.id, name, position, phone: text(d.phone, 32) });
  await recheckSquad(x, c);
}

export async function removeOfficial(x: Exec, c: TeamContext, id: string, by: User) {
  await squadCheck(x, c, by, 'remove');
  if (!(await x.delete(officials).where(and(eq(officials.id, id), eq(officials.teamId, c.team.id))).returning({ id: officials.id })).length) throw new LeagueError('Не найдено.', 404);
}

/** Игрок, которого нет в реестре: учётка-запись без входа и карточка на проверку менеджеру реестра. Тёзка с той же датой
    рождения — это он и есть: второй записи не заводим. */
export async function addNewPlayer(x: Exec, c: TeamContext, d: Record<string, unknown>, by: User) {
  await squadCheck(x, c, by);
  const name = text(d.name, 150).replace(/\s+/g, ' ');
  const birthDate = String(d.birth_date ?? '');
  const region = cleanRegion(d.region) || text(d.region, 120);
  if (name.split(' ').length < 2) throw new LeagueError('Укажите фамилию и имя.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(Date.parse(birthDate)) || birthDate >= localToday() || birthDate < '1920-01-01') throw new LeagueError('Укажите дату рождения.');
  if (!region) throw new LeagueError('Укажите город или страну.');
  const same = await x.select({ id: users.id }).from(users).leftJoin(profiles, eq(profiles.userId, users.id)).leftJoin(players, eq(players.userId, users.id))
    .where(and(sql`lower(${users.name}) = ${name.toLowerCase()}`, or(eq(players.birthDate, birthDate), eq(profiles.birthDate, birthDate)))).limit(1);
  if (same.length) throw new LeagueError('Такой игрок уже есть — найдите его поиском.');
  const id = randomUUID();
  const [user] = await x.insert(users).values({
    id, phone: `league-${id.replace(/-/g, '').slice(0, 12)}`, name, email: null, password: unusablePassword(), isActive: true, isStaff: false, isSuperuser: false, createdAt: new Date().toISOString(), avatar: null,
  }).returning();
  await x.insert(players).values({ userId: id, birthDate, sex: c.division.gender, region, rank: text(d.rank, 40), createdById: by.id });
  await addMember(x, c, user, by);
}

// ── Тренеры с доступом ───────────────────────────────────────────────

export async function addCoach(x: Exec, c: TeamContext, contact: unknown, by: User) {
  await ownerOnly(x, c, by, 'Выдаёт доступ');
  const u = await byContact(x, contact);
  if ((await sideOf(x, u, c.team)) !== null) throw new LeagueError(`У ${u.name} уже есть доступ к команде.`);
  await x.insert(usersRole).values({ id: randomUUID(), userId: u.id, kind: TEAM_COACH, scope: 'team', scopeId: c.team.id, region: '', ageGroup: '', grantedById: by.id, createdAt: nowMicro() });
  await log(x, by, 'league_coach_added', c, [{ label: 'Тренер', before: null, after: u.name }], u.id);
  await notify(x, u.id, 'Доступ к команде', teamLabel(c));
}

export async function removeCoach(x: Exec, c: TeamContext, userId: string, by: User) {
  await ownerOnly(x, c, by, 'Отзывает доступ');
  const gone = await x.delete(usersRole).where(and(eq(usersRole.userId, userId), eq(usersRole.kind, TEAM_COACH), eq(usersRole.scopeId, c.team.id))).returning({ id: usersRole.id });
  if (!gone.length) throw new LeagueError('Не найдено.', 404);
  await log(x, by, 'league_coach_removed', c, [], userId);
}

// ── Проверки Лиги ────────────────────────────────────────────────────

/** Право на решение по заявке: своя лига и не своя команда (документ ролей: «решал бы по заявке своей команды»). */
async function judge(x: Exec, c: TeamContext, by: User, section: 'applications' | 'payments', refusal: string) {
  if (!(await allowed(x, by, section, 'edit', c.division.id))) throw new LeagueError(refusal, 403);
  if ((await sideOf(x, by, c.team)) !== null) throw new LeagueError('Заявку своей команды проверяет другой сотрудник.', 403);
  open(c.season);
  if (c.team.status === DRAFT) throw new LeagueError('Заявка ещё не подана.');
}

async function finish(x: Exec, c: TeamContext, set: Partial<Team>, by: User) {
  const next = { ...c.team, ...set };
  const status = settled({ status: next.status as Status, payment: next.paymentStatus as Payment, squadOk: next.squadOk }, feeRequired(c.division.fee));
  const [saved] = await x.update(teams).set({ ...set, status, ...(status === ACCEPTED && c.team.status !== ACCEPTED ? { decidedById: by.id, decidedAt: nowMicro() } : {}) }).where(eq(teams.id, c.team.id)).returning();
  if (status === ACCEPTED && c.team.status !== ACCEPTED) {
    await log(x, by, 'league_team_accepted', c);
    await notify(x, c.team.ownerId, 'Заявка принята', teamLabel(c));
  }
  return saved;
}

/** Проверка состава: принять или вернуть с причиной. */
export async function decideTeam(x: Exec, c0: TeamContext, decision: unknown, commentIn: unknown, by: User): Promise<Team> {
  const c = await locked(x, c0);
  await judge(x, c, by, 'applications', 'Состав проверяет менеджер по заявкам или администратор лиги.');
  const comment = text(commentIn, 1000);
  if (decision === 'accept') {
    if (c.team.squadOk) throw new LeagueError('Состав уже проверен.');
    if (c.team.status === REJECTED && c.team.paymentStatus === 'returned') throw new LeagueError('Чек возвращён — ждём новый от команды.');
    const roster = await rosterOf(x, c.team.id);
    const waiting = roster.filter((r) => r.status !== 'confirmed');
    if (waiting.length) throw new LeagueError(`Игроков проверяет менеджер реестра: ${waiting.map((r) => r.name).join(', ')}.`);
    const rules = await activeRules(x);
    if (roster.length < rules.squadMin) throw new LeagueError(`В составе — не меньше ${rules.squadMin} игроков.`);
    await log(x, by, 'league_squad_confirmed', c);
    return finish(x, c, { status: SUBMITTED, squadOk: true, squadById: by.id, squadAt: nowMicro(), decisionComment: comment }, by);
  }
  if (decision !== 'reject') throw new LeagueError('Решение — accept или reject.');
  if (!comment) throw new LeagueError('Вернуть можно только с причиной — команда должна понять, что исправить.');
  const [{ n }] = await x.select({ n: sql<number>`count(*)::int` }).from(teamMatches).where(or(eq(teamMatches.teamAId, c.team.id), eq(teamMatches.teamBId, c.team.id)));
  if (n) throw new LeagueError('Команда уже в турах — заявку не вернуть.');
  await log(x, by, 'league_team_returned', c, [{ label: 'Причина', before: null, after: comment }]);
  await notify(x, c.team.ownerId, 'Заявку вернули на исправление', `${teamLabel(c)}: ${comment}`);
  return (await x.update(teams).set({ status: REJECTED, squadOk: false, decisionComment: comment, decidedById: by.id, decidedAt: nowMicro() }).where(eq(teams.id, c.team.id)).returning())[0];
}

/** Проверка взноса: подтвердить (с суммой) или вернуть с причиной. */
export async function decidePayment(x: Exec, c0: TeamContext, d: Record<string, unknown>, by: User): Promise<Team> {
  const c = await locked(x, c0);
  await judge(x, c, by, 'payments', 'Взнос проверяет финансовый менеджер.');
  const stamp = { paymentById: by.id, paymentAt: nowMicro() };
  if (d.decision === 'accept') {
    if (c.team.paymentStatus === 'confirmed') throw new LeagueError('Взнос уже подтверждён.');
    if (!c.team.receiptFile) throw new LeagueError('Чека нет — подтверждать нечего.');
    const amount = Number(String(d.amount || c.division.fee || '').replace(',', '.').replace(/\s/g, ''));
    if (!(amount > 0) || amount >= 1e10) throw new LeagueError('Укажите сумму.');
    await log(x, by, 'league_payment_confirmed', c, [{ label: 'Сумма', before: null, after: amount.toFixed(2) }]);
    return finish(x, c, { ...stamp, paymentStatus: 'confirmed', paymentAmount: amount.toFixed(2), paymentReason: '' }, by);
  }
  if (d.decision !== 'reject') throw new LeagueError('Решение — accept или reject.');
  const reason = text(d.comment, 500);
  if (!reason) throw new LeagueError('Вернуть можно только с причиной.');
  if (c.team.status === ACCEPTED) throw new LeagueError('Заявка принята — взнос не вернуть.');
  await log(x, by, 'league_payment_returned', c, [{ label: 'Причина', before: null, after: reason }]);
  await notify(x, c.team.ownerId, 'Чек вернули', `${teamLabel(c)}: ${reason}`);
  return (await x.update(teams).set({ ...stamp, paymentStatus: 'returned', paymentAmount: null, paymentReason: reason, status: REJECTED }).where(eq(teams.id, c.team.id)).returning())[0];
}

/** Перевести команду в другую лигу того же розыгрыша — пока её нет в турах. */
export async function moveTeam(x: Exec, c0: TeamContext, divisionId: unknown, by: User) {
  const c = await locked(x, c0);
  if (!(await allowed(x, by, 'move', 'edit', null))) throw new LeagueError('Переводит команду администратор ЕЛНТ.', 403);
  open(c.season);
  const target: Division | undefined = (await x.select().from(divisions).where(eq(divisions.seasonId, c.season.id))).find((v) => v.id === divisionId);
  if (!target || target.gender !== c.division.gender) throw new LeagueError('Выберите лигу того же розыгрыша.');
  if (target.id === c.division.id) return;
  if ((await x.select({ id: teamMatches.id }).from(teamMatches).where(or(eq(teamMatches.teamAId, c.team.id), eq(teamMatches.teamBId, c.team.id))).limit(1)).length) throw new LeagueError('Команда уже в турах — лигу не сменить.');
  await uniqueName(x, target.id, c.team.name, c.team.id);
  await x.update(teams).set({ divisionId: target.id }).where(eq(teams.id, c.team.id));
  await log(x, by, 'league_team_moved', c, [{ label: 'Лига', before: c.division.name, after: target.name }]);
  await notify(x, c.team.ownerId, 'Команду перевели в другую лигу', `${c.team.name}: ${target.name}`);
}

// ── Реестр: проверка новых игроков ───────────────────────────────────

/** Решение менеджера реестра: подтвердить (заводится рейтинговая карточка), заменить на уже существующего, отклонить. */
export async function decidePlayer(x: Exec, userId: string, d: Record<string, unknown>, by: User) {
  if (!(await allowed(x, by, 'registry', 'edit', null))) throw new LeagueError('Игроков проверяет менеджер реестра.', 403);
  const [card] = await x.select().from(players).where(eq(players.userId, userId)).for('update');
  const [user] = await x.select().from(users).where(eq(users.id, userId));
  if (!card || !user) throw new LeagueError('Игрок не найден.', 404);
  if (card.status === 'confirmed') throw new LeagueError('Игрок уже подтверждён.');
  const stamp = { decidedById: by.id, decidedAt: nowMicro() };
  const record = (action: string, details: Change[], subject: string | null = userId) =>
    actingRole(x, by, STAFF_KINDS).then((role) => audit(x, { actor: by, role, action: action as never, object: { type: 'league_player', id: userId, label: user.name }, subjectId: subject, details }));
  if (d.decision === 'confirm') {
    await x.update(players).set({ ...stamp, status: 'confirmed', comment: '' }).where(eq(players.userId, userId));
    await getOrCreateProfile(x, userId, { sex: card.sex, birthDate: card.birthDate, birthYear: Number(card.birthDate.slice(0, 4)), region: card.region });
    return record('league_player_confirmed', []);
  }
  if (d.decision === 'reject') {
    const comment = text(d.comment, 500);
    if (!comment) throw new LeagueError('Укажите причину.');
    await x.update(players).set({ ...stamp, status: 'rejected', comment }).where(eq(players.userId, userId));
    await notify(x, card.createdById, 'Игрок отклонён', `${user.name}: ${comment}`);
    return record('league_player_rejected', [{ label: 'Причина', before: null, after: comment }]);
  }
  if (d.decision !== 'replace') throw new LeagueError('Неизвестное решение.');
  const target = String(d.with ?? '');
  const [real] = /^[0-9a-f-]{36}$/i.test(target) && target !== userId ? await x.select({ u: users }).from(users).innerJoin(profiles, eq(profiles.userId, users.id)).where(eq(users.id, target)) : [];
  if (!real) throw new LeagueError('Выберите игрока из реестра.');
  const rows = await x.select({ team: members.teamId, season: divisions.seasonId }).from(members).innerJoin(teams, eq(teams.id, members.teamId)).innerJoin(divisions, eq(divisions.id, teams.divisionId)).where(eq(members.userId, userId));
  for (const r of rows) {
    const other = (await seasonPlayers(x, r.season)).find((p) => p.u === target);
    if (other) throw new LeagueError(`${real.u.name} уже в составе команды «${other.team}» этого сезона.`);
  }
  await x.update(members).set({ userId: target }).where(eq(members.userId, userId));
  // Запись завела команда для этой заявки, входа у неё нет — вместе с карточкой она и уходит. Журнал остаётся.
  await record('league_player_replaced', [{ label: 'Игрок', before: user.name, after: real.u.name }], target);
  await x.delete(users).where(eq(users.id, userId));
}

/** Игроки, которых завели команды: ждущие первыми; `similar` — кто похож в реестре (та же фамилия и год рождения или те же ФИО). */
export async function registry(x: Exec, personal: boolean, scope: string[] | null) {
  const rows = await x.select({ p: players, name: users.name, team: teams.name, teamId: teams.id, division: divisions.name, divisionId: divisions.id }).from(players).innerJoin(users, eq(users.id, players.userId))
    .leftJoin(members, eq(members.userId, players.userId)).leftJoin(teams, eq(teams.id, members.teamId)).leftJoin(divisions, eq(divisions.id, teams.divisionId))
    .orderBy(sql`(${players.status} = 'pending') desc`, asc(users.name));
  const seen = new Set<string>();
  const list = rows.filter((r) => (!scope || (r.divisionId && scope.includes(r.divisionId))) && !seen.has(r.p.userId) && seen.add(r.p.userId));
  const surnames = [...new Set(list.filter((r) => r.p.status !== 'confirmed').map((r) => r.name.split(' ')[0].toLowerCase()))];
  const near = surnames.length ? await x.select({ id: users.id, name: users.name, birthDate: profiles.birthDate, year: profiles.birthYear, region: profiles.region }).from(profiles).innerJoin(users, eq(users.id, profiles.userId))
    .where(inArray(sql`split_part(lower(${users.name}), ' ', 1)`, surnames)) : [];
  return list.map(({ p, name, team, teamId, division }) => ({
    id: p.userId, name, birth_date: personal ? p.birthDate : null, region: p.region, rank: p.rank, status: p.status, comment: p.comment, team: team ?? '', team_id: teamId, division: division ?? '',
    similar: p.status === 'confirmed' ? [] : near.filter((n) => n.id !== p.userId && n.name.split(' ')[0].toLowerCase() === name.split(' ')[0].toLowerCase()
      && (n.name.split(' ')[1]?.toLowerCase() === name.split(' ')[1]?.toLowerCase() || n.year === Number(p.birthDate.slice(0, 4)))).slice(0, 5)
      .map((n) => ({ id: n.id, name: n.name, birth_date: personal ? n.birthDate ?? (n.year ? String(n.year) : null) : null, region: n.region })),
  }));
}

export async function searchRegistry(x: Exec, q: string) {
  const v = q.trim();
  if (v.length < 2) return [];
  return (await x.select({ id: users.id, name: users.name, birthDate: profiles.birthDate, year: profiles.birthYear, region: profiles.region }).from(profiles).innerJoin(users, eq(users.id, profiles.userId))
    .where(and(isNull(profiles.removedAt), ilike(users.name, `%${v.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`))).orderBy(asc(users.name)).limit(20))
    .map((n) => ({ id: n.id, name: n.name, birth_date: n.birthDate ?? (n.year ? String(n.year) : null), region: n.region }));
}

/** Взнос лиги за сезон: пусто — не задан, 0 — без взноса. */
export async function setFee(x: Exec, d: Division, season: Season, value: unknown, by: User): Promise<Division> {
  if (!(await runsTours(x, by))) throw new LeagueError('Взнос лиги задаёт администратор Лиги или менеджер турниров.', 403);
  open(season);
  const raw = String(value ?? '').replace(',', '.').replace(/\s/g, '');
  const fee = raw === '' ? null : Number(raw);
  if (fee !== null && !(fee >= 0 && fee < 1e10)) throw new LeagueError('Взнос — числом.');
  const [saved] = await x.update(divisions).set({ fee: fee === null ? null : fee.toFixed(2) }).where(eq(divisions.id, d.id)).returning();
  if (saved.fee !== d.fee) {
    await audit(x, { actor: by, role: await actingRole(x, by, STAFF_KINDS), action: 'league_fee_set', object: { type: 'league_division', id: d.id, label: `${d.name} · ${season.name}` }, details: [{ label: 'Взнос', before: d.fee, after: saved.fee }] });
  }
  return saved;
}

// ── Состав на тур ────────────────────────────────────────────────────

/** Почему отметки на тур менять нельзя; null — можно. Команда — до дня тура, Лига — пока протокол открыт. */
export async function tourSquadRefusal(x: Exec, c: TeamContext, tour: Tour, user: User): Promise<string | null> {
  if (c.season.closed || tour.finalizedAt || tour.protocolClosedAt) return 'Тур завершён.';
  if (c.team.status !== ACCEPTED) return 'Заявка ещё не принята.';
  if (await allowed(x, user, 'applications', 'edit', c.division.id)) return null;
  if (!(await sideOf(x, user, c.team))) return 'Отмечает игроков представитель или тренер команды.';
  return tour.startsOn && tour.startsOn <= localToday() ? 'Состав на тур подают до дня тура.' : null;
}

export async function setTourSquad(x: Exec, c: TeamContext, tourId: string, ids: unknown, by: User) {
  const [tour] = await x.select().from(tours).where(and(eq(tours.id, tourId), eq(tours.divisionId, c.division.id)));
  if (!tour) throw new LeagueError('Тур не найден.', 404);
  const refusal = await tourSquadRefusal(x, c, tour, by);
  if (refusal) throw new LeagueError(refusal);
  const picked = [...new Set((Array.isArray(ids) ? ids : []).map(String))];
  const rules = await activeRules(x);
  if (picked.length < rules.tourMin || picked.length > rules.tourMax) throw new LeagueError(`На тур — от ${rules.tourMin} до ${rules.tourMax} игроков.`);
  const roster = await rosterOf(x, c.team.id);
  const chosen = roster.filter((r) => picked.includes(r.id));
  if (chosen.length !== picked.length) throw new LeagueError('На тур отмечают только игроков состава.');
  const unknown = chosen.filter((r) => r.status !== 'confirmed');
  if (unknown.length) throw new LeagueError(`Игроков ещё не проверили: ${unknown.map((r) => r.name).join(', ')}.`);
  await x.delete(tourSquads).where(and(eq(tourSquads.tourId, tour.id), eq(tourSquads.teamId, c.team.id)));
  await x.insert(tourSquads).values(picked.map((userId) => ({ tourId: tour.id, teamId: c.team.id, userId })));
  await log(x, by, 'league_tour_squad_set', c, [{ label: `Тур ${tour.number}`, before: null, after: chosen.map((r) => r.name).join(', ') }]);
}

/** Туры команды с отметками. */
export async function tourSquadsOf(x: Exec, c: TeamContext, user: User) {
  const list = await x.select().from(tours).where(eq(tours.divisionId, c.division.id)).orderBy(asc(tours.number));
  const marks = list.length ? await x.select().from(tourSquads).where(and(eq(tourSquads.teamId, c.team.id), inArray(tourSquads.tourId, list.map((t) => t.id)))) : [];
  const out = [];
  for (const t of list) {
    out.push({
      id: t.id, number: t.number, city: t.city, starts_on: t.startsOn, player_ids: marks.filter((m) => m.tourId === t.id).map((m) => m.userId),
      can_edit: (await tourSquadRefusal(x, c, t, user)) === null,
    });
  }
  return out;
}
