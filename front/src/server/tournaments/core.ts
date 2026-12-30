import 'server-only';

import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import {
  clubsClub, clubsClubadmin, clubsClubtable, tournamentsMatch, tournamentsTournament as tournaments,
  tournamentsTournamentgroup, tournamentsTournamenttable, tournamentsTournamenttemplate as templates,
  usersRole,
} from '../db/schema';
import { hasRole, notAuthenticated, withLogin, withUser, type User } from '../auth/session';
import { bool, choice, date, datetime, fields, int, nullable, present, text, uuid, decimal } from '../http/fields';
import { isoDateTime, isUuid, json, localDateOf, noContent, notFound, readData, type FieldErrors } from '../http/drf';
import { AdmissionError, cleanKinds, defaultKinds, findTemplate, LOCKED, locked, REGISTRY, seeded, type Tournament } from './admission';
import { familyOf, isMain, kindOf, mainId, peopleCount, SHARED, SHARED_BY_DISCIPLINE, shareWith, siblingsOf, wholeStatus } from './events';
import { eventKey, eventLabel, eventOrder, eventsError, type EventKind } from '@/shared/lib/events';
import { freshTournament } from './model';
import { entriesOf, isSides } from './sides';
import { DISCIPLINES } from '@/shared/lib/side';
import { cleanPlace, directory } from './places';
import { isChief } from './roles';
import { accessOf, history, pendingFor, publish, PublicationError, visible, viewerOf } from './publication';
import { CancelError, cancelTournament, postponeTournament } from './cancellation';
import { refreshLanding } from '../site/landing';
import { FINAL_DRAW, TIERS } from './bracketDraw';
import { DRAW_POTS, UNRATED } from './groupDraw';
import { auditTournament, tournamentChanges } from './trail';
import { serializeTournament, serializeTournaments, tournamentRow } from './wire';
import { GROUP_SHEET_SIZES } from './groupSheet';
import { MAX_POOLS, POOL_ADVANCE } from './poolsPlan';

/* Турнир: список, заведение, сведения, удаление; справочники ✳ (перенос back/tournaments/views.py и
   serializers.py — 29.11.2026). Права — как у Django: заводят staff, администратор клуба своего клуба,
   председатель ГСК и администратор федерации; сведения правит ещё главный судья своего турнира. */

type PkCtx = { params: Promise<{ pk: string }> };

const isClubAdmin = async (x: Exec, user: User, clubId: string | null) =>
  !!clubId && (await x.select({ id: clubsClubadmin.id }).from(clubsClubadmin).where(and(eq(clubsClubadmin.clubId, clubId), eq(clubsClubadmin.userId, user.id))).limit(1)).length > 0;

/** staff или администратор клуба турнира. */
export const canManage = async (x: Exec, user: User | null, t: Tournament) => !!user && (user.isStaff || (await isClubAdmin(x, user, t.clubId)));

async function canCreate(x: Exec, user: User, clubId: string | null) {
  if (user.isStaff || (await hasRole(user, 'gsk_chairman', 'federation_admin'))) return true;
  return isClubAdmin(x, user, clubId);
}

/** GET /api/tournaments/?club_id= — все турниры, новые первыми. */
export const listRoute = withUser(async (request, _ctx, user) => {
  const clubId = new URL(request.url).searchParams.get('club_id');
  const x = db();
  const rows = await x.select().from(tournaments)
    .where(and(isNull(tournaments.eventId), clubId ? eq(tournaments.clubId, /^[0-9a-f-]{36}$/i.test(clubId) ? clubId : '00000000-0000-0000-0000-000000000000') : undefined))
    .orderBy(desc(tournaments.createdAt), desc(tournaments.id));
  return json(await asWhole(x, await serializeTournaments(x, await visible(x, viewerOf(request, user), rows), request, user)));
});

type Wire = Awaited<ReturnType<typeof serializeTournaments>>[number];
/** Строка списка — турнир целиком ✳ (30.12.2026): состояние и число людей по всем разрядам. */
const asWhole = (x: Exec, list: Wire[]) => Promise.all(list.map(async (t) => (t.events.length < 2 ? t : {
  ...t, status: wholeStatus(t.events.map((e) => e.status)), participant_count: await peopleCount(x, t.events.map((e) => e.id)),
  has_unpublished_changes: t.has_unpublished_changes === null ? null : t.has_unpublished_changes || t.events.some((e) => e.changed),
})));

/** Форматы турнира; «до двух поражений» ✳ (04.12.2026) — сетки книги федерации (ENGINE.md «Двойное выбывание»). */
const FORMATS = ['single_elimination', 'groups', 'double_elimination', 'pools', 'group_playoff', 'manual'];
/** «Группы и плей-офф» — свой прежний формат, с 07.12.2026 только в архиве (решение владельца продукта): старые
    турниры с ним видны как были, новый так не завести и в него не перевести. */
const ARCHIVED_FORMAT = 'group_playoff';
const ARCHIVED_DETAIL = '«Группы и плей-офф» — только у прежних турниров; новые заводятся с другой системой.';
/** Формат «Группы» — по протоколам федерации «Ш4» и «Ш6» и по 8 ✳ (30.12.2026), `groupSheet.ts`. */
const groupSizeError = (format: string, size: number) =>
  format === 'groups' && !(GROUP_SHEET_SIZES as readonly number[]).includes(size) ? 'Группы — по 4, 6 или 8 участников.' : null;

const eventsFrom = (raw: unknown): EventKind[] =>
  (Array.isArray(raw) ? raw : []).map((e) => ({ discipline: String(e?.discipline ?? ''), sex: String(e?.sex ?? '') }) as EventKind);
/** Вид и пол разряда — в строку; в рейтинг идут только одиночные (Положение п. 14). */
const kindFields = (e: EventKind) => ({ discipline: e.discipline, sex: e.sex, ...(e.discipline === 'singles' ? {} : { isRating: false }) });

/** Кто подаёт заявку в новый разряд: одиночный — как у вида соревнования, пары и команды — тренер ✳ (30.12.2026). */
async function kindsFor(x: Exec, templateId: number | null, discipline: string) {
  const [tpl] = templateId === null || discipline !== 'singles' ? [] : await x.select().from(templates).where(eq(templates.id, templateId));
  return tpl ? (tpl.applicantKinds as string[]) : defaultKinds(discipline);
}

/** Ещё один разряд: общие сведения — с главной строки. */
async function addEvent(tx: Exec, user: User, main: Tournament, e: EventKind) {
  const like = (await familyOf(tx, main)).find((f) => f.discipline === e.discipline);
  const common = {
    ...Object.fromEntries(SHARED.map((k) => [k, main[k]])),
    // Кто и до какого дня подаёт — как у разрядов того же вида, у первого — по умолчанию.
    ...(like ? Object.fromEntries(SHARED_BY_DISCIPLINE.map((k) => [k, like[k]])) : { applicantKinds: await kindsFor(tx, main.templateId, e.discipline) }),
  } as Partial<Tournament>;
  const [row] = await tx.insert(tournaments).values(freshTournament({
    ...common, name: main.name, clubId: main.clubId, createdById: user.id, eventId: main.id, ...kindFields(e),
  })).returning();
  const tables = await tx.select().from(tournamentsTournamenttable).where(eq(tournamentsTournamenttable.tournamentId, main.id));
  if (tables.length) await tx.insert(tournamentsTournamenttable).values(tables.map((t) => ({ tournamentId: row.id, number: t.number, name: t.name, isActive: t.isActive })));
  await auditTournament(tx, user, 'tournament_created', row);
}

/** Разряд пуст: не начат, не в расписании и никто не заявлен — его можно убрать или заменить другим. */
const isBlank = async (x: Exec, t: Tournament) => t.status === 'open' && !(await hasStarted(x, t)) && t.scheduleStatus !== 'draft' && !(await locked(x, t));

/** PUT /api/tournaments/<pk>/events/ {events: [{discipline, sex}]} — разряды турнира списком ✳ (30.12.2026): новых заводит,
    лишние пустые убирает; правят те же, кто сведения. Главная строка остаётся всегда: убирают её разряд — она берёт другой. */
export const eventsRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const x = db();
  const t = await tournamentRow(x, (await params).pk);
  if (!t) return notFound();
  if (!((await canManage(x, user, t)) || (await hasRole(user, 'gsk_chairman', 'federation_admin')))) return json({ detail: 'Нет прав.' }, { status: 403 });
  const events = eventsFrom((await readData(request)).events).sort(eventOrder);
  const invalid = eventsError(events);
  if (invalid) return json({ detail: invalid }, { status: 400 });
  const refusal = await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    await tx.select({ id: tournaments.id }).from(tournaments).where(eq(tournaments.id, mainId(t))).for('update');
    const family = await familyOf(tx, t);
    if (['finished', 'cancelled'].includes(wholeStatus(family.map((f) => f.status)))) return 'Турнир завершён или отменён.';
    const wanted = new Set(events.map(eventKey));
    const gone = family.filter((f) => !wanted.has(eventKey(kindOf(f))));
    for (const f of gone) if (!(await isBlank(tx, f))) return `«${eventLabel(kindOf(f))}» не убрать: в нём уже есть заявки или расписание.`;
    const fresh = events.filter((e) => !family.some((f) => eventKey(kindOf(f)) === eventKey(e)));
    const main = family.find(isMain)!;
    if (gone.includes(main)) {
      let take = fresh.shift();
      if (!take) {
        const heirs = [];
        for (const f of family) if (!gone.includes(f) && (await isBlank(tx, f))) heirs.push(f);
        if (!heirs.length) return `«${eventLabel(kindOf(main))}» не убрать: в остальных разрядах уже есть заявки.`;
        take = kindOf(heirs[0]);
        gone.push(heirs[0]);
      }
      await tx.update(tournaments).set({ ...kindFields(take), gamesToWin: 3, ...(take.discipline === 'singles' && main.discipline !== 'singles' ? { isRating: true } : {}), ...(take.discipline === main.discipline ? {} : { applicantKinds: await kindsFor(tx, main.templateId, take.discipline) }) }).where(eq(tournaments.id, main.id));
    }
    for (const f of gone) {
      if (isMain(f)) continue;
      await tx.delete(tournaments).where(eq(tournaments.id, f.id));
      await auditTournament(tx, user, 'tournament_deleted', f);
    }
    for (const e of fresh) await addEvent(tx, user, main, e);
    return null;
  });
  if (refusal) return json({ detail: refusal }, { status: 400 });
  refreshLanding();
  // Открытый разряд могли убрать — отвечаем главным.
  return json(await serializeTournament(x, (await tournamentRow(x, t.id)) ?? (await tournamentRow(x, mainId(t)))!, request, user));
});

/** POST /api/tournaments/ — новый турнир; вид соревнования засевает условия допуска. */
export const createRoute = withUser(async (request, _ctx, user) => {
  if (!user) return notAuthenticated();
  const x = db();
  const data = await readData(request);
  const clubRaw = data.club_id;
  const [club] = typeof clubRaw === 'string' && /^[0-9a-f-]{36}$/i.test(clubRaw)
    ? await x.select().from(clubsClub).where(eq(clubsClub.id, clubRaw)) : [];
  if (!(await canCreate(x, user, club?.id ?? null))) return json({ detail: 'Только администраторы клуба могут создавать турниры.' }, { status: 403 });

  const v = fields<{ name: string; description?: string; starts_at?: string | null; ends_at?: string | null; club_id?: string | null; format?: string; group_size?: number; template?: string; discipline?: string }>(
    { description: '', ...data },
    {
      name: text(200), description: text(1_000_000),
      ...present({ starts_at: nullable(datetime), ends_at: nullable(date), club_id: nullable(uuid), format: choice(FORMATS), group_size: int(0, 2147483647), template: text(1_000_000), discipline: choice(DISCIPLINES) }, data),
    },
  );
  if (!v.ok) return json(v.errors, { status: 400 });
  if (!v.value.name) return json({ name: ['Это поле не может быть пустым.'] }, { status: 400 });
  if (v.value.format === ARCHIVED_FORMAT) return json({ format: [ARCHIVED_DETAIL] }, { status: 400 });
  const sizeError = v.value.format ? groupSizeError(v.value.format, v.value.group_size ?? 4) : null;
  if (sizeError) return json({ group_size: [sizeError] }, { status: 400 });
  // Несколько разрядов сразу ✳ (30.12.2026): `events: [{discipline, sex}]`; одного `discipline` хватает, как прежде.
  const events = data.events === undefined ? [{ discipline: (v.value.discipline ?? 'singles') as EventKind['discipline'], sex: '' as const }] : eventsFrom(data.events);
  const eventsRefusal = eventsError(events);
  if (eventsRefusal) return json({ events: [eventsRefusal] }, { status: 400 });
  events.sort(eventOrder);
  let seed = {};
  if (v.value.template) {
    try {
      seed = seeded(await findTemplate(x, v.value.template));
    } catch (e) {
      if (e instanceof AdmissionError) return json({ template: [e.detail] }, { status: 400 });
      throw e;
    }
  }
  const startsAt = v.value.starts_at ?? null;
  const endsAt = v.value.ends_at ?? null;
  if (startsAt && endsAt && endsAt < localDateOf(startsAt)!) return json({ ends_at: ['Окончание — не раньше начала.'] }, { status: 400 });
  if (v.value.club_id && !club) return json({ club_id: ['Клуб не найден.'] }, { status: 400 });

  const t = await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const [created] = await tx.insert(tournaments).values(freshTournament({
      name: v.value.name, description: v.value.description ?? '', startsAt, endsAt, clubId: club?.id ?? null, createdById: user.id,
      ...(v.value.format ? { format: v.value.format } : {}), ...(v.value.group_size !== undefined ? { groupSize: v.value.group_size } : {}),
      ...seed,
      // Разряд ✳ (30.12.2026) выбирают при заведении, дальше он не меняется. В рейтинг идут только одиночные (Положение п. 14).
      ...kindFields(events[0]),
      ...(events[0].discipline === 'singles' ? {} : { applicantKinds: defaultKinds(events[0].discipline) }),
    })).returning();
    for (const e of events.slice(1)) await addEvent(tx, user, created, e);
    // Столы турнира — из столов клуба.
    if (created.clubId) {
      const tables = await tx.select().from(clubsClubtable).where(and(eq(clubsClubtable.clubId, created.clubId), eq(clubsClubtable.isActive, true))).orderBy(asc(clubsClubtable.number));
      if (tables.length) await tx.insert(tournamentsTournamenttable).values(tables.map((ct) => ({ tournamentId: created.id, number: ct.number, name: ct.name, isActive: true })));
    }
    await auditTournament(tx, user, 'tournament_created', created);
    return created;
  });
  return json(await serializeTournament(x, t, request, user), { status: 201 });
});

/** GET /api/tournaments/my/ — турниры, где я участник. */
export const myRoute = withLogin(async (request, _ctx, user) => {
  const x = db();
  const ids = (await entriesOf(x, user.id)).map((p) => p.tournamentId);
  const rows = ids.length ? await x.select().from(tournaments).where(inArray(tournaments.id, ids)).orderBy(desc(tournaments.createdAt), desc(tournaments.id)) : [];
  // Играет в нескольких разрядах ✳ (30.12.2026) — турнир в списке один: главный разряд, если он в нём, иначе первый свой.
  const one = rows.filter((t, _i, all) => isMain(t) || all.find((r) => mainId(r) === mainId(t) && !all.some((m) => m.id === mainId(t))) === t);
  return json(await serializeTournaments(x, await visible(x, user, one), request, user));
});

/** GET /api/tournaments/<pk>/ — открыто всем, кроме черновика (его видят правящие и судьи). Не UUID —
 *  адреса такого турнира нет (соседние адреса из одного слова — `score-log/`, `my-table/` — свои маршруты). */
export const detailRoute = withUser<PkCtx>(async (request, { params }, user) => {
  const { pk } = await params;
  if (!isUuid(pk)) return notFound();
  const t = await tournamentRow(db(), pk);
  // Участник видит свой турнир и черновиком ✳ (14.12.2026): протокол вручную мог остаться неопубликованным, а у
  // спортсмена турнир есть в «Турнирах». Только эта страница — в списках (календарь) черновика у него по-прежнему нет.
  if (!t || !((await visible(db(), user, [t])).length || (user && (await isParticipant(db(), t.id, user.id))))) return notFound();
  return json(await serializeTournament(db(), t, request, user));
});

const isParticipant = async (x: Exec, tournamentId: string, userId: string) => (await entriesOf(x, userId, tournamentId)).length > 0;

/** POST /api/tournaments/<pk>/publish/ — опубликовать сведения новой версией (`note` — по желанию). Правят
 *  те же, кто правит сведения. */
export const publishRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const x = db();
  const t = await tournamentRow(x, (await params).pk);
  if (!t) return notFound();
  if (!(await accessOf(x, user)).edits(t)) return json({ detail: 'Нет прав.' }, { status: 403 });
  if (t.status === 'cancelled') return json({ detail: 'Турнир отменён.' }, { status: 400 });
  try {
    const note = (await readData(request)).note;
    await x.transaction(async (raw) => {
      const tx = raw as unknown as Exec;
      // Публикуется турнир целиком ✳ (30.12.2026): каждый разряд, у которого есть правка.
      const changed = (await pendingFor(tx, user, await familyOf(tx, t))).map((r) => r.t);
      for (const row of changed.length ? changed : [t]) {
        const p = await publish(tx, row, user, note);
        await auditTournament(tx, user, 'tournament_published', row, [
          { label: 'Версия', before: p.number > 1 ? String(p.number - 1) : null, after: String(p.number) },
        ]);
      }
    });
  } catch (e) {
    if (e instanceof PublicationError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
  return json(await history(x, t, true), { status: 201 });
});

/* Публикация календаря ✳ (30.11.2026, решение владельца продукта: «публикация — в календаре, а не у каждого
   турнира»). Одна кнопка над календарём публикует всё неопубликованное, что человек правит: черновики — первой
   версией, изменённые — следующей; каждая версия — своя строка журнала. `ids` — только эти из списка. */

const pendingRows = async (x: Exec, user: User) => pendingFor(x, user, await x.select().from(tournaments).orderBy(asc(tournaments.startsAt), asc(tournaments.name)));
/** Строка — турнир, а не разряд ✳ (30.12.2026): изменения всех его разрядов вместе. */
const pendingWire = (list: Awaited<ReturnType<typeof pendingFor>>) => [...new Map(list.map((r) => [mainId(r.t), r])).keys()].map((id) => {
  const rows = list.filter((r) => mainId(r.t) === id);
  const first = rows.find((r) => isMain(r.t)) ?? rows[0];
  return { t: { ...first.t, id }, draft: rows.every((r) => r.draft), changes: [...new Map(rows.flatMap((r) => r.changes).map((c) => [c.field, c])).values()] };
}).map(({ t, draft, changes }) => ({
  id: t.id, name: t.name, starts_at: isoDateTime(t.startsAt), draft, changes,
}));

/** GET /api/tournaments/publish/ — что ждёт публикации у этого человека. */
export const calendarPendingRoute = withLogin(async (_request, _ctx, user) => json(pendingWire(await pendingRows(db(), user))));

/** POST /api/tournaments/publish/ — опубликовать всё неопубликованное (`ids` — только эти; `note` — общий
 *  комментарий к версиям). Нечего публиковать — 400. Ответ — что осталось. */
export const calendarPublishRoute = withLogin(async (request, _ctx, user) => {
  const x = db();
  const data = await readData(request);
  const only = Array.isArray(data.ids) ? new Set((data.ids as unknown[]).map(String)) : null;
  const list = (await pendingRows(x, user)).filter(({ t }) => !only || only.has(t.id) || only.has(mainId(t)));
  if (!list.length) return json({ detail: 'Публиковать нечего.' }, { status: 400 });
  await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    for (const { t } of list) {
      const p = await publish(tx, t, user, data.note);
      await auditTournament(tx, user, 'tournament_published', t, [
        { label: 'Версия', before: p.number > 1 ? String(p.number - 1) : null, after: String(p.number) },
      ]);
    }
  });
  return json({ published: new Set(list.map(({ t }) => mainId(t))).size, pending: pendingWire(await pendingRows(x, user)) }, { status: 201 });
});

/** GET /api/tournaments/<pk>/publications/ — версии с изменениями; правящему — ещё и неопубликованное. */
export const publicationsRoute = withUser<PkCtx>(async (_request, { params }, user) => {
  const x = db();
  const { pk } = await params;
  if (!isUuid(pk)) return notFound();
  const t = await tournamentRow(x, pk);
  if (!t || !(await visible(x, user, [t])).length) return notFound();
  return json(await history(x, t, (await accessOf(x, user)).edits(t)));
});

const ADMISSION_FIELDS = ['applicant_kinds', 'participant_limit', 'region_quota', 'sex', 'rating_min', 'rating_max', 'annual_fee_required', 'documents_required'] as const;
const CAMEL: Record<string, keyof Tournament> = {
  name: 'name', description: 'description', starts_at: 'startsAt', ends_at: 'endsAt', region: 'region', city: 'city', venue: 'venue',
  age_min: 'ageMin', age_max: 'ageMax', format: 'format', group_size: 'groupSize', draw_places: 'drawPlaces', draw_pot: 'drawPot', pool_count: 'poolCount', pool_advance: 'poolAdvance', final_format: 'finalFormat', lower_final: 'lowerFinal', play_places: 'playPlaces', no_third_place_match: 'noThirdPlaceMatch', games_to_win: 'gamesToWin', level: 'level', division: 'division', is_rating: 'isRating', no_table_referees: 'noTableReferees',
  schedule_tables: 'scheduleTables', schedule_match_minutes: 'scheduleMatchMinutes', schedule_days: 'scheduleDays',
  applicant_kinds: 'applicantKinds', participant_limit: 'participantLimit', region_quota: 'regionQuota', sex: 'sex', rating_min: 'ratingMin', rating_max: 'ratingMax', annual_fee_required: 'annualFeeRequired', documents_required: 'documentsRequired',
};

/** От чего зависит сетка: сменили — собранное по прежним значениям не годится. */
const drawPlaces = (v: unknown) =>
  Array.isArray(v) && v.every((n) => n === UNRATED || n === FINAL_DRAW || (TIERS as readonly number[]).includes(n) || (Number.isInteger(n) && n >= 2 && n <= 8))
    ? { ok: true as const, value: [...new Set(v as number[])].sort((x, y) => x - y) }
    : { ok: false as const, error: 'Такого жребия нет.' };
const choiceOf = (list: readonly number[]) => (v: unknown) =>
  list.includes(v as number) ? { ok: true as const, value: v as number } : { ok: false as const, error: 'Такого варианта нет.' };
const BRACKET_FIELDS = ['format', 'group_size', 'pool_count', 'pool_advance', 'final_format', 'lower_final', 'play_places', 'no_third_place_match', 'draw_places', 'draw_pot'] as const;
/** Параметры расписания в «Сведениях» ✳ (30.12.2026): сформировано — только видны. */
const SCHEDULE_FIELDS = ['schedule_tables', 'schedule_match_minutes', 'schedule_days'] as const;

const hasStarted = async (x: Exec, t: Tournament) =>
  t.status !== 'open' ||
  (await x.select({ id: tournamentsMatch.id }).from(tournamentsMatch).where(eq(tournamentsMatch.tournamentId, t.id)).limit(1)).length > 0 ||
  (await x.select({ id: tournamentsTournamentgroup.id }).from(tournamentsTournamentgroup).where(eq(tournamentsTournamentgroup.tournamentId, t.id)).limit(1)).length > 0;

/** PATCH /api/tournaments/<pk>/update/ — сведения (`TournamentUpdateSerializer`, частично). */
export const updateRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const x = db();
  const t = await tournamentRow(x, (await params).pk);
  if (!t) return notFound();
  if (!((await canManage(x, user, t)) || (await hasRole(user, 'gsk_chairman', 'federation_admin')) || (await isChief(x, t.id, user)))) {
    return json({ detail: 'Нет прав.' }, { status: 403 });
  }
  if (t.status === 'cancelled') return json({ detail: 'Турнир отменён — сведения не меняются.' }, { status: 400 });
  const data = await readData(request);
  const ageCheck = nullable(int(0, 32767));
  const spec = present({
    name: text(200), description: text(1_000_000), starts_at: nullable(datetime), ends_at: nullable(date), region: text(120), city: text(120),
    venue: text(200), age_min: ageCheck, age_max: ageCheck, format: choice(FORMATS), group_size: int(0, 2147483647),
    draw_places: drawPlaces, draw_pot: choiceOf(DRAW_POTS), pool_count: int(0, 32767), pool_advance: int(0, 32767), final_format: choice(['single_elimination', 'double_elimination']), lower_final: bool, play_places: bool, no_third_place_match: bool,
    games_to_win: int(0, 32767), level: choice(['top', 'republic', 'region', 'amateur']), division: choice(['main', 'para', 'deaf']), is_rating: bool, no_table_referees: bool,
    schedule_tables: int(1, 32767), schedule_match_minutes: int(1, 32767), schedule_days: (v: unknown) => ({ ok: true as const, value: v }),
    applicant_kinds: (v: unknown) => ({ ok: true as const, value: v }), participant_limit: nullable(int(0, 2147483647)),
    region_quota: nullable(int(0, 32767)), sex: choice(t.discipline === 'doubles' ? ['', 'm', 'f', 'x'] : ['', 'm', 'f']), rating_min: nullable(decimal(6, 2)), rating_max: nullable(decimal(6, 2)), annual_fee_required: bool, documents_required: bool,
    template: (v: unknown) => (v === null ? { ok: false as const, error: 'Это поле не может быть пустым.' } : { ok: true as const, value: String(v).trim() }),
  }, data);
  const v = fields<Record<string, unknown>>(data, spec as never);
  if (!v.ok) return json(v.errors, { status: 400 });
  const a = v.value;
  const errors: FieldErrors = {};

  // Проверки отдельных полей (`validate_<поле>`).
  let template: typeof templates.$inferSelect | null | undefined;
  if ('template' in a) {
    if (!a.template) template = null;
    else {
      try { template = await findTemplate(x, a.template as string); } catch (e) {
        if (e instanceof AdmissionError) errors.template = [e.detail]; else throw e;
      }
    }
  }
  if ('applicant_kinds' in a) {
    try { a.applicant_kinds = cleanKinds(a.applicant_kinds); } catch (e) {
      if (e instanceof AdmissionError) errors.applicant_kinds = [e.detail]; else throw e;
    }
  }
  if ('participant_limit' in a && a.participant_limit !== null && (a.participant_limit as number) < 1) errors.participant_limit = ['Предел — хотя бы один участник.'];
  if ('region_quota' in a && a.region_quota !== null && (a.region_quota as number) < 1) errors.region_quota = ['Квота — хотя бы один спортсмен.'];
  for (const f of ['age_min', 'age_max']) {
    if (f in a && a[f] !== null && !((a[f] as number) >= 1 && (a[f] as number) <= 99)) errors[f] = ['Возраст — от 1 до 99 лет.'];
  }
  if ('games_to_win' in a && !(Number.isInteger(a.games_to_win) && (a.games_to_win as number) >= 2 && (a.games_to_win as number) <= 7)) errors.games_to_win = ['Матч — до 2–7 побед.'];
  // Командная встреча — из пяти личных (A–X, B–Y, C–Z, A–Y, B–X): больше трёх побед в ней не набрать ✳ (30.12.2026).
  if ('games_to_win' in a && t.discipline === 'team' && (a.games_to_win as number) > 3) errors.games_to_win = ['Командная встреча — до 2–3 побед.'];
  if (a.is_rating === true && isSides(t)) errors.is_rating = ['В рейтинг идут только одиночные турниры.'];
  if ('group_size' in a && (a.group_size as number) < 2) errors.group_size = ['В группе — хотя бы двое.'];
  {
    const size = groupSizeError(('format' in a ? a.format : t.format) as string, ('group_size' in a ? a.group_size : t.groupSize) as number);
    if (size && ('format' in a || 'group_size' in a)) errors.group_size = [size];
  }
  if ('format' in a && a.format !== t.format) {
    if (a.format === ARCHIVED_FORMAT) errors.format = [ARCHIVED_DETAIL];
    else if (a.format === 'manual' || t.format === 'manual') errors.format = ['Протокол вручную заводится и ведётся в рейтинге.'];
  }
  if ('pool_count' in a && !((a.pool_count as number) >= 2 && (a.pool_count as number) <= MAX_POOLS)) errors.pool_count = [`Подгрупп — от 2 до ${MAX_POOLS}.`];
  if ('pool_advance' in a && !(POOL_ADVANCE as readonly number[]).includes(a.pool_advance as number)) errors.pool_advance = ['Из подгруппы выходят 4 или 8.'];
  if ('schedule_days' in a) {
    const { cleanDays, ScheduleError } = await import('./schedule');
    try {
      a.schedule_days = cleanDays(a.schedule_days);
      // Ключи в базе — в своём порядке: сравниваем после той же чистки.
      if (Array.isArray(t.scheduleDays) && t.scheduleDays.length && JSON.stringify(cleanDays(t.scheduleDays)) === JSON.stringify(a.schedule_days)) delete a.schedule_days;
    } catch (e) {
      if (e instanceof ScheduleError) errors.schedule_days = [e.message]; else throw e;
    }
  }
  // Система, её настройки и параметры расписания меняются, пока оно не сформировано ✳ (30.12.2026, просьба владельца продукта):
  // дальше — «Начать заново» в «Расписании».
  // Отметки жребия у каждой системы свои: сменили её — прежние не годятся.
  if ('format' in a && a.format !== t.format && !('draw_places' in a)) a.draw_places = [];
  const differs = (f: string) => f in a && JSON.stringify(a[f]) !== JSON.stringify((t as unknown as Record<string, unknown>)[CAMEL[f]]);
  const reshaped = BRACKET_FIELDS.find(differs);
  const frozen = t.scheduleStatus === 'none' ? undefined : [...BRACKET_FIELDS, ...SCHEDULE_FIELDS].find(differs);
  if (frozen && !errors[frozen]) errors[frozen] = ['Расписание сформировано — его параметры не меняются.'];
  if (reshaped && !errors[reshaped] && (await hasStarted(x, t))) errors[reshaped] = ['Турнир уже начат — система не меняется.'];
  // Вытянутое не теряется от правки сведений ✳ (30.12.2026): жеребьёвку снимает только «Начать заново».
  if (reshaped && !errors[reshaped] && t.groupDraw && t.scheduleStatus === 'none') errors[reshaped] = ['Идёт жеребьёвка — чтобы сменить систему, отмените её в расписании.'];
  if ('sex' in a && a.sex !== t.sex && (await siblingsOf(x, t)).some((r) => r.discipline === t.discipline && r.sex === a.sex)) errors.sex = ['Такой разряд в турнире уже есть.'];
  if (Object.keys(errors).length) return json(errors, { status: 400 });

  // Общие проверки (`validate`) — по значениям после правки.
  const value = <K extends string>(k: K) => (k in a ? a[k] : (t as unknown as Record<string, unknown>)[CAMEL[k]]);
  const starts = value('starts_at') as string | null;
  const ends = value('ends_at') as string | null;
  if (starts && ends && ends < localDateOf(starts)!) return json({ ends_at: ['Окончание — не раньше начала.'] }, { status: 400 });
  const lo = value('age_min') as number | null;
  const hi = value('age_max') as number | null;
  if (lo !== null && hi !== null && lo > hi) return json({ age_max: ['Возраст «до» — не меньше «от».'] }, { status: 400 });
  const rlo = value('rating_min') as string | null;
  const rhi = value('rating_max') as string | null;
  if (rlo !== null && rhi !== null && Number(rlo) > Number(rhi)) return json({ rating_max: ['Ценз «до» — не меньше «от».'] }, { status: 400 });
  // Регион и город — по справочнику; проверяется только изменённое.
  if ('region' in a || 'city' in a) {
    const region = 'region' in a ? (a.region as string) : '';
    const city = 'city' in a ? (a.city as string) : t.city;
    if (!(city === t.city && region === t.region)) {
      const place = cleanPlace(region, city);
      if (!place) return json({ city: ['Город и регион — из справочника.'] }, { status: 400 });
      [a.region, a.city] = place;
    }
  }
  // Условия допуска заморожены первой заявкой.
  const changed: string[] = ADMISSION_FIELDS.filter((f) => f in a && JSON.stringify(a[f]) !== JSON.stringify((t as unknown as Record<string, unknown>)[CAMEL[f]]));
  if ('template' in a && (template?.id ?? null) !== t.templateId) changed.push('template');
  const sharedChange = changed.some((f) => f === 'template' || (SHARED as readonly string[]).includes(CAMEL[f] as string));
  const kindChange = changed.some((f) => (SHARED_BY_DISCIPLINE as readonly string[]).includes(CAMEL[f] as string));
  const touched = !changed.length ? [] : (await siblingsOf(x, t)).filter((s) => sharedChange || (kindChange && s.discipline === t.discipline));
  if (changed.length && (await Promise.all([t, ...touched].map((s) => locked(x, s)))).some(Boolean)) return json({ [changed[0]]: [LOCKED] }, { status: 400 });

  const set: Partial<typeof tournaments.$inferInsert> = {};
  // Вид — засев только при смене: «Сведения» шлют его и без правки.
  if ('template' in a && (template?.id ?? null) !== t.templateId) {
    Object.assign(set, template ? seeded(template) : { templateId: null, category: '' });
    // Вид соревнования говорит, кто заявляется в одиночный ✳ (30.12.2026).
    if (isSides(t)) delete set.applicantKinds;
  }
  for (const [k, val] of Object.entries(a)) if (k !== 'template') (set as Record<string, unknown>)[CAMEL[k]] = val;
  // Даты турнира сменились до расписания — игровые дни снова по ним.
  if (t.scheduleStatus === 'none' && !('schedule_days' in a) && t.scheduleDays && ((starts && localDateOf(starts)) !== (t.startsAt && localDateOf(t.startsAt)) || ends !== t.endsAt)) set.scheduleDays = [];
  const saved = !Object.keys(set).length ? t : await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const [row] = await tx.update(tournaments).set(set).where(eq(tournaments.id, t.id)).returning();
    await shareWith(tx, t, set as Partial<Tournament>);
    // «Сведения» шлют и неизменённые поля — в журнал идёт только то, что поменялось.
    const changes = tournamentChanges(t, row);
    if (changes.length) await auditTournament(tx, user, 'tournament_updated', row, changes);
    return row;
  });
  return json(await serializeTournament(x, saved, request, user));
});

/** DELETE /api/tournaments/<pk>/update/ — staff или администратор клуба; роли области турнира уходят тоже. */
export const deleteRoute = withLogin<PkCtx>(async (_request, { params }, user) => {
  const x = db();
  const t = await tournamentRow(x, (await params).pk);
  if (!t) return notFound();
  if (!(await canManage(x, user, t))) return json({ detail: 'Нет прав.' }, { status: 403 });
  await x.transaction(async (tx) => {
    await tx.delete(tournaments).where(eq(tournaments.id, t.id));
    // У роли нет внешнего ключа на турнир (`scope_id`) — снимаем сами (как signals.py).
    await tx.delete(usersRole).where(and(eq(usersRole.scope, 'tournament'), eq(usersRole.scopeId, t.id)));
    await auditTournament(tx as unknown as Exec, user, 'tournament_deleted', t);
  });
  return noContent();
});

/** Отмена и перенос — председатель ГСК и администратор федерации (`cancellation.ts`). */
async function federationAction(request: Request, params: PkCtx['params'], user: User, run: (x: Exec, t: Tournament, data: Record<string, unknown>, told: Set<string>) => Promise<Tournament>) {
  const x = db();
  const t = await tournamentRow(x, (await params).pk);
  if (!t) return notFound();
  if (!(await accessOf(x, user)).federation) return json({ detail: 'Отменить или перенести турнир может председатель ГСК или администратор федерации.' }, { status: 403 });
  const data = await readData(request);
  try {
    const saved = await x.transaction(async (raw) => {
      const tx = raw as unknown as Exec;
      const told = new Set<string>();
      const own = await run(tx, t, data, told);
      // Отменяют и переносят турнир целиком ✳ (30.12.2026): разряд, который уже сыгран или отменён, остаётся как есть.
      for (const s of await siblingsOf(tx, t)) if (!['finished', 'cancelled'].includes(s.status) && !s.protocolClosedAt) await run(tx, s, data, told);
      return own;
    });
    refreshLanding();
    return json(await serializeTournament(x, saved, request, user));
  } catch (e) {
    if (e instanceof CancelError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
}

/** POST /api/tournaments/<pk>/cancel/ `{reason}` — отменить. */
export const cancelRoute = withLogin<PkCtx>(async (request, { params }, user) =>
  federationAction(request, params, user, (x, t, data, told) => cancelTournament(x, user, t, data.reason, told)));

/** POST /api/tournaments/<pk>/postpone/ `{starts_at, ends_at, reason}` — перенести. */
export const postponeRoute = withLogin<PkCtx>(async (request, { params }, user) =>
  federationAction(request, params, user, async (x, t, data, told) => {
    const v = fields<{ starts_at: string; ends_at: string | null }>(data, { starts_at: datetime, ends_at: nullable(date) });
    if (!v.ok) throw new CancelError('Укажите новые даты.');
    return postponeTournament(x, user, t, { startsAt: v.value.starts_at, endsAt: v.value.ends_at ?? null, reason: data.reason }, told);
  }));

/** GET places/ — справочник регионов и городов. */
export const placesRoute = () => json(directory());

/** GET templates/ — виды соревнований для «Нового турнира» (без командных). */
export const templatesRoute = async () => {
  const rows = await db().select().from(templates).where(eq(templates.isTeam, false)).orderBy(asc(templates.order), asc(templates.id));
  return json(rows.map((t) => ({ code: t.code, name: t.name, category: t.category })));
};

/** GET applicants/ — виды заявителей из реестра. */
export const applicantsRoute = () => json(REGISTRY.map((a) => ({ key: a.key, label: a.label })));

