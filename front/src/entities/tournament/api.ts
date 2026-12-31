/* Турниры — транспорт и модель. Единственное место, где фронт ходит в
   `/api/tournaments/` ✳ (28.10.2026). Запрос идёт на относительный путь — его
   обслуживает сервер Next (`app/api/tournaments`). */

import { useCallback, useEffect, useState } from 'react';

import type { Division } from '@/shared/lib/divisions';
import type { EventKind } from '@/shared/lib/events';
import type { Discipline } from '@/shared/lib/side';
import { useLoad } from '@/shared/lib/useLoad';

import type { SectionMatch } from '@/server/tournaments/bracketGraph';

/** ✳ 30.11.2026: `cancelled` — «Отменён» (TZ.md §4.3). */
export type TournamentStatus = 'open' | 'in_progress' | 'finished' | 'cancelled';
/** «Подгруппы и финал» — два формата ✳ (31.12.2026): подгруппы играют сеткой (`pools`) или таблицей (`group_playoff`). */
export type TournamentFormat = 'single_elimination' | 'groups' | 'double_elimination' | 'pools' | 'group_playoff' | 'manual';
/** Системы, которые можно выбрать: ровно форматы книги федерации ✳ (07.12.2026). */
export const CHOOSABLE_FORMATS = ['single_elimination', 'groups', 'double_elimination', 'pools'] as const;
/** Размеры групп формата «Группы» — протоколы федерации «Ш4» и «Ш6», остальные — по просьбе федерации ✳ (31.12.2026). */
export const GROUP_SIZES = [4, 5, 6, 7, 8, 9, 10] as const;
/** Карточка системы, которой принадлежит формат. */
export const systemOf = (f: TournamentFormat): TournamentFormat => (f === 'group_playoff' ? 'pools' : f);
/** Настройки «Подгрупп и финала» ✳ (30.12.2026): сколько подгрупп, сколько выходит, чем играется финал. */
export const POOL_COUNTS = Array.from({ length: 15 }, (_, i) => i + 2);
export const POOL_ADVANCE = [2, 3, 4, 5, 6, 8] as const;
/** По сколько человек тянут карты ✳ (30.12.2026); 0 — все этого места. */
export const DRAW_POTS = [4, 8, 16, 0] as const;
export const FINAL_FORMATS = ['single_elimination', 'double_elimination'] as const;

/** Система и её настройки — то, от чего зависит сетка. */
/** Состав, который войдёт в расписание: сколько всего, сколько из них без рейтинга и сколько заявлено (`entered` больше `total` — ждут врача). */
export type Squad = { total: number; unrated: number; entered: number };
export type BracketSettings = {
  format: TournamentFormat;
  groupSize: number;
  poolCount: number;
  poolAdvance: number;
  finalFormat: (typeof FINAL_FORMATS)[number];
  /** Сетка за места сразу ниже финала — для следующих из подгрупп. */
  lowerFinal: boolean;
  /** Играются ли места ниже 4-го и матч за 3-е. */
  playPlaces: boolean;
  thirdPlace: boolean;
  /** Жеребьёвка групп ✳ (30.12.2026): какие места тянут картой (2 … размер группы, 0 — без рейтинга) и по сколько человек (0 — весь ряд). */
  drawPlaces: number[];
  drawPot: number;
};

/** Разряд турнира: id его страницы, вид, пол и состояние. */
export type TournamentEvent = EventKind & { id: string; status: TournamentStatus };

export type TournamentSummary = BracketSettings & {
  id: string;
  name: string;
  /** Дата начала; у турнира без даты — null. */
  startsAt: Date | null;
  status: TournamentStatus;
  clubName: string | null;
  participants: number;
  /** Расписание собрано, но не отправлено: смена системы его снимет ✳ (30.12.2026). Видит правящий турнир. */
  scheduleDraft: boolean;
  description: string;
  /** Приём заявок судей ✳ (29.10.2026): переключатель, срок «до» (день
   *  `ГГГГ-ММ-ДД` включительно, без срока — null) и идёт ли он сегодня — это
   *  решает сервер. */
  refereeRecruitment: Recruitment;
  /** Приём заявок на остальные судейские должности ✳ (07.12.2026): каждая должность — своим переключателем
   *  (`positions`), срок общий; `active` — какие принимают заявки сегодня. Прежний `refereeRecruitment` — судьи стола. */
  brigadeRecruitment: BrigadeRecruitment;
  /** Турнир без судей стола ✳ (07.12.2026): судья стола не назначается, счёт вносит главный судья или секретарь. */
  noTableReferees: boolean;
  /** Приём заявок игроков ✳ (29.10.2026): то же, но игрок записывается сам. */
  playerRecruitment: Recruitment;
  /** Сведения ✳ (29.10.2026): окончание (`ГГГГ-ММ-ДД`), где, возраст участников
   *  (лет; null — без границы) и общие настройки формата. */
  endsAt: string | null;
  /** Регион и город — из справочника сервера ✳ (01.11.2026, `usePlaces`). */
  region: string;
  city: string;
  venue: string;
  ageMin: number | null;
  ageMax: number | null;
  level: TournamentLevel;
  /** Основная, пара или сурдо ✳ 24.12.2026. */
  division: Division;
  /** Разряд ✳ 30.12.2026: одиночный, парный, командный. */
  discipline: Discipline;
  /** Разряды турнира по порядку ✳ 30.12.2026 (ENGINE.md): у каждого своя страница; открытый — среди них. */
  events: TournamentEvent[];
  gamesToWin: number;
  isRating: boolean;
  /** Вид соревнования ✳ (19.11.2026, ADMISSION.md): из какого шаблона заведён
   *  и его категория календаря — значок на карточке; без вида — null. */
  kind: { code: string; name: string } | null;
  category: TournamentCategory | null;
  /** Условия допуска — копия вида, дальше свои: кто подаёт заявку (ключи
   *  заявителей сервера), предел участников и квота региона (null — без них). */
  applicantKinds: string[];
  participantLimit: number | null;
  regionQuota: number | null;
  /** Флаги допуска ✳: годовой взнос (08.12.2026, FEES.md) и документы к заявке (09.12.2026, ADMISSION.md). */
  annualFeeRequired: boolean;
  documentsRequired: boolean;
  /** В каком качестве текущий пользователь может подать заявку — решает сервер. */
  canApplyAs: string[];
  /** Заявители всех разрядов турнира и от чьего имени заявит этот человек хотя бы в один ✳ (30.12.2026). */
  eventApplicantKinds: string[];
  eventApplyAs: string[];
  /** Условия допуска заморожены первой заявкой (или турнир начат) — правка закрыта. */
  admissionLocked: boolean;
  /** Пол участников ✳ (19.11.2026): пусто — все. */
  sex: TournamentSex;
  /** Ценз по рейтингу, границы включительно; null — без границы. */
  ratingMin: number | null;
  ratingMax: number | null;
  /** Публикация ✳ (30.11.2026): последняя опубликованная версия (null — черновик). Правящему сведения
   *  приходят живыми, `hasUnpublishedChanges` — есть ли правка после последней публикации; остальным —
   *  опубликованные, флаг — null. `canPublish` — может ли человек публиковать. */
  publication: { version: number; publishedAt: Date } | null;
  hasUnpublishedChanges: boolean | null;
  canPublish: boolean;
  /** Отмена ✳ (30.11.2026, TZ.md §4.3): причина (пусто — не отменён) и может ли человек отменить или
   *  перенести турнир — решает сервер (председатель ГСК, администратор федерации). */
  cancelReason: string;
  canCancel: boolean;
  /** Сезон Евразийской лиги в календаре ✳ (19.11.2026, решение владельца
   *  продукта: Лига — не отдельный раздел, а строка рядом с турнирами). Есть —
   *  это не турнир: у него лиги, команды, туры и встречи, а формат, уровень и
   *  приём заявок не значат ничего. Строку собирает раздел турниров из ответа
   *  Лиги. */
  league?: LeagueFacts;
};

export type LeagueFacts = {
  /** Лиг (дивизионов) в сезоне. */
  leagues: number;
  /** «Регистрация до 01.12.2026» / «Регистрация закрыта» / «Сезон завершён». */
  registration: string;
  teams: number;
  tours: number;
  cities: string[];
  matches: number;
  finished: number;
};

/** `x` — смешанный: только у парного (мужчина и женщина). */
export type TournamentSex = '' | 'm' | 'f' | 'x';
export const SEX_LABEL: Record<TournamentSex, string> = { '': 'Все', m: 'Мужчины', f: 'Женщины', x: 'Смешанный' };
export const sexesOf = (d: Discipline): TournamentSex[] => (d === 'doubles' ? ['', 'm', 'f', 'x'] : ['', 'm', 'f']);

export const DISCIPLINE_LABEL: Record<Discipline, string> = { singles: 'Одиночный', doubles: 'Парный', team: 'Командный' };
/** Кто в составе турнира — подпись вкладки и окон. */
export const DISCIPLINE_SIDES: Record<Discipline, string> = { singles: 'Спортсмены', doubles: 'Пары', team: 'Команды' };
/** До скольких побед доигрывают: у командной встречи пять личных — больше трёх не набрать. */
export const maxWins = (d: Discipline) => (d === 'team' ? 3 : 7);
export const winsLabel = (d: Discipline) => (d === 'team' ? 'Встреча до побед' : 'Матч до побед');

/** Категория календаря ФНТ РК (ТЗ §4.1) — значок вида соревнования. */
export type TournamentCategory = 'main' | 'league' | 'open';
export const CATEGORY_LABEL: Record<TournamentCategory, string> = {
  main: 'Главный старт',
  league: 'Евразийская лига',
  open: 'Открытый',
};

/** Вид соревнования для «Нового турнира» (`GET /api/tournaments/templates/`);
 *  командных сервер не отдаёт — такой турнир пока не заводится. */
export type TournamentTemplate = { code: string; name: string; category: TournamentCategory };

/** Регион справочника и его города; у города республиканского значения своих нет. */
export type Place = { region: string; cities: string[] };

/** «Караганда, Карагандинская область», «Карагандинская область», «Астана». */
export const placeLabel = ({ region, city }: { region: string; city: string }) =>
  [city, region === city ? '' : region].filter(Boolean).join(', ');

/** Уровень соревнования — коэффициент C рейтинга (таблица п. 13 Положения). */
export type TournamentLevel = 'top' | 'republic' | 'region' | 'amateur';
export const LEVEL_LABEL: Record<TournamentLevel, string> = {
  top: 'Чемпионат и кубок РК, ТОП-12',
  republic: 'Республиканские',
  region: 'Областные и городские',
  amateur: 'Любительские',
};

export type Recruitment = { open: boolean; until: string | null; active: boolean };

/** Подпись состояния приёма: «Приём до 01.12.2026», «Приём открыт», «Приём
 *  закрыт». Срок — день `ГГГГ-ММ-ДД`, без сдвига часового пояса. */
export const recruitmentLabel = (r: Recruitment) =>
  r.active ? (r.until ? 'Приём до ' + r.until.split('-').reverse().join('.') : 'Приём открыт') : 'Приём закрыт';

export type TournamentParticipant = {
  id: number;
  /** Учётка спортсмена — для «Профиля». */
  userId: string;
  name: string;
  /** Фото; нет — на экране заглушка-силуэт. */
  avatar: string | null;
  /** Снимок по пояс без фона — для карточки. */
  figure: string | null;
  absent: boolean;
  /** Рейтинг до турнира и изменение за него; у неучтённого турнира — null. */
  ratingBefore: number | null;
  ratingChange: number | null;
  /** Текущий рейтинг и рейтинговая карточка ✳ (23.11.2026); нет карточки — null и пусто. */
  rating: number | null;
  region: string;
  sex: string;
  birthYear: number | null;
  /** Название команды и игроки стороны ✳ 30.12.2026; у одиночки — пусто. */
  title: string;
  members: { id: string; name: string; avatar: string | null; sex: string }[];
};

/** Судейские должности турнира ✳ (28.10.2026, ТЗ §2, роли 6–9): главный судья,
 *  заместитель и главный секретарь — по одному, судей стола — сколько угодно.
 *  Порядок — старшинство. */
export const REFEREE_POSITIONS = [
  { id: 'chief_referee', label: 'Главный судья соревнований', single: true },
  { id: 'deputy_chief_referee', label: 'Заместитель главного судьи', single: true },
  { id: 'chief_secretary', label: 'Главный секретарь соревнований', single: true },
  { id: 'referee', label: 'Судья стола', single: false },
  // Врач соревнований ✳ (22.11.2026, роль 18) — назначается в турнир так же,
  // по одному; на эту должность судьи заявкой не подаются (`apply: false`).
  { id: 'competition_doctor', label: 'Врач соревнований', single: true, apply: false },
] as const;
/** Должности, на которые судья подаёт заявку (без врача). */
export const APPLY_POSITIONS = REFEREE_POSITIONS.filter((p) => !('apply' in p) || p.apply !== false);
export type RefereePosition = (typeof REFEREE_POSITIONS)[number]['id'];

/** Должности человека в турнире, по старшинству, — отметки в календаре судьи ✳ (27.12.2026). */
export const positionsAt = (roles: { kind: string; scope_id?: string | null }[], tournamentId: string): string[] =>
  REFEREE_POSITIONS.filter((p) => roles.some((r) => r.kind === p.id && r.scope_id === tournamentId)).map((p) => p.label);

/** Судья турнира — судейская должность в области этого турнира. */
export type TournamentReferee = { id: string; name: string; email: string | null; position: RefereePosition; avatar?: string | null };

export const FORMAT_LABEL: Record<TournamentFormat, string> = {
  single_elimination: 'До одного поражения',
  groups: 'Группы',
  group_playoff: 'Подгруппы и финал',
  double_elimination: 'До двух поражений',
  pools: 'Подгруппы и финал',
  manual: 'Протокол вручную',
};

/** Подпись формата строки календаря: у дивизиона Лиги — командные встречи. */
export const formatLabel = (t: Pick<TournamentSummary, 'format' | 'league'>) =>
  t.league ? 'Командные встречи' : (FORMAT_LABEL[t.format] ?? t.format);

export const STATUS_LABEL: Record<TournamentStatus, string> = {
  open: 'Открыт',
  in_progress: 'Идёт',
  finished: 'Завершён',
  cancelled: 'Отменён',
};

type Raw = {
  id: string;
  name: string;
  starts_at: string | null;
  status: TournamentStatus;
  club_name: string | null;
  participant_count: number;
  format: TournamentFormat;
  description: string;
  referee_recruitment_open: boolean;
  referee_recruitment_until: string | null;
  referee_recruitment_active: boolean;
  brigade_recruitment_positions?: string[];
  brigade_recruitment_until?: string | null;
  brigade_recruitment_active?: string[];
  no_table_referees?: boolean;
  player_recruitment_open: boolean;
  player_recruitment_until: string | null;
  player_recruitment_active: boolean;
  ends_at: string | null;
  region: string;
  city: string;
  venue: string;
  age_min: number | null;
  age_max: number | null;
  level: TournamentLevel;
  division?: Division;
  discipline?: Discipline;
  events?: TournamentEvent[];
  games_to_win: number;
  is_rating: boolean;
  group_size: number;
  pool_count?: number;
  draw_places?: number[];
  draw_pot?: number;
  pool_advance?: number;
  final_format?: BracketSettings['finalFormat'];
  lower_final?: boolean;
  play_places?: boolean;
  no_third_place_match?: boolean;
  schedule_draft?: boolean;
  template: { code: string; name: string } | null;
  category: TournamentCategory | '';
  applicant_kinds: string[];
  participant_limit: number | null;
  region_quota: number | null;
  annual_fee_required?: boolean;
  documents_required?: boolean;
  can_apply_as: string[];
  event_applicant_kinds?: string[];
  event_apply_as?: string[];
  admission_locked: boolean;
  sex: TournamentSex;
  rating_min: string | null;
  rating_max: string | null;
  publication?: { version: number; published_at: string } | null;
  has_unpublished_changes?: boolean | null;
  can_publish?: boolean;
  cancel_reason?: string;
  can_cancel?: boolean;
};

type RawParticipant = {
  id: number;
  user: { id: string; name: string; avatar: string | null; rating?: string | null };
  title?: string;
  members?: TournamentParticipant['members'];
  is_absent: boolean;
  rating_before: string | null;
  rating_change: string | null;
  profile?: { region: string; sex: string; birth_year: number | null } | null;
  figure?: string | null;
};

const toSummary = (t: Raw): TournamentSummary => ({
  id: t.id,
  name: t.name,
  startsAt: t.starts_at ? new Date(t.starts_at) : null,
  status: t.status,
  clubName: t.club_name,
  participants: t.participant_count,
  format: t.format,
  description: t.description,
  refereeRecruitment: {
    open: t.referee_recruitment_open,
    until: t.referee_recruitment_until,
    active: t.referee_recruitment_active,
  },
  brigadeRecruitment: {
    positions: t.brigade_recruitment_positions ?? [],
    until: t.brigade_recruitment_until ?? null,
    active: t.brigade_recruitment_active ?? [],
  },
  noTableReferees: t.no_table_referees ?? false,
  playerRecruitment: {
    open: t.player_recruitment_open,
    until: t.player_recruitment_until,
    active: t.player_recruitment_active,
  },
  endsAt: t.ends_at,
  region: t.region,
  city: t.city,
  venue: t.venue,
  ageMin: t.age_min,
  ageMax: t.age_max,
  level: t.level,
  division: t.division ?? 'main',
  discipline: t.discipline ?? 'singles',
  events: (t.events ?? []).map(({ id, discipline, sex, status }) => ({ id, discipline, sex, status })),
  gamesToWin: t.games_to_win,
  isRating: t.is_rating,
  groupSize: t.group_size,
  poolCount: t.pool_count ?? 4,
  drawPlaces: t.draw_places ?? [],
  drawPot: t.draw_pot ?? 4,
  poolAdvance: t.pool_advance ?? 4,
  finalFormat: t.final_format ?? 'double_elimination',
  lowerFinal: t.lower_final ?? false,
  playPlaces: t.play_places ?? true,
  thirdPlace: !t.no_third_place_match,
  scheduleDraft: t.schedule_draft ?? false,
  kind: t.template ?? null,
  category: t.category || null,
  applicantKinds: t.applicant_kinds ?? [],
  participantLimit: t.participant_limit ?? null,
  regionQuota: t.region_quota ?? null,
  annualFeeRequired: t.annual_fee_required ?? false,
  documentsRequired: t.documents_required ?? false,
  canApplyAs: t.can_apply_as ?? [],
  eventApplicantKinds: t.event_applicant_kinds ?? t.applicant_kinds ?? [],
  eventApplyAs: t.event_apply_as ?? t.can_apply_as ?? [],
  admissionLocked: t.admission_locked ?? false,
  sex: t.sex ?? '',
  ratingMin: t.rating_min == null ? null : Number(t.rating_min),
  ratingMax: t.rating_max == null ? null : Number(t.rating_max),
  publication: t.publication ? { version: t.publication.version, publishedAt: new Date(t.publication.published_at) } : null,
  hasUnpublishedChanges: t.has_unpublished_changes ?? null,
  canPublish: t.can_publish ?? false,
  cancelReason: t.cancel_reason ?? '',
  canCancel: t.can_cancel ?? false,
});

/** Правка сведений турнира (`PATCH /api/tournaments/<id>/update/`). Дата начала —
 *  день `ГГГГ-ММ-ДД`, на сервер уходит полднем местного дня, как при заведении. */
export type TournamentInfo = BracketSettings & {
  name: string;
  description: string;
  startsOn: string | null;
  endsAt: string | null;
  region: string;
  city: string;
  venue: string;
  ageMin: number | null;
  ageMax: number | null;
  gamesToWin: number;
  level: TournamentLevel;
  division: Division;
  isRating: boolean;
  /** Код вида соревнования ✳ (19.11.2026); пусто — без вида. Смена вида засевает
   *  условия допуска заново — пока нет заявок, решает сервер. */
  template: string;
};

const bracketBody = (b: BracketSettings) => ({
  format: b.format,
  group_size: b.groupSize,
  pool_count: b.poolCount,
  pool_advance: b.poolAdvance,
  final_format: b.finalFormat,
  lower_final: b.lowerFinal,
  play_places: b.playPlaces,
  no_third_place_match: !b.thirdPlace,
  draw_places: b.drawPlaces,
  draw_pot: b.drawPot,
});

const noon = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toISOString();
};

export async function updateTournament(id: string, info: TournamentInfo): Promise<TournamentSummary> {
  const res = await fetch(`/api/tournaments/${id}/update/`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: info.name,
      description: info.description,
      starts_at: info.startsOn ? noon(info.startsOn) : null,
      ends_at: info.endsAt,
      region: info.region,
      city: info.city,
      venue: info.venue,
      age_min: info.ageMin,
      age_max: info.ageMax,
      ...bracketBody(info),
      games_to_win: info.gamesToWin,
      level: info.level,
      division: info.division,
      is_rating: info.isRating,
      template: info.template,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Ошибка поля приходит списком под его именем — показываем первую.
    const first = Object.values(body as Record<string, unknown>).flat()[0];
    throw new Error(typeof first === 'string' ? first : 'Не сохранено (' + res.status + ')');
  }
  return toSummary(body as Raw);
}

// Числа рейтинга сервер отдаёт строками (DecimalField) — разбираем на границе.
const num = (v: string | null) => (v === null ? null : Number(v));

async function getJson<T>(url: string, what: string): Promise<T> {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error(what + ' не загрузились (' + res.status + ')');
  return (await res.json()) as T;
}

/** `published` — только опубликованное, как зрителю (`viewerOf` на сервере). */
export async function fetchTournaments(published = false): Promise<TournamentSummary[]> {
  return (await getJson<Raw[]>('/api/tournaments/' + (published ? '?published=1' : ''), 'Турниры')).map(toSummary);
}

export async function fetchTournament(id: string, published = false): Promise<TournamentSummary> {
  return toSummary(await getJson<Raw>(`/api/tournaments/${id}/${published ? '?published=1' : ''}`, 'Данные турнира'));
}

export async function fetchParticipants(id: string): Promise<TournamentParticipant[]> {
  const raw = await getJson<RawParticipant[]>(`/api/tournaments/${id}/participants/`, 'Участники');
  return raw.map((p) => ({
    id: p.id,
    userId: p.user.id,
    name: p.user.name,
    avatar: p.user.avatar,
    figure: p.figure ?? null,
    absent: p.is_absent,
    ratingBefore: num(p.rating_before),
    ratingChange: num(p.rating_change),
    rating: num(p.user.rating ?? null),
    region: p.profile?.region ?? '',
    sex: p.profile?.sex ?? '',
    birthYear: p.profile?.birth_year ?? null,
    title: p.title ?? '',
    members: p.members ?? [],
  }));
}

export type NewTournament = {
  name: string;
  /** Код вида соревнования ✳ (19.11.2026); пусто — без вида. */
  template: string;
  /** Разряды ✳ 30.12.2026: можно несколько сразу. */
  events: EventKind[];
};

/** Завести турнир (`POST /api/tournaments/`, право — `is_staff` или админ клуба).
 *  Без даты и формата ✳ 30.12.2026: даты — в «Сведениях», систему спрашивает «Расписание». */
export async function createTournament(input: NewTournament): Promise<TournamentSummary> {
  const res = await fetch('/api/tournaments/', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: input.name.trim(), template: input.template || undefined, events: input.events }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const first = Object.values(body as Record<string, unknown>)[0];
    const reason = (Array.isArray(first) ? first[0] : first) as string | undefined;
    throw new Error(reason || 'Турнир не заведён (' + res.status + ')');
  }
  return toSummary(body as Raw);
}

/** Разряды турнира списком (`PUT …/events/`): новые заводятся, лишние пустые убираются. */
export async function saveEvents(id: string, events: EventKind[]): Promise<TournamentSummary> {
  const res = await fetch(`/api/tournaments/${id}/events/`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ events }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { detail?: string }).detail || 'Не сохранено (' + res.status + ')');
  return toSummary(body as Raw);
}

export async function fetchReferees(id: string): Promise<TournamentReferee[]> {
  const raw = await getJson<TournamentReferee[]>(`/api/tournaments/${id}/referees/`, 'Судьи');
  return raw.map(({ id: userId, name, email, position }) => ({ id: userId, name, email, position }));
}

/** Список турнира, в который добавляют: спортсмены или судьи. */
export type RosterRole = 'player' | 'referee';

/** Учётка, которую можно добавить в турнир. */
export type RosterCandidate = { id: string; name: string; email: string | null; avatar?: string | null; sex?: string };

/** Кого можно добавить: учётки, которых в этом списке турнира ещё нет. */
export async function fetchCandidates(id: string, role: RosterRole, q: string): Promise<RosterCandidate[]> {
  const params = new URLSearchParams({ role, q: q.trim() });
  return getJson<RosterCandidate[]>(`/api/tournaments/${id}/candidates/?${params}`, 'Учётки');
}

/** Добавить учётку в турнир: спортсменом или судьёй (с должностью). */
export async function addToRoster(
  id: string,
  role: RosterRole,
  userId: string,
  position?: RefereePosition,
): Promise<void> {
  const res = await fetch(`/api/tournaments/${id}/${role === 'referee' ? 'referees' : 'participants'}/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(role === 'referee' ? { user_id: userId, position } : { user_id: userId }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { detail?: string };
    throw new Error(body.detail || 'Не добавлено (' + res.status + ')');
  }
}

/** Добавить пару или команду ✳ 30.12.2026: игроки по порядку, у команды — название. */
export async function addSide(id: string, title: string, userIds: string[]): Promise<void> {
  await send(`/api/tournaments/${id}/participants/`, 'POST', { title, user_ids: userIds });
}

/** Запрос с состоянием «грузится / данные / ошибка». Ответ на устаревший
 *  запрос не перетирает свежий. С `cache` последний ответ по ключу показывается
 *  сразу, пока идёт свежий запрос: так страница, открытая заново (разделы
 *  турнира — разные страницы), не мигает пустотой и не сдвигает раскладку.
 *  `initial` — ответ, пришедший вместе со страницей с сервера. */
function useAsync<T>(run: () => Promise<T>, key: string, cache?: Map<string, T>, initial?: T) {
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<{ data: T | null; error: string | null; at: string } | null>(() =>
    initial !== undefined ? { data: initial, error: null, at: key + '#0' } : cache?.has(key) ? { data: cache.get(key)!, error: null, at: '' } : null,
  );
  const at = key + '#' + tick;

  useEffect(() => {
    let live = true;
    run()
      .then((data) => {
        cache?.set(key, data);
        if (live) setState({ data, error: null, at });
      })
      .catch((e: Error) => live && setState({ data: null, error: e.message, at }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  return {
    data: state?.data ?? null,
    error: state?.error ?? null,
    loading: state?.at !== at,
    reload: useCallback(() => setTick((t) => t + 1), []),
  };
}

export const useTournaments = (published = false) => useAsync(() => fetchTournaments(published), published ? 'published' : 'all');
export const useApplicantKinds = () =>
  useAsync(() => getJson<ApplicantKind[]>('/api/tournaments/applicants/', 'Заявители'), 'all');
export const useMyApplications = (id: string) => useAsync(() => fetchMyApplications(id), id);
export const useTemplates = () =>
  useAsync(() => getJson<TournamentTemplate[]>('/api/tournaments/templates/', 'Виды соревнований'), 'all');
export const usePlaces = () => useAsync(() => getJson<Place[]>('/api/tournaments/places/', 'Места'), 'all');
/** Турниры по id — последний ответ: шапка сайдбара турнира не пропадает при смене раздела. */
const tournamentCache = new Map<string, TournamentSummary>();
export const useTournament = (id: string) => useAsync(() => fetchTournament(id), id, tournamentCache);
export const useParticipants = (id: string) => useAsync(() => fetchParticipants(id), id);
export const useReferees = (id: string) => useAsync(() => fetchReferees(id), id);
export const useRefereeCard = (tournamentId: string, userId: string) =>
  useAsync(() => fetchRefereeCard(tournamentId, userId), tournamentId + '/' + userId);

/** Карточка судьи турнира ✳ (28.10.2026): кто он, должность здесь и другие
 *  турниры, где он судит. */
export type RefereeCard = TournamentReferee & {
  tournaments: { id: string; name: string; startsAt: Date | null; position: RefereePosition }[];
};

type RawRefereeCard = TournamentReferee & {
  tournaments: { id: string; name: string; starts_at: string | null; position: RefereePosition }[];
};

const toCard = (raw: RawRefereeCard): RefereeCard => ({
  id: raw.id,
  name: raw.name,
  email: raw.email,
  position: raw.position,
  tournaments: raw.tournaments.map((t) => ({
    id: t.id,
    name: t.name,
    startsAt: t.starts_at ? new Date(t.starts_at) : null,
    position: t.position,
  })),
});

export async function fetchRefereeCard(tournamentId: string, userId: string): Promise<RefereeCard> {
  return toCard(await getJson<RawRefereeCard>(`/api/tournaments/${tournamentId}/referees/${userId}/`, 'Карточка судьи'));
}

/** Сменить должность судьи в турнире. Занятую единственную сервер не даст. */
export async function changeRefereePosition(
  tournamentId: string,
  userId: string,
  position: RefereePosition,
): Promise<RefereeCard> {
  const res = await fetch(`/api/tournaments/${tournamentId}/referees/${userId}/`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ position }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { detail?: string }).detail || 'Не сохранено (' + res.status + ')');
  return toCard(body as RawRefereeCard);
}

/** Убрать судью из коллегии турнира; в других турнирах он остаётся. */
export async function removeReferee(tournamentId: string, userId: string): Promise<void> {
  const res = await fetch(`/api/tournaments/${tournamentId}/referees/${userId}/`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { detail?: string };
    throw new Error(body.detail || 'Не убрано (' + res.status + ')');
  }
}

// ─── Приём заявок судей ✳ (29.10.2026) ───────────────────────────────────────

export type ApplicationStatus = 'pending' | 'accepted' | 'rejected';

/** Заявка судьи на турнир: отмеченные должности по старшинству и решение;
 *  назначенная должность — у принятой. */
export type RefereeApplication = {
  id: string;
  userId: string;
  name: string;
  email: string | null;
  positions: RefereePosition[];
  status: ApplicationStatus;
  position: RefereePosition | null;
  createdAt: Date;
};

type RawApplication = Omit<RefereeApplication, 'userId' | 'createdAt'> & { user_id: string; created_at: string };

const toApplication = (a: RawApplication): RefereeApplication => ({
  id: a.id,
  userId: a.user_id,
  name: a.name,
  email: a.email,
  positions: a.positions,
  status: a.status,
  position: a.position,
  createdAt: new Date(a.created_at),
});

async function send<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { detail?: string })?.detail || 'Не выполнено (' + res.status + ')');
  return data as T;
}

/** Чей приём заявок: судей стола или игроков. */
export type RecruitmentOf = 'referees' | 'players';
/** Должности бригады, у каждой свой переключатель приёма заявок ✳ (07.12.2026). */
export const BRIGADE_POSITIONS = ['chief_referee', 'deputy_chief_referee', 'chief_secretary'] as const;
export type BrigadeRecruitment = { positions: string[]; until: string | null; active: string[] };

/** Приём заявок на должности бригады: какие принимают и общий срок (`until: null` — без срока). */
export async function setBrigadeRecruitment(id: string, change: { positions?: string[]; until?: string | null }): Promise<TournamentSummary> {
  return toSummary(await send<Raw>(`/api/tournaments/${id}/brigade-recruitment/`, 'PATCH', change));
}

/** Открыть или закрыть приём заявок, задать срок (`until: null` — без срока).
 *  Председатель ГСК и администратор. */
export async function setRecruitment(
  id: string,
  of: RecruitmentOf,
  change: { open?: boolean; until?: string | null },
): Promise<TournamentSummary> {
  const path = of === 'referees' ? 'referee-recruitment' : 'player-recruitment';
  return toSummary(await send<Raw>(`/api/tournaments/${id}/${path}/`, 'PATCH', change));
}

/** «Без судей стола» ✳ (07.12.2026): включить или выключить у турнира. */
export async function setNoTableReferees(id: string, value: boolean): Promise<TournamentSummary> {
  return toSummary(await send<Raw>(`/api/tournaments/${id}/update/`, 'PATCH', { no_table_referees: value }));
}

/** Убрать спортсмена из турнира (пока турнир не начат). */
export async function removeParticipant(id: string, participantId: number): Promise<void> {
  await send(`/api/tournaments/${id}/participants/${participantId}/remove/`, 'DELETE');
}

export async function fetchRefereeApplications(id: string): Promise<RefereeApplication[]> {
  return (await getJson<RawApplication[]>(`/api/tournaments/${id}/referee-applications/`, 'Заявки судей')).map(
    toApplication,
  );
}

/** Своя заявка судьи на турнир; не подавал — null. */
export async function fetchMyRefereeApplication(id: string): Promise<RefereeApplication | null> {
  const raw = await getJson<{ application: RawApplication | null }>(
    `/api/tournaments/${id}/referee-applications/my/`,
    'Заявка',
  );
  return raw.application ? toApplication(raw.application) : null;
}

export async function applyAsReferee(id: string, positions: RefereePosition[]): Promise<RefereeApplication> {
  return toApplication(await send<RawApplication>(`/api/tournaments/${id}/referee-applications/my/`, 'POST', { positions }));
}

export async function withdrawRefereeApplication(id: string): Promise<void> {
  await send(`/api/tournaments/${id}/referee-applications/my/`, 'DELETE');
}

/** Решение председателя: назначить на должность из заявки или отклонить. */
export async function decideRefereeApplication(
  id: string,
  applicationId: string,
  decision: { accept: RefereePosition } | 'reject',
): Promise<RefereeApplication> {
  const url = `/api/tournaments/${id}/referee-applications/${applicationId}/`;
  const raw =
    decision === 'reject'
      ? await send<RawApplication>(url + 'reject/', 'POST')
      : await send<RawApplication>(url + 'accept/', 'POST', { position: decision.accept });
  notifyApplications();
  return toApplication(raw);
}

// Решили заявку — пересчитывают все, кто показывает число ждущих (значок у
// «Заявок» в сайдбаре живёт отдельно от таблицы заявок).
const applicationListeners = new Set<() => void>();
const notifyApplications = () => applicationListeners.forEach((l) => l());

/** Сколько заявок судей ждут решения; `enabled = false` — не спрашивать (у
 *  главного судьи «Судей» нет, сервер ему заявки не отдаёт). */
export function usePendingRefereeApplications(id: string, enabled: boolean): number {
  const r = useAsync(
    () => (enabled ? fetchRefereeApplications(id) : Promise.resolve([] as RefereeApplication[])),
    id + ':' + enabled,
  );
  const { reload } = r;
  useEffect(() => {
    applicationListeners.add(reload);
    return () => void applicationListeners.delete(reload);
  }, [reload]);
  return (r.data ?? []).filter((a) => a.status === 'pending').length;
}

// ── Публикация ✳ (30.11.2026, TZ.md §4.3) ─────────────────────────────────────

/** Поле сведений в изменениях — имя поля ответа турнира; `template` — название вида. */
export type PublicationChange = { field: string; before: unknown; after: unknown };
/** Опубликованное соревнование — то, что видит гость (`/competitions/<id>`) ✳ (30.11.2026): кабинет спортсмена
 *  строит по нему страницу турнира (состав, группы, матчи с расписанием). */
export type { Competition, CompetitionMatch, CompetitionParticipant } from '@/server/site/competition';
export async function fetchCompetition(id: string): Promise<import('@/server/site/competition').Competition> {
  return getJson(`/api/site/competitions/${id}/`, 'Соревнование');
}
export const useCompetition = (id: string) => useAsync(() => fetchCompetition(id), 'competition:' + id);

/** Неопубликованное в календаре ✳ (30.11.2026): черновик или опубликованный турнир с правкой, и что изменилось. */
export type PendingPublication = { id: string; name: string; startsAt: Date | null; draft: boolean; changes: PublicationChange[] };
type RawPending = { id: string; name: string; starts_at: string | null; draft: boolean; changes: PublicationChange[] };
const toPending = (r: RawPending): PendingPublication => ({ id: r.id, name: r.name, startsAt: r.starts_at ? new Date(r.starts_at) : null, draft: r.draft, changes: r.changes });

export async function fetchPendingPublications(): Promise<PendingPublication[]> {
  return (await getJson<RawPending[]>('/api/tournaments/publish/', 'Публикация')).map(toPending);
}

/** Опубликовать неопубликованное из календаря: всё или только `ids`; `note` — комментарий к версиям. */
export async function publishCalendar(note: string, ids?: string[]): Promise<{ published: number; pending: PendingPublication[] }> {
  const res = await fetch('/api/tournaments/publish/', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ids ? { note, ids } : { note }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { detail?: string }).detail ?? 'Не опубликовано (' + res.status + ')');
  const b = body as { published: number; pending: RawPending[] };
  return { published: b.published, pending: b.pending.map(toPending) };
}

/** Есть ли у турнира то, что ждёт публикации (черновик или правка), — для того, кто может публиковать. */
export const awaitsPublication = (t: { canPublish: boolean; publication: unknown; hasUnpublishedChanges: boolean | null }) =>
  t.canPublish && (!t.publication || !!t.hasUnpublishedChanges);

/** Отменить турнир ✳ (30.11.2026, TZ.md §4.3): причина обязательна. */
export async function cancelTournament(id: string, reason: string): Promise<TournamentSummary> {
  return toSummary(await send<Raw>(`/api/tournaments/${id}/cancel/`, 'POST', { reason }));
}

/** Перенести: новый день начала (`ГГГГ-ММ-ДД`, время — полдень, как в «Сведениях»), окончание, причина. */
export async function postponeTournament(id: string, startsOn: string, endsOn: string | null, reason: string): Promise<TournamentSummary> {
  const [y, m, d] = startsOn.split('-').map(Number);
  return toSummary(await send<Raw>(`/api/tournaments/${id}/postpone/`, 'POST', { starts_at: new Date(y, m - 1, d, 12).toISOString(), ends_at: endsOn, reason }));
}


export const useRefereeApplications = (id: string) => useAsync(() => fetchRefereeApplications(id), id);
export const useMyRefereeApplication = (id: string, initial?: RefereeApplication | null) => useAsync(() => fetchMyRefereeApplication(id), id, undefined, initial);

/** Турнир и заявка судьи со страницы, собранной сервером ✳ (27.12.2026, `server/tournaments/refereePage`). */
export type RefereePageData = { roles: { kind: string; scope_id?: string | null }[]; tournament?: unknown; application?: unknown };
export function useRefereePage(id: string, page: RefereePageData | null) {
  const [first] = useState(() => ({
    tournament: page?.tournament ? toSummary(page.tournament as Raw) : undefined,
    application: page?.application === undefined ? undefined : page.application ? toApplication(page.application as RawApplication) : null,
  }));
  // Ключ свой: в общем кэше турнира лежат живые сведения кабинета, а судье — опубликованные.
  const tournament = useAsync(() => fetchTournament(id, true), id, undefined, first.tournament);
  return { tournament, application: first.application };
}

// ─── Расписание ✳ (30.10.2026) ──────────────────────────────────────────────
// Строит и правит главный судья турнира (черновик → отправка), остальные видят.

/** Человек расписания; фото — у игроков матча рядом с фамилией. */
export type SchedulePerson = { id: string; name: string; avatar?: string | null; sex?: string; members?: { id: string; name: string; avatar: string | null; sex: string }[] };
/** Игровой день ✳ (30.10.2026): дата `ГГГГ-ММ-ДД` и часы `ЧЧ:ММ` — у каждого свои. */
export type PlayDay = { date: string; start: string; end: string };
export type ScheduleSettings = { tables: number; matchMinutes: number; days: PlayDay[] };
export type ScheduledMatch = {
  /** Матч плей-офф — с отрицательным номером ✳ (30.11.2026): у матчей групп и сетки свои счётчики. */
  id: number;
  /** Матч группы или плей-офф по итогам групп ✳ (30.11.2026); у плей-офф `group` = 0, `groupName` — круг. */
  stage: 'group' | 'playoff';
  group: number;
  groupName: string;
  round: number | null;
  number: number;
  player1: SchedulePerson;
  player2: SchedulePerson;
  referee: SchedulePerson | null;
  table: number | null;
  /** Начало; у матча без времени — null. */
  scheduledAt: Date | null;
  status: string;
  /** Партии со стороны игрока 1; у несыгранного — null. */
  score1: number | null;
  score2: number | null;
  /** Победитель (id); у неявки он есть, счёт условный. */
  winner: string | null;
  isWalkover: boolean;
  /** Вызов пары на стол ✳ (09.12.2026, flows/06 Э6.6): когда; «без судьи» — счёт вносит главный судья. */
  calledAt: Date | null;
  noReferee: boolean;
};

/** Итог игрока в группе: место, очки (победа 2, поражение 1, неявка 0), победы,
 *  поражения, разница партий. */
export type GroupStanding = { place: number; points: number; wins: number; losses: number; diff: number };
/** Позиция карты плей-офф: метка «A1»; игрок — когда его группа сыграна. */
export type PlayoffSide = { label: string; player: SchedulePerson | null };
/** Карта плей-офф по итогам групп ✳ (30.10.2026): первый круг по посеву, дальше
 *  пустые матчи до финала; пропуск круга (`null`) проводит игрока дальше. */
export type PlayoffMap = {
  /** Выходят из группы — наше значение (QUESTIONS 10.2). */
  advance: number;
  rounds: number;
  /** Сетка заведена ✳ (30.11.2026) — у матча счёт, победитель (id) и состояние; до того — только места. */
  matches: {
    round: number;
    slot: number;
    a: PlayoffSide | null;
    b: PlayoffSide | null;
    score1?: number | null;
    score2?: number | null;
    winner?: string | null;
    status?: string;
  }[];
  /** Сетка «до двух поражений» ✳ (04.12.2026): встречи по разделам с номерами федерации (`matches` пуст). */
  kind?: 'double';
  sections?: SectionMatch<SchedulePerson>[];
};
export type SwapPerson = SchedulePerson & { placed: boolean; group: number | null; groupName: string | null };
export type Schedule = {
  discipline: Discipline;
  status: 'none' | 'draft' | 'final';
  playoff: PlayoffMap;
  /** Править черновик — главный судья и главный секретарь ✳ (24.11.2026), пока не отправлено. */
  canEdit: boolean;
  /** Утвердить (запереть и начать турнир) или вернуть с замечанием — председатель ГСК ✳ (01.12.2026), когда прислано. */
  canApprove: boolean;
  /** Отправлено на согласование ГСК — когда; правка черновика отзывает. */
  submittedAt: string | null;
  /** «На согласование» — собравший (главный судья, секретарь с разрешения), пока не отправлено. */
  canSubmit: boolean;
  /** Замечание ГСК к возвращённому расписанию. */
  returnNote: string | null;
  /** Смотрящий ведёт ход турнира сейчас — у него полномочия главного судьи (правка счёта). */
  canRun: boolean;
  /** Править подтверждённый счёт ✳ (30.11.2026): до закрытия протокола — держатель полномочий, после — только
   *  главный судья, после завершения — никто. */
  canCorrect: boolean;
  /** Внести счёт несыгранного матча — у турнира «без судей стола» главному судье и секретарю ✳ (07.12.2026). */
  canEnter: boolean;
  /** Вызывать пары на стол ✳ (09.12.2026): ведущий ход турнира, а без передачи полномочий — и главный секретарь. */
  canCall: boolean;
  /** Турнир «без судей стола» ✳ (07.12.2026): колонки и подписи судьи стола не нужны. */
  noTableReferees: boolean;
  settings: ScheduleSettings;
  /** Игроки группы — по посеву, с итогом. */
  groups: { id: number; name: string; players: (SchedulePerson & { standing: GroupStanding })[] }[];
  matches: ScheduledMatch[];
  /** Судьи стола — кого можно поставить на матч. */
  referees: SchedulePerson[];
  /** Идёт жеребьёвка групп ✳ (30.12.2026) — у того, кто собирает расписание; иначе null. */
  draw: GroupDraw | null;
  /** Группы черновика собраны жребием. */
  drawn: boolean;
  /** Подгруппы сыграны — пора тянуть финал. */
  finalDue: boolean;
  /** Состав для сборки расписания ✳ (31.12.2026) — у того, кто его собирает, пока расписания нет. */
  squad: Squad | null;
  /** Участники, которых нет в черновике ✳ 27.12.2026: добавлены после сборки и не допущены врачом. */
  leftOut: { missing: SchedulePerson[]; waiting: SchedulePerson[] };
  /** Кого можно поменять местами или заменить ✳ (31.12.2026): ещё не играли; `placed: false` — в расписании их нет. */
  swap: SwapPerson[];
  /** Способ ✳ (03.11.2026): «» — не выбран, «manual» — результаты вручную, без расписания. */
  mode: '' | 'manual';
  /** Можно ли выбрать «вручную» и вносить матчи (главный судья, председатель, администратор). */
  canManual: boolean;
  /** Можно ли собрать расписание — главному судье, пока способ не «вручную». */
  canBuild: boolean;
  /** Матчи, внесённые вручную, по порядку ввода. */
  manualMatches: ManualMatch[];
  /** Участники турнира — из кого выбрать пару при ручном вводе. */
  players: SchedulePerson[];
  /** Матч до N побед — граница счёта при ручном вводе. */
  gamesToWin: number;
  /** Можно ли завершить турнир (вручную, есть матчи, ещё не завершён) ✳ 03.11.2026. */
  canFinish: boolean;
  /** Можно ли вернуть турнир из завершённых — только последний завершённый ✳ 12.11.2026. */
  canUnfinish: boolean;
  tournamentStatus: TournamentStatus;
  /** После завершения — изменение рейтинга участников по турниру. */
  ratingChanges: RatingChange[];
};

/** Экран жеребьёвки: кто тянет, сколько карт перед каждым, группы или сетка — как стоят. */
export type GroupDraw = {
  /** Состав турнира поменялся после начала — продолжить нельзя. */
  stale: boolean;
  done: boolean;
  /** Группы, подгруппы, места сетки или финала после подгрупп. */
  kind: 'groups' | 'pools' | 'bracket' | 'final';
  /** Что тянут: «2-е место в группе», «Посев 5–8». */
  heading: string | null;
  /** Подпись на карте: «Группа», «Подгруппа», «Позиция». */
  card: string;
  /** Сколько ещё не на местах. */
  left: number;
  queue: (SchedulePerson & { region: string; rating: number | null; cards: number })[];
  last: string | null;
  groups: { name: string; players: (SchedulePerson & { region: string })[] }[];
  /** Сетка частями: позиция листа и кто на ней; `bye` — соперника не будет. */
  bracket: { title: string; slots: { position: number; player: (SchedulePerson & { region: string }) | null; bye: boolean }[] }[];
};

/** Изменение рейтинга участника по турниру: было, изменение, стало. */
export type RatingChange = { player: SchedulePerson; before: number; delta: number; after: number };

/** Матч, внесённый вручную: пара и счёт в партиях, победитель. */
export type ManualMatch = {
  id: number;
  number: number;
  player1: SchedulePerson;
  player2: SchedulePerson;
  /** `null` — итог без счёта ✳ (27.11.2026). */
  score1: number | null;
  score2: number | null;
  winner: string | null;
  /** Идёт ли матч в рейтинг: итог без счёта — нет. */
  rated: boolean;
};

type RawSchedule = Omit<
  Schedule,
  | 'canEdit' | 'canApprove' | 'submittedAt' | 'canSubmit' | 'returnNote' | 'canRun' | 'canCorrect' | 'canEnter' | 'canCall' | 'noTableReferees' | 'settings' | 'matches' | 'canManual' | 'canBuild'
  | 'leftOut' | 'swap' | 'squad' | 'manualMatches' | 'gamesToWin' | 'canFinish' | 'canUnfinish' | 'tournamentStatus' | 'ratingChanges'
> & {
  discipline?: Discipline;
  can_approve?: boolean;
  submitted_at?: string | null;
  can_submit?: boolean;
  return_note?: string | null;
  can_run?: boolean;
  can_correct?: boolean;
  can_enter?: boolean;
  can_call?: boolean;
  no_table_referees?: boolean;
  draw?: GroupDraw | null;
  drawn?: boolean;
  final_due?: boolean;
  left_out?: Schedule['leftOut'];
  swap?: (SchedulePerson & { placed: boolean; group: number | null; group_name: string | null })[];
  squad?: Squad | null;
  games_to_win: number;
  can_finish: boolean;
  can_unfinish?: boolean;
  tournament_status: TournamentStatus;
  rating_changes: { player: SchedulePerson; before: string; delta: string; after: string }[];
  can_edit: boolean;
  can_manual: boolean;
  can_build: boolean;
  manual_matches: ManualMatch[];
  settings: { tables: number; match_minutes: number; days: PlayDay[] };
  matches: (Omit<ScheduledMatch, 'groupName' | 'scheduledAt' | 'isWalkover' | 'stage' | 'calledAt' | 'noReferee'> & {
    stage?: 'group' | 'playoff';
    group_name: string;
    scheduled_at: string | null;
    is_walkover: boolean;
    called_at?: string | null;
    no_referee?: boolean;
  })[];
};

const toSchedule = (r: RawSchedule): Schedule => ({
  discipline: r.discipline ?? 'singles',
  status: r.status,
  playoff: r.playoff,
  canEdit: r.can_edit,
  canApprove: r.can_approve ?? false,
  submittedAt: r.submitted_at ?? null,
  canSubmit: r.can_submit ?? false,
  returnNote: r.return_note ?? null,
  canRun: r.can_run ?? false,
  canCorrect: r.can_correct ?? false,
  canEnter: r.can_enter ?? false,
  canCall: r.can_call ?? false,
  noTableReferees: r.no_table_referees ?? false,
  settings: {
    tables: r.settings.tables,
    matchMinutes: r.settings.match_minutes,
    days: r.settings.days,
  },
  groups: r.groups,
  matches: r.matches.map((m) => ({
    id: m.id,
    stage: m.stage ?? 'group',
    group: m.group,
    groupName: m.group_name,
    round: m.round,
    number: m.number,
    player1: m.player1,
    player2: m.player2,
    referee: m.referee,
    table: m.table,
    scheduledAt: m.scheduled_at ? new Date(m.scheduled_at) : null,
    status: m.status,
    score1: m.score1,
    score2: m.score2,
    winner: m.winner,
    isWalkover: m.is_walkover,
    calledAt: m.called_at ? new Date(m.called_at) : null,
    noReferee: m.no_referee ?? false,
  })),
  referees: r.referees,
  draw: r.draw ?? null,
  drawn: r.drawn ?? false,
  finalDue: r.final_due ?? false,
  leftOut: r.left_out ?? { missing: [], waiting: [] },
  swap: (r.swap ?? []).map(({ group_name, ...p }) => ({ ...p, groupName: group_name })),
  squad: r.squad ?? null,
  mode: r.mode ?? '',
  canManual: r.can_manual,
  canBuild: r.can_build,
  manualMatches: r.manual_matches ?? [],
  players: r.players ?? [],
  gamesToWin: r.games_to_win ?? 3,
  canFinish: r.can_finish ?? false,
  canUnfinish: r.can_unfinish ?? false,
  tournamentStatus: r.tournament_status,
  ratingChanges: (r.rating_changes ?? []).map((c) => ({
    player: c.player,
    before: Number(c.before),
    delta: Number(c.delta),
    after: Number(c.after),
  })),
});

const scheduleUrl = (id: string, tail = '') => `/api/tournaments/${id}/schedule/${tail}`;

export async function fetchSchedule(id: string): Promise<Schedule> {
  return toSchedule(await getJson<RawSchedule>(scheduleUrl(id), 'Расписание'));
}

/** Сформировать черновик заново по параметрам. */
export async function buildSchedule(id: string, s: ScheduleSettings): Promise<Schedule> {
  return toSchedule(
    await send<RawSchedule>(scheduleUrl(id, 'build/'), 'POST', settingsBody(s)),
  );
}

/** Перенести игрока в другую группу — пары и время пересчитываются. */
const settingsBody = (s: ScheduleSettings) => ({ tables: s.tables, match_minutes: s.matchMinutes, days: s.days });
const drawAct = async (id: string, body: Record<string, unknown>) => toSchedule(await send<RawSchedule>(scheduleUrl(id, 'draw/'), 'POST', body));
/** Жеребьёвка групп ✳ (30.12.2026): начать с параметрами расписания, открыть карту, дотянуть за оставшихся, отменить. */
export const startDraw = (id: string, s: ScheduleSettings) => drawAct(id, { act: 'start', ...settingsBody(s) });
export const pickCard = (id: string, userId: string, card: number) => drawAct(id, { act: 'pick', user_id: userId, card });
export const drawRest = (id: string) => drawAct(id, { act: 'rest' });
export const startFinalDraw = (id: string) => drawAct(id, { act: 'start' });
export const seatFinal = (id: string) => drawAct(id, { act: 'seat' });
export const dropDraw = (id: string) => drawAct(id, { act: 'drop' });
/** Черновик — прочь: снова на выборе системы, жребий тоже. */
export const resetSchedule = async (id: string) => toSchedule(await send<RawSchedule>(scheduleUrl(id, 'reset/'), 'POST'));

export async function moveScheduledPlayer(id: string, userId: string, groupId: number): Promise<Schedule> {
  return toSchedule(await send<RawSchedule>(scheduleUrl(id, 'move/'), 'POST', { user_id: userId, group_id: groupId }));
}

/** Поменять двоих местами или поставить `withId` на место `userId` ✳ (31.12.2026). */
export async function swapScheduled(id: string, userId: string, withId: string): Promise<Schedule> {
  return toSchedule(await send<RawSchedule>(scheduleUrl(id, 'swap/'), 'POST', { user_id: userId, with_id: withId }));
}

/** Время, стол, судья матча; занятых в то же время сервер не даст. */
export async function editScheduledMatch(
  id: string,
  matchId: number,
  change: { refereeId?: string; table?: number; scheduledAt?: Date },
): Promise<Schedule> {
  return toSchedule(
    await send<RawSchedule>(scheduleUrl(id, `matches/${matchId}/`), 'PATCH', {
      referee_id: change.refereeId,
      table: change.table,
      scheduled_at: change.scheduledAt?.toISOString(),
    }),
  );
}

/** Выбрать «вручную» или вернуться к выбору (пока матчей нет) ✳ 03.11.2026. */
export async function setManualResults(id: string, on: boolean): Promise<Schedule> {
  return toSchedule(await send<RawSchedule>(scheduleUrl(id, 'manual/'), 'POST', { on }));
}

/** Внести матч вручную: кто с кем и счёт в партиях — или ✳ (27.11.2026)
    только победителя (`winner`): такой итог в рейтинг не идёт. */
export async function addManualMatch(
  id: string,
  m: { a: string; b: string; scoreA: number; scoreB: number } | { a: string; b: string; winner: string },
): Promise<Schedule> {
  const body = 'winner' in m ? { a: m.a, b: m.b, winner: m.winner } : { a: m.a, b: m.b, score_a: m.scoreA, score_b: m.scoreB };
  return toSchedule(await send<RawSchedule>(scheduleUrl(id, 'manual/matches/'), 'POST', body));
}

/** Убрать матч, внесённый вручную. */
export async function removeManualMatch(id: string, matchId: number): Promise<Schedule> {
  return toSchedule(await send<RawSchedule>(scheduleUrl(id, `manual/matches/${matchId}/`), 'DELETE'));
}

/** Завершить турнир, внесённый вручную, — и пересчитать рейтинг участников. */
export async function finishManualResults(id: string): Promise<Schedule> {
  return toSchedule(await send<RawSchedule>(scheduleUrl(id, 'manual/finish/'), 'POST'));
}

/** Вернуть последний завершённый турнир: рейтинг откатывается, матчи снова правятся. */
export async function unfinishManualResults(id: string): Promise<Schedule> {
  return toSchedule(await send<RawSchedule>(scheduleUrl(id, 'manual/unfinish/'), 'POST'));
}

/** «Утвердить» — председатель ГСК ✳ (01.12.2026): расписание и состав запираются, турнир начинается. */
export async function finalizeSchedule(id: string): Promise<Schedule> {
  return toSchedule(await send<RawSchedule>(scheduleUrl(id, 'finalize/'), 'POST'));
}

/** «На согласование» председателю ГСК ✳ (01.12.2026) — собравший расписание. */
export async function submitSchedule(id: string): Promise<Schedule> {
  return toSchedule(await send<RawSchedule>(scheduleUrl(id, 'submit/'), 'POST'));
}

/** Председатель ГСК возвращает расписание с замечанием. */
export async function returnSchedule(id: string, note: string): Promise<Schedule> {
  return toSchedule(await send<RawSchedule>(scheduleUrl(id, 'return/'), 'POST', { note }));
}

/** Последнее прочитанное расписание — между переходами по вкладкам (точка «ждёт действия» не мигает) ✳ 01.12.2026. */
const SCHEDULES = new Map<string, Schedule>();
export const useSchedule = (id: string) => useAsync(() => fetchSchedule(id), id, SCHEDULES);

// ── итоговый протокол ✳ (30.11.2026, TZ §4.8, flows/06 Э6.7) ───────────────────

/** Сыгран не весь турнир · сыгран · закрыт, идут сутки на правку · закрыт окончательно (рейтинг пересчитан). */
export type ProtocolState = 'playing' | 'played' | 'closed' | 'final';
/** Правка счёта из журнала: матч («A · М3», «Финал · М1»), новый счёт, основание, кто и когда. */
export type ProtocolCorrection = { match: string; player1: string; player2: string; score1: number | null; score2: number | null; reason: string; by: string; at: string };
export type TournamentProtocol = {
  state: ProtocolState;
  /** Закрыть может только главный судья и только сыгранный турнир. */
  canClose: boolean;
  /** Закрытый — утвердить сразу, не дожидаясь суток ✳ (27.12.2026, администратор). */
  canApprove: boolean;
  closedAt: Date | null;
  closedBy: string | null;
  /** До какого времени идёт правка — сутки после закрытия. */
  editableUntil: Date | null;
  isRating: boolean;
  corrections: ProtocolCorrection[];
  /** После завершения — изменение рейтинга участников. */
  ratingChanges: RatingChange[];
  /** Итоговые места ✳ (01.12.2026): сетка, потом группы; призовые делятся (3-е — двоим). */
  placings: Placing[];
};
export type Placing = {
  /** `null` — турнир мест не даёт (матчи внесены списком). */
  place: number | null;
  player: { id: string; name: string; avatar: string | null; region: string; sex: string; figure: string | null };
  wins: number;
  losses: number;
};
type RawProtocol = {
  state: ProtocolState;
  can_close: boolean;
  can_approve?: boolean;
  closed_at: string | null;
  closed_by: string | null;
  editable_until: string | null;
  is_rating: boolean;
  corrections: ProtocolCorrection[];
  rating_changes: { player: SchedulePerson; before: string; delta: string; after: string }[];
  placings?: Placing[];
};
const toProtocol = (r: RawProtocol): TournamentProtocol => ({
  state: r.state,
  canClose: r.can_close,
  canApprove: r.can_approve ?? false,
  closedAt: r.closed_at ? new Date(r.closed_at) : null,
  closedBy: r.closed_by,
  editableUntil: r.editable_until ? new Date(r.editable_until) : null,
  isRating: r.is_rating,
  corrections: r.corrections,
  ratingChanges: r.rating_changes.map((c) => ({ player: c.player, before: Number(c.before), delta: Number(c.delta), after: Number(c.after) })),
  placings: r.placings ?? [],
});

export async function fetchProtocol(id: string): Promise<TournamentProtocol> {
  return toProtocol(await getJson<RawProtocol>(`/api/tournaments/${id}/protocol/`, 'Протокол'));
}

/** Закрыть итоговый протокол — главный судья; дальше сутки на правку, потом рейтинг. */
export async function closeProtocol(id: string): Promise<TournamentProtocol> {
  return toProtocol(await send<RawProtocol>(`/api/tournaments/${id}/protocol/close/`, 'POST'));
}

/** Утвердить закрытый протокол ✳ (27.12.2026) — администратор; турнир завершён, рейтинг пересчитан. */
export async function approveProtocol(id: string): Promise<TournamentProtocol> {
  return toProtocol(await send<RawProtocol>(`/api/tournaments/${id}/protocol/approve/`, 'POST'));
}

/** `enabled = false` — не грузить (вкладка «Протокол» только у ГСК и администратора ✳ 01.12.2026). */
/** Последний прочитанный протокол турнира — между переходами по вкладкам ✳ (01.12.2026): без него вкладка
 *  «Результаты» пропадала и появлялась при каждом переходе, пока протокол заново грузится. */
const PROTOCOLS = new Map<string, TournamentProtocol | null>();
export const useProtocol = (id: string, enabled = true) =>
  useAsync<TournamentProtocol | null>(() => (enabled ? fetchProtocol(id) : Promise.resolve(null)), 'protocol:' + id + (enabled ? '' : ':off'), PROTOCOLS);

// ── полномочия главного судьи ✳ (24.11.2026, flows/07–08) ─────────────────────

export type BrigadePerson = { id: string; name: string; position: string; positionLabel: string };
export type Authority = {
  /** У кого ход турнира сейчас; по умолчанию — главный судья. */
  holder: BrigadePerson | null;
  transferred: boolean;
  since: string | null;
  canRun: boolean;
  canTransfer: boolean;
  canReturn: boolean;
  /** Кому можно передать — секретарь и заместитель турнира (только главному судье). */
  candidates: BrigadePerson[];
  log: { action: 'transfer' | 'return'; holder: string; by: string; at: string }[];
};
type RawPerson = { id: string; name: string; position: string; position_label: string };
type RawAuthority = {
  holder: RawPerson | null;
  transferred: boolean;
  since: string | null;
  can_run: boolean;
  can_transfer: boolean;
  can_return: boolean;
  candidates: RawPerson[];
  log: Authority['log'];
};
const toPerson = (p: RawPerson): BrigadePerson => ({ id: p.id, name: p.name, position: p.position, positionLabel: p.position_label });
const toAuthority = (r: RawAuthority): Authority => ({
  holder: r.holder ? toPerson(r.holder) : null,
  transferred: r.transferred,
  since: r.since,
  canRun: r.can_run,
  canTransfer: r.can_transfer,
  canReturn: r.can_return,
  candidates: r.candidates.map(toPerson),
  log: r.log,
});
const authorityUrl = (id: string) => `/api/tournaments/${id}/authority/`;

export async function fetchAuthority(id: string): Promise<Authority> {
  return toAuthority(await getJson<RawAuthority>(authorityUrl(id), 'Полномочия'));
}

export async function transferAuthority(id: string, userId: string): Promise<Authority> {
  return toAuthority(await send<RawAuthority>(authorityUrl(id), 'POST', { action: 'transfer', user_id: userId }));
}

export async function returnAuthority(id: string): Promise<Authority> {
  return toAuthority(await send<RawAuthority>(authorityUrl(id), 'POST', { action: 'return' }));
}

export const useAuthority = (id: string) => useAsync(() => fetchAuthority(id), id);

// ─── Допуск заявки ✳ (19.11.2026, ADMISSION.md) ─────────────────────────────

/** Вид заявителя из реестра сервера: «Спортсмен сам», «Старший тренер региона». */
export type ApplicantKind = { key: string; label: string };

/** Условия допуска турнира — правятся, пока нет заявок. */
export type Admission = {
  applicantKinds: string[];
  participantLimit: number | null;
  regionQuota: number | null;
  sex: TournamentSex;
  ratingMin: number | null;
  ratingMax: number | null;
  /** Флаги — только там, где их правят («Условия участия»); нет — не отправляются. */
  annualFeeRequired?: boolean;
  documentsRequired?: boolean;
};

export async function updateAdmission(id: string, a: Admission): Promise<TournamentSummary> {
  const res = await fetch(`/api/tournaments/${id}/update/`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      applicant_kinds: a.applicantKinds,
      participant_limit: a.participantLimit,
      region_quota: a.regionQuota,
      sex: a.sex,
      rating_min: a.ratingMin,
      rating_max: a.ratingMax,
      ...(a.annualFeeRequired === undefined ? {} : { annual_fee_required: a.annualFeeRequired }),
      ...(a.documentsRequired === undefined ? {} : { documents_required: a.documentsRequired }),
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const first = Object.values(body as Record<string, unknown>).flat()[0];
    throw new Error(typeof first === 'string' ? first : 'Не сохранено (' + res.status + ')');
  }
  return toSummary(body as Raw);
}

/** Система турнира с настройками — одна правка сведений ✳ (07.12.2026): выбор в шагах «Расписания». */
export async function setTournamentBracket(id: string, bracket: BracketSettings): Promise<TournamentSummary> {
  const res = await fetch(`/api/tournaments/${id}/update/`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bracketBody(bracket)),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const first = Object.values(body as Record<string, unknown>).flat()[0];
    throw new Error(typeof first === 'string' ? first : 'Не сохранено (' + res.status + ')');
  }
  return toSummary(body as Raw);
}

/** Параметры расписания до сборки ✳ (30.12.2026): «Сведения» и шаги мастера; уходит только изменённое — дни без правки идут за датами турнира. */
export async function saveScheduleSettings(id: string, next: ScheduleSettings, was: ScheduleSettings): Promise<void> {
  const body = {
    ...(next.tables !== was.tables ? { schedule_tables: next.tables } : {}),
    ...(next.matchMinutes !== was.matchMinutes ? { schedule_match_minutes: next.matchMinutes } : {}),
    ...(JSON.stringify(next.days) !== JSON.stringify(was.days) ? { schedule_days: next.days } : {}),
  };
  if (!Object.keys(body).length) return;
  const res = await fetch(`/api/tournaments/${id}/update/`, {
    method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (res.ok) return;
  const first = Object.values(((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>).flat()[0];
  throw new Error(typeof first === 'string' ? first : 'Не сохранено (' + res.status + ')');
}

/** Спортсмен на экране заявки: кандидат или уже заявленный. */
export type ApplicationAthlete = {
  id: string;
  name: string;
  region: string;
  birthYear: number | null;
  rating: number | null;
  /** Пол по рейтинговой карточке и фото — для аватара (заглушка своего пола без фото) ✳ 09.12.2026. */
  sex: string;
  avatar: string | null;
  /** Игроки пары или команды — у «кого я заявил» ✳ 30.12.2026. */
  members?: { id: string; name: string; avatar: string | null; sex: string }[];
  /** Допуск врача — только у «кого я заявил» ✳ 09.12.2026: `required` — у турнира есть врач; `status` — '' (ждёт),
   *  `admitted`, `denied`; `note` — причина недопуска. */
  medical?: { required: boolean; status: string; note: string };
  /** Годовой взнос ✳ (09.12.2026, TZ §9.2) — только в кандидатах турнира с флагом «годовой взнос» и заданным взносом
   *  года: `paid` · `review` (квитанция на проверке) · `unpaid`. Нет — взнос не требуется. */
  fee?: 'paid' | 'review' | 'unpaid' | 'free';
  feeYear?: number;
};

type RawAthlete = {
  id: string;
  name: string;
  region: string;
  birth_year: number | null;
  rating: string | null;
  sex?: string;
  avatar?: string | null;
  members?: ApplicationAthlete['members'];
  medical?: { required: boolean; status: string; note: string };
  fee?: 'paid' | 'review' | 'unpaid' | 'free';
  fee_year?: number;
};

const toAthlete = (a: RawAthlete): ApplicationAthlete => ({
  id: a.id,
  name: a.name,
  region: a.region,
  birthYear: a.birth_year,
  rating: num(a.rating),
  sex: a.sex ?? '',
  avatar: a.avatar ?? null,
  members: a.members,
  medical: a.medical,
  fee: a.fee,
  feeYear: a.fee_year,
});

/** Кого заявитель `as` может заявить и кто ещё не в турнире; поиск по имени. */
export async function fetchApplicationCandidates(id: string, as: string, q: string): Promise<ApplicationAthlete[]> {
  const params = new URLSearchParams({ as, q });
  return (await getJson<RawAthlete[]>(`/api/tournaments/${id}/applications/candidates/?${params}`, 'Кандидаты')).map(
    toAthlete,
  );
}

/** Кого я заявил на этот турнир. */
export async function fetchMyApplications(id: string): Promise<ApplicationAthlete[]> {
  return (await getJson<RawAthlete[]>(`/api/tournaments/${id}/applications/mine/`, 'Заявленные')).map(toAthlete);
}

/** Отказ в допуске: общий текст и причины по спортсменам (`athleteId` пусто —
 *  про заявку целиком, например предел участников). */
export class ApplicationRefused extends Error {
  constructor(
    message: string,
    readonly errors: { athleteId: string | null; name: string | null; detail: string }[],
    /** Чей отказ, когда заявка на несколько разрядов: id разряда. */
    readonly event: string | null = null,
  ) {
    super(message);
    this.name = 'ApplicationRefused';
  }
}

/** Подать заявку списком: все встают в состав или никто. */
export const submitApplication = (id: string, as: string, athleteIds: string[]) => apply(id, { as, athlete_ids: athleteIds });

/** Парам и командам — сторонами ✳ 30.12.2026. */
export const submitSides = (id: string, as: string, sides: { title: string; athleteIds: string[] }[]) =>
  apply(id, { as, sides: sides.map((s) => ({ title: s.title, athlete_ids: s.athleteIds })) });

/** Разряд в заявке: заявлен ли уже, и если заявить нельзя — почему. */
export type EventEntry = EventKind & { id: string; entered: boolean; closed: string | null; /** Приём заявок до (включительно); null — без срока. */ until: string | null };

/** Разряды турнира для заявителя `as` ✳ 30.12.2026. */
export const useEventEntries = (id: string, as: string, enabled: boolean) =>
  useAsync(() => (enabled ? getJson<EventEntry[]>(`/api/tournaments/${id}/entry/?as=${as}`, 'Разряды') : Promise.resolve([])), `${id}:${as}:${enabled}`);

/** Одна заявка на несколько разрядов: проходит целиком или не проходит. */
export const submitEntry = (id: string, as: string, entries: { id: string; sides: { title: string; athleteIds: string[] }[] }[]) =>
  apply(id, { as, entries: entries.map((e) => ({ id: e.id, sides: e.sides.map((s) => ({ title: s.title, athlete_ids: s.athleteIds })) })) }, 'entry');

async function apply(id: string, data: unknown, to: 'applications' | 'entry' = 'applications'): Promise<void> {
  const res = await fetch(`/api/tournaments/${id}/${to}/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (res.ok) return;
  const body = (await res.json().catch(() => ({}))) as {
    detail?: string;
    event?: string | null;
    errors?: { athlete_id: string | null; name: string | null; detail: string }[];
  };
  throw new ApplicationRefused(
    body.detail || 'Заявка не подана (' + res.status + ')',
    (body.errors ?? []).map((e) => ({ athleteId: e.athlete_id, name: e.name, detail: e.detail })),
    body.event ?? null,
  );
}

/** Отозвать заявленного: только своего и пока приём открыт — решает сервер. */
export async function withdrawApplication(id: string, athleteId: string): Promise<void> {
  const res = await fetch(`/api/tournaments/${id}/applications/${athleteId}/`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (res.ok) return;
  const body = (await res.json().catch(() => ({}))) as { detail?: string };
  throw new Error(body.detail || 'Не отозван (' + res.status + ')');
}

/* ── Допуск врача соревнований ✳ (22.11.2026, flows/18 Э18.3) ─────────── */

export type MedicalStatus = '' | 'admitted' | 'denied';
export const MEDICAL_LABEL: Record<MedicalStatus, string> = { '': 'Не решено', admitted: 'Допущен', denied: 'Не допущен' };
export type MedicalRow = { userId: string; name: string; avatar: string | null; sex: string; region: string; birthYear: number | null; status: MedicalStatus; note: string; by: string; at: string | null };
export type MedicalAdmission = { doctor: string | null; required: boolean; canDecide: boolean; participants: MedicalRow[] };

type RawMedical = {
  doctor: string | null;
  required: boolean;
  can_decide: boolean;
  participants: { user_id: string; name: string; avatar: string | null; sex: string; region: string; birth_year: number | null; status: MedicalStatus; note: string; by: string; at: string | null }[];
};
const toMedical = (r: RawMedical): MedicalAdmission => ({
  doctor: r.doctor,
  required: r.required,
  canDecide: r.can_decide,
  participants: r.participants.map((p) => ({ userId: p.user_id, name: p.name, avatar: p.avatar ?? null, sex: p.sex ?? '', region: p.region, birthYear: p.birth_year, status: p.status, note: p.note, by: p.by, at: p.at })),
});

/** Вызвать пару на стол ✳ (09.12.2026): с судьёй стола или «без судьи» (счёт вносит главный судья). */
export const callPair = (tournamentId: string, matchId: number, noReferee: boolean) =>
  send(`/api/tournaments/${tournamentId}/group-matches/${matchId}/scoring/`, 'POST', { action: 'call', no_referee: noReferee });

export async function fetchMedical(tournamentId: string): Promise<MedicalAdmission> {
  return toMedical(await getJson<RawMedical>(`/api/tournaments/${tournamentId}/medical/`, 'Допуск'));
}

/** Решение врача: допущен, не допущен (с причиной) или снять решение (`''`). */
export async function decideMedical(tournamentId: string, userId: string, status: MedicalStatus, note = ''): Promise<MedicalAdmission> {
  return toMedical(await send<RawMedical>(`/api/tournaments/${tournamentId}/medical/`, 'POST', { user_id: userId, status, note }));
}

/* ── Счёт судьёй стола ✳ (22.11.2026, flows/09 Э9.2–Э9.5; back `tournaments/scoring.py`) ──
   Матч группы по партиям: судья стола вносит партию за партией (сразу видно
   всем), счёт матча — из партий; «Подтвердить результат» — когда матч решён.
   Короткий путь — только итог матча. После подтверждения правит главный судья. */

export type MatchStatus = 'pending' | 'in_progress' | 'score_proposed' | 'finished';

export type ScoringPlayer = {
  id: string;
  name: string;
  avatar: string | null;
  region: string;
  /** Пол — для заглушки фигуры; пусто, если не внесён. */
  sex: '' | 'm' | 'f';
  /** Фигура по пояс из профиля сборной; нет — заглушка своего пола. */
  figure: string | null;
  /** Игроки пары или команды ✳ 30.12.2026. */
  members?: { id: string; name: string; avatar: string | null; sex: string }[];
};

export type ScoringMatch = {
  id: number;
  tournament: { id: string; name: string };
  group: string;
  round: number | null;
  table: number | null;
  scheduledAt: string | null;
  status: MatchStatus;
  gamesToWin: number;
  discipline: Discipline;
  player1: ScoringPlayer;
  player2: ScoringPlayer;
  /** Партии со стороны игрока 1; пусто у матча, записанного итогом. */
  games: [number, number][];
  score1: number | null;
  score2: number | null;
  winnerId: string | null;
  isWalkover: boolean;
  resultBy: string;
  resultAt: string | null;
  canScore: boolean;
  canCorrect: boolean;
  /** Вызов на стол ✳ (09.12.2026): когда; «без судьи» — на столе нет судьи, счёт вносит главный судья. */
  calledAt: string | null;
  noReferee: boolean;
};

type RawScoring = {
  id: number;
  tournament: { id: string; name: string };
  group: string;
  round: number | null;
  table: number | null;
  scheduled_at: string | null;
  status: MatchStatus;
  games_to_win: number;
  discipline?: Discipline;
  player1: ScoringPlayer;
  player2: ScoringPlayer;
  games: [number, number][];
  score1: number | null;
  score2: number | null;
  winner_id: string | null;
  is_walkover: boolean;
  result_by: string;
  result_at: string | null;
  can_score: boolean;
  can_correct: boolean;
  called_at?: string | null;
  no_referee?: boolean;
};

const toScoring = (r: RawScoring): ScoringMatch => ({
  id: r.id,
  tournament: r.tournament,
  group: r.group,
  round: r.round,
  table: r.table,
  scheduledAt: r.scheduled_at,
  status: r.status,
  gamesToWin: r.games_to_win,
  discipline: r.discipline ?? 'singles',
  player1: r.player1,
  player2: r.player2,
  games: r.games ?? [],
  score1: r.score1,
  score2: r.score2,
  winnerId: r.winner_id,
  isWalkover: r.is_walkover,
  resultBy: r.result_by,
  resultAt: r.result_at,
  canScore: r.can_score,
  canCorrect: r.can_correct,
  calledAt: r.called_at ?? null,
  noReferee: r.no_referee ?? false,
});

/** Партия по правилам: до 11, при 10 : 10 — до разрыва в два (то же правило, что на сервере). */
/** Больше скольких очков у стороны быть не может при `other` у соперника ✳ (01.12.2026): до 11, при 10 : 10 —
 *  до разрыва в два (13 : 0 не бывает, 13 : 11 — бывает). */
export const gameCap = (other: number) => (other <= 9 ? 11 : other + 2);

export function validGame(a: number, b: number): boolean {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false;
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return hi === 11 ? lo <= 9 : hi > 11 && hi - lo === 2;
}

/** «Мой стол»: матчи, на которые судья посажен, в идущих турнирах. */
export async function fetchMyTable(): Promise<ScoringMatch[]> {
  const r = await getJson<{ matches: RawScoring[] }>('/api/tournaments/my-table/', 'Мой стол');
  return r.matches.map(toScoring);
}

export async function fetchScoring(tournamentId: string, matchId: string | number): Promise<ScoringMatch> {
  return toScoring(await getJson<RawScoring>(`/api/tournaments/${tournamentId}/group-matches/${matchId}/scoring/`, 'Матч'));
}

/** Командная встреча турнира ✳ 30.12.2026 (`…/team/`): составы, расстановки, личные встречи с партиями. */
export type TeamScoring = {
  id: number;
  group: string;
  round: number | null;
  table: number | null;
  started: boolean;
  finished: boolean;
  canLive: boolean;
  teamA: { name: string };
  teamB: { name: string };
  squadA: { id: string; name: string; avatar: string | null; sex: string; region: string }[];
  squadB: TeamScoring['squadA'];
  lineupA: string[];
  lineupB: string[];
  order: [number, number][];
  rules: { players: number; winsNeeded: number; gamesToWin: number };
  points: [number, number][][];
  rubbers: [number, number][];
  rubbersA: number;
  rubbersB: number;
};
type RawTeam = RawScoring & {
  started: boolean; can_live: boolean; squad_a: TeamScoring['squadA']; squad_b: TeamScoring['squadA']; lineup_a: string[]; lineup_b: string[];
  order: [number, number][]; rules: { players: number; wins_needed: number; games_to_win: number }; points: [number, number][][]; rubbers: [number, number][];
};
const toTeam = (r: RawTeam): TeamScoring => ({
  id: r.id, group: r.group, round: r.round, table: r.table, started: r.started, finished: r.status === 'finished', canLive: r.can_live,
  teamA: r.player1, teamB: r.player2, squadA: r.squad_a, squadB: r.squad_b, lineupA: r.lineup_a, lineupB: r.lineup_b, order: r.order,
  rules: { players: r.rules.players, winsNeeded: r.rules.wins_needed, gamesToWin: r.rules.games_to_win }, points: r.points, rubbers: r.rubbers,
  rubbersA: r.score1 ?? 0, rubbersB: r.score2 ?? 0,
});
const teamUrl = (tournamentId: string, matchId: string | number) => `/api/tournaments/${tournamentId}/group-matches/${matchId}/team/`;
export const fetchTeamScoring = async (tournamentId: string, matchId: string | number) => toTeam(await getJson<RawTeam>(teamUrl(tournamentId, matchId), 'Встреча'));
export const scoreTeam = async (tournamentId: string, matchId: string | number, body: object) => toTeam(await send<RawTeam>(teamUrl(tournamentId, matchId), 'POST', body));

export type ScoringAction =
  | { action: 'start' }
  | { action: 'game'; a: number; b: number }
  /** Счёт партии по номеру: правка сыгранной (или следующая) ✳ 23.11.2026. */
  | { action: 'set_game'; index: number; a: number; b: number }
  | { action: 'undo' }
  | { action: 'submit'; score1?: number; score2?: number }
  /** Правка подтверждённого — с основанием ✳ (30.11.2026), оно уходит в журнал счёта. */
  | { action: 'correct'; games?: [number, number][]; score1?: number; score2?: number; reason: string };

export async function scoreMatch(tournamentId: string, matchId: string | number, body: ScoringAction): Promise<ScoringMatch> {
  return toScoring(await send<RawScoring>(`/api/tournaments/${tournamentId}/group-matches/${matchId}/scoring/`, 'POST', body));
}

// ── профиль судьи ✳ (24.11.2026) ─────────────────────────────────────────────

export type RefereeHistoryRow = {
  tournament: { id: string; name: string; startsAt: string | null; endsAt: string | null; status: TournamentStatus; city: string };
  position: string;
  positionLabel: string;
  /** Подтверждённых матчей, отсуженных им судьёй стола в этом турнире. */
  matches: number;
};
export type RefereeProfile = {
  user: { id: string; name: string; email: string | null; avatar: string | null };
  isReferee: boolean;
  tournaments: number;
  asChief: number;
  matches: number;
  last: string | null;
  history: RefereeHistoryRow[];
};
type RawRefereeProfile = Omit<RefereeProfile, 'isReferee' | 'asChief' | 'history'> & {
  is_referee: boolean;
  as_chief: number;
  history: {
    tournament: { id: string; name: string; starts_at: string | null; ends_at: string | null; status: TournamentStatus; city: string };
    position: string;
    position_label: string;
    matches: number;
  }[];
};

export async function fetchRefereeProfile(userId: string): Promise<RefereeProfile> {
  const r = await getJson<RawRefereeProfile>(`/api/tournaments/referees/${userId}/profile/`, 'Профиль судьи');
  return {
    user: r.user,
    isReferee: r.is_referee,
    tournaments: r.tournaments,
    asChief: r.as_chief,
    matches: r.matches,
    last: r.last,
    history: r.history.map((h) => ({
      tournament: { id: h.tournament.id, name: h.tournament.name, startsAt: h.tournament.starts_at, endsAt: h.tournament.ends_at, status: h.tournament.status, city: h.tournament.city },
      position: h.position,
      positionLabel: h.position_label,
      matches: h.matches,
    })),
  };
}

export const useRefereeProfile = (userId: string) => useAsync(() => fetchRefereeProfile(userId), userId);

/* ── Кабинет спортсмена ✳ (30.11.2026, flows/14 Э14.3–Э14.5) ──────────── */

/** Моя заявка на турнир: решает сервер (`GET …/my-entry/`), экран только показывает. */
export type MyEntry = {
  entry: {
    enteredAs: string;
    enteredBy: { id: string; name: string } | null;
    byMe: boolean;
    joinedAt: string | null;
    medical: { required: boolean; status: MedicalStatus; note: string };
    canWithdraw: boolean;
    /** Моя пара или команда ✳ 30.12.2026. */
    side: { name: string; members: { id: string; name: string; avatar: string | null; sex: string }[] } | null;
  } | null;
  discipline: Discipline;
  selfAllowed: boolean;
  /** Кто подаёт заявку, строчными: «старший тренер региона». */
  applicantsLabel: string;
  canApply: boolean;
  /** Почему заявку сейчас не подать: приём закрыт, турнир начат, не опубликован. */
  closed: string | null;
  recruitment: { active: boolean; until: string | null };
};

type RawMyEntry = {
  entry: {
    entered_as: string;
    entered_by: { id: string; name: string } | null;
    by_me: boolean;
    joined_at: string | null;
    medical: { required: boolean; status: MedicalStatus; note: string };
    can_withdraw: boolean;
    side: NonNullable<MyEntry['entry']>['side'];
  } | null;
  discipline: Discipline;
  self_allowed: boolean;
  applicants_label: string;
  can_apply: boolean;
  closed: string | null;
  recruitment: { active: boolean; until: string | null };
};

export async function fetchMyEntry(id: string): Promise<MyEntry> {
  const r = await getJson<RawMyEntry>(`/api/tournaments/${id}/my-entry/`, 'Заявка');
  return {
    entry: r.entry && {
      enteredAs: r.entry.entered_as,
      enteredBy: r.entry.entered_by,
      byMe: r.entry.by_me,
      joinedAt: r.entry.joined_at,
      medical: r.entry.medical,
      canWithdraw: r.entry.can_withdraw,
      side: r.entry.side,
    },
    discipline: r.discipline,
    selfAllowed: r.self_allowed,
    applicantsLabel: r.applicants_label,
    canApply: r.can_apply,
    closed: r.closed,
    recruitment: r.recruitment,
  };
}

export const useMyEntry = (id: string) => useAsync(() => fetchMyEntry(id), id);

/** Подать заявку самому за себя — та же ручка, что у тренера, заявитель `self`. */
export const applySelf = (id: string, userId: string) => submitApplication(id, 'self', [userId]);

/** Соперник в «Моём матче»: рейтинг и личные встречи по рейтинговой истории. */
export type MatchOpponent = { id: string; name: string; rating: number | null; wins: number; losses: number };
export type MyMatch = ScoringMatch & { opponent: MatchOpponent | null };
export type MyMatches = { current: MyMatch | null; next: MyMatch | null; last: MyMatch | null };

type RawMyMatch = RawScoring & { opponent: { id: string; name: string; rating: string | null; wins: number; losses: number } | null };

const toMyMatch = (r: RawMyMatch | null): MyMatch | null =>
  r && { ...toScoring(r), opponent: r.opponent && { ...r.opponent, rating: num(r.opponent.rating) } };

/** Идёт, следующий и последний сыгранный матч вошедшего (`GET /api/tournaments/my-match/`). */
export async function fetchMyMatches(): Promise<MyMatches> {
  const r = await getJson<{ current: RawMyMatch | null; next: RawMyMatch | null; last: RawMyMatch | null }>('/api/tournaments/my-match/', 'Мои матчи');
  return { current: toMyMatch(r.current), next: toMyMatch(r.next), last: toMyMatch(r.last) };
}

/** «Мой матч» с опросом: счёт ведёт судья, партии появляются по мере записи (раз в 15 с, как «Столы»). */
export function useMyMatches(everyMs = 15_000) {
  const loaded = useAsync(fetchMyMatches, 'mine');
  const { reload } = loaded;
  useEffect(() => {
    const timer = window.setInterval(reload, everyMs);
    return () => window.clearInterval(timer);
  }, [reload, everyMs]);
  return loaded;
}

/** Фото турнира для карточек и шапки: по турниру всегда одно и то же, то же, что на сайте (`shared/lib/hallPhoto`). */
export { hallPhoto as tournamentPhoto } from '@/shared/lib/hallPhoto';

// ── Документы к заявке ✳ (09.12.2026; ADMISSION.md «Документы к заявке») ───────────────────────────────

/** Документ к заявке — у спортсмена (`athlete`), приложил заявитель (`applicant`) ✳ 09.12.2026. */
export type ApplicationDocument = { id: string; name: string; applicant: { id: string; name: string }; athlete: { id: string; name: string }; uploadedAt: string | null; url: string };
export type ApplicationDocuments = { required: boolean; canUpload: boolean; documents: ApplicationDocument[] };

const DOCS = (id: string) => `/api/tournaments/${id}/application-documents/`;

export async function fetchApplicationDocuments(id: string): Promise<ApplicationDocuments> {
  const res = await fetch(DOCS(id), { credentials: 'include' });
  const body = (await res.json().catch(() => ({}))) as ApplicationDocuments & { detail?: string };
  if (!res.ok) throw new Error(body.detail ?? `Ошибка (${res.status})`);
  return body;
}

export async function uploadApplicationDocument(id: string, athleteId: string, file: File): Promise<ApplicationDocument> {
  const form = new FormData();
  form.append('athlete', athleteId);
  form.append('file', file);
  const res = await fetch(DOCS(id), { method: 'POST', credentials: 'include', body: form });
  const body = (await res.json().catch(() => ({}))) as ApplicationDocument & { detail?: string };
  if (!res.ok) throw new Error(body.detail ?? `Ошибка (${res.status})`);
  return body;
}

export async function deleteApplicationDocument(id: string, docId: string): Promise<void> {
  const res = await fetch(DOCS(id) + docId + '/', { method: 'DELETE', credentials: 'include' });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { detail?: string };
    throw new Error(body.detail ?? `Ошибка (${res.status})`);
  }
}

export const useApplicationDocuments = (id: string, enabled = true) =>
  useLoad(() => (enabled ? fetchApplicationDocuments(id) : Promise.resolve(null)), 'app-docs-' + id + (enabled ? '' : '-off'));
