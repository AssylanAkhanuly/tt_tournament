import 'server-only';

import { and, count, desc, eq, gte, ilike, inArray, or, type SQL } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { auditEntry, usersRole } from '../db/schema';
import type { User } from '../auth/session';
import { roleLabel } from '../users/service';

/* Журнал действий ✳ (30.11.2026, flows/01 Э1.7, ТЗ §12; ACCESS.md «Журнал»). Система именная: важное
   действие оставляет строку — кто, под какой ролью, что сделал и над чем, «было → стало». Пишет сервер в
   той же транзакции, что и само действие: не записалось действие — нет и строки, и наоборот. Строки не
   правятся и не удаляются (триггер в миграции 0004). */

/** Разделы отбора «Тип» на экране журнала. Взносов и результатов матчей пока нет — нет и разделов.
 *  ✳ 30.11.2026: `site` — новости сайта (SITE.md); `referees` — решения по документам судей (REFEREES.md); `documents` —
 *  шаблоны документов юриста (ACCESS.md). */
export const CATEGORIES = ['roles', 'accounts', 'tournaments', 'rating', 'site', 'referees', 'documents', 'fees'] as const;
export type AuditCategory = (typeof CATEGORIES)[number];

/** Действие → подпись в журнале и раздел. Новое действие — строка здесь и вызов `audit` в его ручке. */
export const ACTIONS: Record<string, { label: string; category: AuditCategory }> = {
  role_granted: { label: 'Выдал роль', category: 'roles' },
  role_revoked: { label: 'Отозвал роль', category: 'roles' },
  // Руководитель клуба допускает тренера к командам ✳ (30.11.2026, flows/23 Э23.2; organization/routes.ts).
  coach_teams_changed: { label: 'Изменил команды тренера', category: 'roles' },
  // Шаблоны документов юриста ✳ (30.11.2026, flows/25 Э25.4; legal/templates.ts).
  template_uploaded: { label: 'Загрузил шаблон документа', category: 'documents' },
  account_deactivated: { label: 'Выключил учётную запись', category: 'accounts' },
  account_activated: { label: 'Включил учётную запись', category: 'accounts' },
  invitation_created: { label: 'Пригласил', category: 'accounts' },
  invitation_revoked: { label: 'Отозвал приглашение', category: 'accounts' },
  invitation_accepted: { label: 'Принял приглашение', category: 'accounts' },
  invitation_declined: { label: 'Отказался от приглашения', category: 'accounts' },
  registered: { label: 'Зарегистрировался', category: 'accounts' },
  // Проверка регистрации спортсмена ✳ (20.12.2026, registration/service.ts).
  registration_confirmed: { label: 'Подтвердил регистрацию', category: 'accounts' },
  registration_returned: { label: 'Вернул регистрацию на исправление', category: 'accounts' },
  registration_resubmitted: { label: 'Исправил данные регистрации', category: 'accounts' },
  // Свои данные ✳ (30.11.2026, users/profile.ts): контакты — логин и связь, фото — лицо человека в системе.
  contacts_changed: { label: 'Изменил контакты', category: 'accounts' },
  avatar_changed: { label: 'Сменил фото', category: 'accounts' },
  figure_changed: { label: 'Сменил фигуру', category: 'accounts' },
  tournament_created: { label: 'Завёл турнир', category: 'tournaments' },
  tournament_updated: { label: 'Изменил сведения турнира', category: 'tournaments' },
  tournament_published: { label: 'Опубликовал турнир', category: 'tournaments' },
  tournament_deleted: { label: 'Удалил турнир', category: 'tournaments' },
  tournament_cancelled: { label: 'Отменил турнир', category: 'tournaments' },
  tournament_postponed: { label: 'Перенёс турнир', category: 'tournaments' },
  // Жеребьёвка групп ✳ (30.12.2026, ENGINE.md «Жеребьёвка групп»; tournaments/draw.ts).
  group_draw_started: { label: 'Начал жеребьёвку', category: 'tournaments' },
  group_drawn: { label: 'Жеребьёвка', category: 'tournaments' },
  schedule_swapped: { label: 'Заменил в расписании', category: 'tournaments' },
  group_draw_dropped: { label: 'Отменил жеребьёвку', category: 'tournaments' },
  rating_corrected: { label: 'Исправил рейтинг', category: 'rating' },
  // Экраны председателя ГСК ✳ (30.11.2026, RATING.md 3.6.1, 3.10, 10).
  athlete_updated: { label: 'Изменил личные данные спортсмена', category: 'rating' },
  rating_list_imported: { label: 'Загрузил рейтинг-лист', category: 'rating' },
  age_categories_updated: { label: 'Изменил возрастные категории турнира', category: 'tournaments' },
  // Документы к заявке ✳ (09.12.2026, ADMISSION.md).
  application_document_uploaded: { label: 'Приложил документ к заявке', category: 'tournaments' },
  news_published: { label: 'Опубликовал новость', category: 'site' },
  news_unpublished: { label: 'Снял новость с публикации', category: 'site' },
  news_deleted: { label: 'Удалил новость', category: 'site' },
  news_comment_deleted: { label: 'Удалил комментарий к новости', category: 'site' },
  // Документы и галерея сайта ✳ (03.12.2026, SITE.md «Документы и галерея»; site/documents.ts, site/gallery.ts).
  document_published: { label: 'Опубликовал документ', category: 'site' },
  document_unpublished: { label: 'Снял документ с публикации', category: 'site' },
  document_replaced: { label: 'Заменил файл документа', category: 'site' },
  document_deleted: { label: 'Удалил документ', category: 'site' },
  album_published: { label: 'Опубликовал альбом', category: 'site' },
  album_unpublished: { label: 'Снял альбом с публикации', category: 'site' },
  album_deleted: { label: 'Удалил альбом', category: 'site' },
  video_published: { label: 'Опубликовал видео', category: 'site' },
  video_unpublished: { label: 'Снял видео с публикации', category: 'site' },
  video_deleted: { label: 'Удалил видео', category: 'site' },
  // Руководство, партнёры, баннер, контакты сайта ✳ (03.12.2026, SITE.md; server/site/collection.ts, settings.ts).
  leader_published: { label: 'Опубликовал карточку руководства', category: 'site' },
  leader_unpublished: { label: 'Снял карточку руководства с публикации', category: 'site' },
  leader_deleted: { label: 'Удалил карточку руководства', category: 'site' },
  coach_published: { label: 'Опубликовал карточку тренера', category: 'site' },
  coach_unpublished: { label: 'Снял карточку тренера с публикации', category: 'site' },
  coach_deleted: { label: 'Удалил карточку тренера', category: 'site' },
  partner_published: { label: 'Опубликовал партнёра', category: 'site' },
  partner_unpublished: { label: 'Снял партнёра с публикации', category: 'site' },
  partner_deleted: { label: 'Удалил партнёра', category: 'site' },
  banner_published: { label: 'Опубликовал баннер', category: 'site' },
  banner_unpublished: { label: 'Снял баннер с публикации', category: 'site' },
  banner_deleted: { label: 'Удалил баннер', category: 'site' },
  site_contacts_changed: { label: 'Изменил контакты сайта', category: 'site' },
  // Евразийская лига ✳ (30.11.2026, LEAGUE.md «Итоги сезона», «Протокол тура»).
  league_season_closed: { label: 'Закрыл сезон Лиги', category: 'tournaments' },
  league_season_reopened: { label: 'Вернул сезон Лиги', category: 'tournaments' },
  league_tour_chief_set: { label: 'Назначил главного судью тура Лиги', category: 'tournaments' },
  league_tour_protocol_closed: { label: 'Закрыл протокол тура Лиги', category: 'tournaments' },
  // Заявка команды, реестр и передача ✳ (29.12.2026, LEAGUE.md «Заявка команды», «Роли Лиги»; league/teams.ts, office.ts).
  league_team_submitted: { label: 'Подал заявку команды', category: 'tournaments' },
  league_team_deleted: { label: 'Удалил черновик команды', category: 'tournaments' },
  league_team_accepted: { label: 'Принял заявку команды', category: 'tournaments' },
  league_team_returned: { label: 'Вернул заявку команды', category: 'tournaments' },
  league_squad_confirmed: { label: 'Проверил состав команды', category: 'tournaments' },
  league_team_moved: { label: 'Перевёл команду в другую лигу', category: 'tournaments' },
  league_team_transferred: { label: 'Передал команду', category: 'tournaments' },
  league_transfer_requested: { label: 'Попросил передать команду', category: 'tournaments' },
  league_transfer_declined: { label: 'Отказал в передаче команды', category: 'tournaments' },
  league_tour_squad_set: { label: 'Отметил игроков на тур', category: 'tournaments' },
  league_fee_set: { label: 'Изменил взнос лиги', category: 'fees' },
  league_receipt_uploaded: { label: 'Приложил чек команды', category: 'fees' },
  league_payment_confirmed: { label: 'Подтвердил взнос команды', category: 'fees' },
  league_payment_returned: { label: 'Вернул чек команды', category: 'fees' },
  league_coach_added: { label: 'Дал тренеру доступ к команде', category: 'roles' },
  league_coach_removed: { label: 'Отозвал доступ тренера к команде', category: 'roles' },
  league_player_confirmed: { label: 'Подтвердил игрока Лиги', category: 'accounts' },
  league_player_replaced: { label: 'Заменил дубль игрока Лиги', category: 'accounts' },
  league_player_rejected: { label: 'Отклонил игрока Лиги', category: 'accounts' },
  // Документы судей ✳ (30.11.2026, REFEREES.md «Документы», flows/05 Э5.6).
  referee_document_accepted: { label: 'Принял документ судьи', category: 'referees' },
  referee_document_rejected: { label: 'Отклонил документ судьи', category: 'referees' },
  // Аттестация судей ✳ (08.12.2026, REFEREES.md «Аттестация»).
  attestation_settings_changed: { label: 'Изменил настройки аттестации', category: 'referees' },
  attestation_attempt_granted: { label: 'Добавил попытку аттестации', category: 'referees' },
  // Взносы ✳ (08.12.2026, роль 2, FEES.md).
  fee_kind_saved: { label: 'Изменил сумму взноса', category: 'fees' },
  fee_receipt_uploaded: { label: 'Приложил квитанцию', category: 'fees' },
  fee_receipt_confirmed: { label: 'Подтвердил квитанцию', category: 'fees' },
  fee_receipt_rejected: { label: 'Отказал по оплате', category: 'fees' },
  fee_marked_paid: { label: 'Отметил оплату вручную', category: 'fees' },
  // Календарь сайта ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные»; site/events.ts).
  site_event_created: { label: 'Завёл событие календаря сайта', category: 'site' },
  site_event_updated: { label: 'Изменил событие календаря сайта', category: 'site' },
  site_event_published: { label: 'Опубликовал событие календаря сайта', category: 'site' },
  site_event_unpublished: { label: 'Снял событие календаря сайта', category: 'site' },
  site_event_deleted: { label: 'Удалил событие календаря сайта', category: 'site' },
  site_tournament_category_set: { label: 'Сменил категорию турнира на сайте', category: 'site' },
};

/** «Было → стало» одного поля; `null` — не было (выдача) или не стало (отзыв). */
export type Change = { label: string; before: string | null; after: string | null };

export type AuditInput = {
  /** Кто действовал; без учётки (приглашённый до входа) — `id: null` и имя из приглашения. */
  actor: { id: string | null; name: string } | null;
  /** Роль, под которой действовал (`Role.kind`), или `staff` — служебная учётка без роли. */
  role: string;
  action: keyof typeof ACTIONS;
  object?: { type: string; id: string; label: string };
  /** Человек, которого касается действие, — для «Действий по человеку». */
  subjectId?: string | null;
  details?: Change[];
};

/** Записать действие. Вызывается внутри транзакции действия. */
export async function audit(x: Exec, e: AuditInput) {
  const meta = ACTIONS[e.action];
  if (!meta) throw new Error('audit: неизвестное действие ' + e.action);
  await x.insert(auditEntry).values({
    actorId: e.actor?.id ?? null,
    actorName: e.actor?.name ?? '',
    actorRole: e.role,
    action: e.action,
    category: meta.category,
    objectType: e.object?.type ?? '',
    objectId: e.object?.id ?? '',
    objectLabel: (e.object?.label ?? '').slice(0, 300),
    subjectId: e.subjectId ?? null,
    details: e.details ?? [],
  });
}

/** Под какой ролью человек действовал: первая из подходящих ролей, что у него есть. Сервер не знает,
 *  из какого кабинета пришёл запрос, поэтому роль — та, что дала право на действие, по старшинству
 *  `kinds`. Служебная учётка без такой роли — `staff`. */
export async function actingRole(x: Exec, user: Pick<User, 'id' | 'isStaff'>, kinds: string[]): Promise<string> {
  const held = new Set((await x.select({ kind: usersRole.kind }).from(usersRole).where(and(eq(usersRole.userId, user.id), inArray(usersRole.kind, kinds)))).map((r) => r.kind));
  return kinds.find((k) => held.has(k)) ?? (user.isStaff ? 'staff' : '');
}

export const actorRoleLabel = (role: string) => (role === 'staff' ? 'Служебная учётка' : role ? roleLabel(role) : '');

/** Период отбора: 7 и 30 дней от сегодня; сезон — с 1 января текущего года (сезон = календарный год,
 *  как обнуление баллов рейтинга, TZ.md §7; значение наше). */
export type Period = '7' | '30' | 'season';

export function periodStart(period: Period | undefined, now = new Date()): Date | null {
  if (period === '7' || period === '30') return new Date(now.getTime() - Number(period) * 24 * 3600 * 1000);
  if (period === 'season') return new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  return null;
}

export type AuditQuery = {
  category?: string;
  period?: Period;
  /** Касается этого человека: он автор или над ним действовали. */
  person?: string;
  q?: string;
  page: number;
  pageSize: number;
  now?: Date;
};

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;

/** Страница журнала, новые сверху, и сколько всего под отбором. */
export async function listAudit(x: Exec, query: AuditQuery) {
  const where: SQL[] = [];
  if (query.category && (CATEGORIES as readonly string[]).includes(query.category)) where.push(eq(auditEntry.category, query.category));
  const since = periodStart(query.period, query.now);
  if (since) where.push(gte(auditEntry.createdAt, since.toISOString()));
  if (query.person) where.push(or(eq(auditEntry.subjectId, query.person), eq(auditEntry.actorId, query.person))!);
  const q = (query.q ?? '').trim();
  if (q) where.push(or(ilike(auditEntry.actorName, like(q)), ilike(auditEntry.objectLabel, like(q)))!);
  const cond = where.length ? and(...where) : undefined;
  const [{ n }] = await x.select({ n: count() }).from(auditEntry).where(cond);
  const rows = await x.select().from(auditEntry).where(cond).orderBy(desc(auditEntry.createdAt), desc(auditEntry.id))
    .limit(query.pageSize).offset((query.page - 1) * query.pageSize);
  return { count: n, results: rows.map(wire) };
}

const wire = (r: typeof auditEntry.$inferSelect) => ({
  id: r.id,
  at: new Date(r.createdAt).toISOString(),
  actor: { id: r.actorId, name: r.actorName, role: r.actorRole, role_label: actorRoleLabel(r.actorRole) },
  action: r.action,
  action_label: ACTIONS[r.action]?.label ?? r.action,
  category: r.category,
  object: r.objectType ? { type: r.objectType, id: r.objectId, label: r.objectLabel } : null,
  subject_id: r.subjectId,
  details: (r.details as Change[]) ?? [],
});
