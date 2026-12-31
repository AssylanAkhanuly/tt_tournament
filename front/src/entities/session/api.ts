/* Сессия: кто вошёл и какие у него роли. Единственное место, где фронт ходит в
   `/api/auth/`.

   Вход по почте и паролю — временный ✳ (10.09.2026): по ТЗ §2 личность
   подтверждает Smart Bridge по ИИН, и паролей система не хранит. Пока он не
   подключён, так входит председатель ГСК — сервер пускает по паролю только тех,
   у кого есть роль. Токены живут в httpOnly-куках первой стороны, поэтому здесь
   нет ни одного токена: браузер отправляет куки сам. */

import { cabinetShown, MVP } from '@/shared/config/mvp';

export const ROLE_GSK_CHAIRMAN = 'gsk_chairman';
/** Администратор федерации, роль 1 ✳ (28.10.2026). Кабинет — `/dashboard`. */
export const ROLE_FEDERATION_ADMIN = 'federation_admin';
/** Спортсмен и судья ✳ (28.10.2026): кабинеты пока пустые. */
export const ROLE_PLAYER = 'player';
export const ROLE_REFEREE = 'referee';
/** Главный судья турнира ✳ (30.10.2026) — роль с областью «турнир»: свой
 *  кабинет `/chief` с турнирами, где он главный (`chiefTournamentIds`). */
export const ROLE_CHIEF_REFEREE = 'chief_referee';
/** Главный секретарь и заместитель главного судьи ✳ (24.11.2026, роли 7 и 8;
 *  flows/07–08): роли одного турнира, у каждой свой кабинет. */
export const ROLE_CHIEF_SECRETARY = 'chief_secretary';
export const ROLE_DEPUTY_CHIEF_REFEREE = 'deputy_chief_referee';
/** Врач соревнований ✳ (22.11.2026, роль 18): роль одного турнира, кабинет
 *  `/medic` — допуск участников его турниров. */
export const ROLE_COMPETITION_DOCTOR = 'competition_doctor';
/** Старший тренер региона ✳ (19.11.2026, роль 12) — роль с областью «регион»:
 *  кабинет `/coach`, заявка на главные старты за спортсменов своего региона. */
export const ROLE_REGIONAL_HEAD_COACH = 'regional_head_coach';
/** Тренер-представитель региона ✳ (30.12.2026) — роль одного турнира, назначает старший тренер: тот же кабинет `/coach`. */
export const ROLE_REGION_REPRESENTATIVE = 'region_representative';
/** Национальная команда ✳ (19.11.2026, NATIONAL.md): главный тренер (роль 11) —
 *  кабинет `/national`, состав и планы подготовки; врач сборной (роль 21) —
 *  кабинет `/doctor`, медицинская карта. */
export const ROLE_NATIONAL_HEAD_COACH = 'national_head_coach';
export const ROLE_NATIONAL_DOCTOR = 'national_doctor';
/** Штаб сборной ✳ (19.11.2026): консультант (19) и тренер сборной (20) —
 *  в том же кабинете `/national`; психолог (22) — `/psychologist`; личный
 *  тренер — `/personal-coach`. */
export const ROLE_NATIONAL_CONSULTANT = 'national_consultant';
export const ROLE_NATIONAL_TEAM_COACH = 'national_team_coach';
export const ROLE_NATIONAL_PSYCHOLOGIST = 'national_psychologist';
export const ROLE_PERSONAL_COACH = 'personal_coach';
// Администратор клуба ✳ (19.11.2026, роль 13): заявка команды клуба в Евразийскую лигу.
export const ROLE_CLUB_ADMIN = 'club_admin';
/** Менеджеры-наблюдатели ✳ (30.11.2026, роли 3–4, flows/03-04): кабинет `/manager` — все модули
 *  соревнований на чтение. */
export const ROLE_SPORTS_MANAGER = 'sports_manager';
export const ROLE_COMPETITIONS_MANAGER = 'competitions_manager';
/** Председатель судейской коллегии региона ✳ (30.11.2026, роль 15): кабинет `/region-referees`. */
export const ROLE_REGIONAL_REFEREE_CHAIR = 'regional_referee_chair';
/** Руководитель клуба ✳ (30.11.2026, роль 23): кабинет `/club-head`; тренер и главный тренер клуба
 *  (роль 24) — `/club-coach`. */
export const ROLE_CLUB_HEAD = 'club_head';
export const ROLE_CLUB_COACH = 'club_coach';
export const ROLE_CLUB_HEAD_COACH = 'club_head_coach';
/** Юрист ✳ (30.11.2026, роль 25): кабинет `/lawyer` — шаблоны документов. */
export const ROLE_LAWYER = 'lawyer';
/** Экономист / бухгалтер ✳ (08.12.2026, роль 2): кабинет `/economist` — взносы и виды платежей. */
export const ROLE_ECONOMIST = 'economist';
/** Технический специалист ✳ (20.12.2026, роль 26): кабинет `/technician` — регистрации спортсменов. */
export const ROLE_TECHNICIAN = 'technician';
/** Технический админ ✳ (28.12.2026, роль 27): группа «Сайт» кабинета администратора — новости, документы, баннер… */
export const ROLE_TECHNICAL_ADMIN = 'technical_admin';

/** Роли Оргкомитета ЕЛНТ ✳ (29.12.2026, LEAGUE.md «Роли Лиги»): общий кабинет `/league`, разделы — по правам. */
export const LEAGUE_ROLES = [
  'league_admin', 'league_division_admin', 'league_applications', 'league_registry', 'league_finance', 'league_tours', 'league_judge', 'league_support', 'league_observer',
];
/** Представитель команды ЕЛНТ и тренер, которому он дал доступ: кабинет `/team`. */
export const ROLE_TEAM_OWNER = 'team_owner';
export const ROLE_TEAM_COACH = 'team_coach';

/** Рабочие места ролей, у которых в приложении есть кабинет: короткое
 *  название (полное с сервера длинное для меню) и адрес. Порядок — старшинство:
 *  первая подходящая роль решает, куда вести после входа. Новая роль с
 *  кабинетом — строка здесь. `pages` — страницы роли, что лежат не под `to`. */
const LEAGUE_TITLE: Record<string, string> = {
  league_admin: 'Администратор ЕЛНТ',
  league_division_admin: 'Администратор лиги',
  league_applications: 'Менеджер по заявкам',
  league_registry: 'Менеджер реестра',
  league_finance: 'Финансовый менеджер ЕЛНТ',
  league_tours: 'Менеджер турниров ЕЛНТ',
  league_judge: 'Главный судья ЕЛНТ',
  league_support: 'Оператор поддержки ЕЛНТ',
  league_observer: 'Наблюдатель ЕЛНТ',
};

const WORKSPACES: { kind: string; title: string; to: string; pages?: string[] }[] = [
  { kind: ROLE_FEDERATION_ADMIN, title: 'Администратор федерации', to: '/dashboard' },
  // В MVP главная ГСК — календарь: рейтинг-лист скрыт (`shared/config/mvp.ts`).
  { kind: ROLE_GSK_CHAIRMAN, title: 'Председатель ГСК', to: MVP ? '/gsk/calendar' : '/gsk' },
  // Роли 3–4, 15, 25 ✳ (30.11.2026) — выше судьи: у председателя коллегии региона роль «Судья» обычно тоже есть,
  // а работает он в своём кабинете.
  { kind: ROLE_SPORTS_MANAGER, title: 'Менеджер по спортивной работе', to: '/manager' },
  { kind: ROLE_COMPETITIONS_MANAGER, title: 'Менеджер по соревнованиям', to: '/manager' },
  { kind: ROLE_REGIONAL_REFEREE_CHAIR, title: 'Председатель коллегии региона', to: '/region-referees' },
  { kind: ROLE_LAWYER, title: 'Юрист', to: '/lawyer' },
  ...LEAGUE_ROLES.map((kind) => ({ kind, title: LEAGUE_TITLE[kind], to: '/league' })),
  { kind: ROLE_ECONOMIST, title: 'Экономист / бухгалтер', to: '/economist' },
  { kind: ROLE_TECHNICAL_ADMIN, title: 'Технический админ', to: '/dashboard/news', pages: ['banners', 'leaders', 'coaches', 'documents', 'gallery', 'partners', 'contacts'].map((s) => '/dashboard/site/' + s) },
  { kind: ROLE_TECHNICIAN, title: 'Технический специалист', to: '/technician' },
  { kind: ROLE_REFEREE, title: 'Судья', to: '/referee' },
  // После судьи: главный судья — роль одного турнира, а судья входит в свой
  // кабинет; в кабинет главного судьи — из меню «Работать как».
  { kind: ROLE_CHIEF_REFEREE, title: 'Главный судья', to: '/chief' },
  { kind: ROLE_CHIEF_SECRETARY, title: 'Главный секретарь', to: '/secretary' },
  { kind: ROLE_DEPUTY_CHIEF_REFEREE, title: 'Заместитель главного судьи', to: '/deputy' },
  { kind: ROLE_COMPETITION_DOCTOR, title: 'Врач соревнований', to: '/medic' },
  { kind: ROLE_REGIONAL_HEAD_COACH, title: 'Старший тренер региона', to: '/coach' },
  { kind: ROLE_REGION_REPRESENTATIVE, title: 'Тренер-представитель', to: '/coach' },
  // Руководитель клуба — выше администратора: в маленьком клубе это один человек с двумя ролями (flows/23).
  { kind: ROLE_CLUB_HEAD, title: 'Руководитель клуба', to: '/club-head' },
  { kind: ROLE_CLUB_ADMIN, title: 'Администратор клуба', to: '/club' },
  { kind: ROLE_CLUB_HEAD_COACH, title: 'Главный тренер клуба', to: '/club-coach' },
  { kind: ROLE_CLUB_COACH, title: 'Тренер клуба', to: '/club-coach' },
  { kind: ROLE_TEAM_OWNER, title: 'Представитель команды', to: '/team' },
  { kind: ROLE_TEAM_COACH, title: 'Тренер команды', to: '/team' },
  { kind: ROLE_NATIONAL_HEAD_COACH, title: 'Главный тренер сборной', to: '/national' },
  { kind: ROLE_NATIONAL_CONSULTANT, title: 'Тренер-консультант', to: '/national' },
  { kind: ROLE_NATIONAL_TEAM_COACH, title: 'Тренер сборной', to: '/national' },
  { kind: ROLE_PERSONAL_COACH, title: 'Личный тренер', to: '/personal-coach' },
  { kind: ROLE_NATIONAL_DOCTOR, title: 'Врач сборной', to: '/doctor' },
  { kind: ROLE_NATIONAL_PSYCHOLOGIST, title: 'Психолог сборной', to: '/psychologist' },
  // Вход спортсмена — на главную ✳ (30.11.2026); профиль — «Профиль» в меню человека (`/player`).
  { kind: ROLE_PLAYER, title: 'Спортсмен', to: '/player/home' },
];

/** Должности одного турнира: у судьи — внутри его кабинета («Главная» → назначение), отдельной ролью в меню их нет ✳
 *  (13.12.2026, просьба владельца продукта). Врача соревнований здесь нет ✳ 17.12.2026 (решение владельца продукта:
 *  «врач — отдельная роль, судья врачом не бывает»): у него свой кабинет `/medic` и своя строка в «Работать как». */
const REFEREE_POSITIONS = new Set([ROLE_CHIEF_REFEREE, ROLE_CHIEF_SECRETARY, ROLE_DEPUTY_CHIEF_REFEREE]);

/** Роли человека, между которыми можно переключаться в меню профиля. */
export function workspacesOf(user: SessionUser | null): { kind: string; title: string; to: string }[] {
  const referee = !!user?.roles.some((r) => r.kind === ROLE_REFEREE);
  const own = WORKSPACES.filter((w) => cabinetShown(w.kind) && user?.roles.some((r) => r.kind === w.kind) && !(referee && REFEREE_POSITIONS.has(w.kind)));
  // Кабинет Лиги, команды и тренера региона — по одному на все роли человека ✳ 29.12.2026: разделы в них складываются.
  const once = (w: (typeof own)[number], i: number) => !['/league', '/team', '/coach'].includes(w.to) || own.findIndex((v) => v.to === w.to) === i;
  return own.filter(once).map(({ kind, title, to }) => ({
    kind,
    title,
    to,
  }));
}

/** Куда вести после входа, если адрес возврата не задан: в кабинет старшей
 *  роли, без роли с кабинетом — в рейтинг. */
export function homeFor(user: SessionUser | null): string {
  return workspacesOf(user)[0]?.to ?? '/rating';
}

/** Куда вести после входа ✳ (24.11.2026): адрес возврата — только если это
 *  кабинет этого человека или общая страница. Адрес чужого кабинета (остался
 *  от прошлого входа другой учёткой) вернул бы его на вход — щелчок по
 *  аккаунту выглядел бы так, будто ничего не произошло; тогда — свой кабинет. */
export function afterSignIn(user: SessionUser | null, asked: string | null): string {
  if (!asked) return homeFor(user);
  const leads = (w: (typeof WORKSPACES)[number]) => [w.to, ...(w.pages ?? [])].some((to) => asked === to || asked.startsWith(to + '/') || asked.startsWith(to + '?'));
  const cabinets = WORKSPACES.filter(leads);
  return !cabinets.length || cabinets.some((w) => user?.roles.some((r) => r.kind === w.kind)) ? asked : homeFor(user);
}

/** Роль человека; у ролей турнира `scope_id` — какого. */
export type SessionRole = { kind: string; label: string; scope: string; scope_id?: string | null; region?: string };

/** Регионы, где у человека роль `kind` (роли с областью «регион») ✳ (09.12.2026). */
export const regionsFor = (user: SessionUser | null, kind: string): string[] =>
  [...new Set((user?.roles ?? []).filter((r) => r.kind === kind && r.region).map((r) => r.region!))];

/** Турниры, где у человека роль `kind` (роли с областью «турнир»). */
export const tournamentIdsFor = (user: SessionUser | null, kind: string): string[] =>
  (user?.roles ?? []).filter((r) => r.kind === kind && r.scope_id).map((r) => r.scope_id!);

/** Турниры, где человек — главный судья. */
export const chiefTournamentIds = (user: SessionUser | null): string[] =>
  (user?.roles ?? []).filter((r) => r.kind === ROLE_CHIEF_REFEREE && r.scope_id).map((r) => r.scope_id!);

export type SessionUser = {
  id: string;
  name: string;
  email: string | null;
  /** Фото ✳ (09.12.2026) — в карточке человека оболочки. */
  avatar: string | null;
  roles: SessionRole[];
  /** Состояние регистрации спортсмена ✳ (20.12.2026); заведён иначе — `null`. */
  registration: RegistrationStatus | null;
};

/** На проверке · нужны исправления · подтверждён. */
export type RegistrationStatus = 'pending' | 'changes' | 'confirmed';

export class SessionError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'SessionError';
  }
}

type RawRole = { kind?: unknown; label?: unknown; scope?: unknown; scope_id?: unknown };

/** Учётка из ответа сервера (вход, регистрация, принятие приглашения). */
export const toUser = (raw: Record<string, unknown>): SessionUser => ({
  id: String(raw.id ?? ''),
  name: String(raw.name ?? ''),
  email: (raw.email as string | null) ?? null,
  avatar: (raw.avatar as string | null) ?? null,
  registration: (raw.registration as RegistrationStatus | null) ?? null,
  roles: ((raw.roles as RawRole[] | undefined) ?? []).map((r) => ({
    kind: String(r.kind ?? ''),
    label: String(r.label ?? ''),
    scope: String(r.scope ?? ''),
    // Какого турнира роль ✳ (22.11.2026: раньше терялся — «мои турниры» главного
    // судьи и врача соревнований выходили пустыми).
    scope_id: r.scope_id ? String(r.scope_id) : null,
  })),
});

/** Кто вошёл. `null` — никто: это не ошибка, а обычное состояние гостя. */
export async function fetchMe(): Promise<SessionUser | null> {
  let res: Response;
  try {
    res = await fetch('/api/auth/me/', { credentials: 'same-origin' });
  } catch {
    throw new SessionError('Сервис входа недоступен', 0);
  }
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw new SessionError('Сервис входа недоступен: ошибка ' + res.status, res.status);
  return toUser(await res.json());
}

export async function loginByEmail(email: string, password: string): Promise<SessionUser> {
  let res: Response;
  try {
    res = await fetch('/api/auth/login/email/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ email, password }),
    });
  } catch {
    throw new SessionError('Сервис входа недоступен', 0);
  }
  // Сервер отвечает одинаково на любую неудачу — неверная почта, пароль или
  // нет роли. Экран повторяет его: подсказка «такой почты нет» помогла бы
  // перебирать, какие почты заведены.
  if (res.status === 401) throw new SessionError('Неверная почта, телефон или пароль', 401);
  if (!res.ok) throw new SessionError('Вход не удался: ошибка ' + res.status, res.status);
  return toUser(await res.json());
}

export async function logout(): Promise<void> {
  await fetch('/api/auth/logout/', { method: 'POST', credentials: 'same-origin' });
}

/** Перейти в другой аккаунт этого устройства без пароля ✳ (19.11.2026): сервер
 *  берёт его сессию из httpOnly-куки. Нет живой сессии — `null`, нужен пароль. */
export async function switchAccount(userId: string): Promise<SessionUser | null> {
  const res = await fetch('/api/auth/switch/', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: userId }),
  });
  if (!res.ok) return null;
  return toUser((await res.json()) as Record<string, unknown>);
}

/** «+ Добавить роль» — пока есть чего добавить: судья, спортсмен ✳ 21.12.2026, представитель команды ✳ 29.12.2026. Роль выбирают на странице. */
export function addRoleHref(user: SessionUser): string | undefined {
  return ['referee', 'player', ROLE_TEAM_OWNER].every((kind) => user.roles.some((r) => r.kind === kind)) ? undefined : '/account/role';
}
