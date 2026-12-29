/* Права ролей Лиги ✳ (29.12.2026; документ «Роли и права доступа — ЕЛНТ», матрица прав; LEAGUE.md «Роли Лиги»). Чистая
   таблица: роль → раздел → «правит» или «смотрит», без базы. Права складываются по всем ролям человека. Роль
   «Администратор лиги» действует только в закреплённых за ней лигах; у остальных область — все лиги.

   Администратор федерации и председатель ГСК вели Лигу до появления ролей и сохраняют это право (наше решение): первый —
   целиком, второй — спортивную часть, без взносов, ролей и передач. Экономист федерации проверяет взносы Лиги. */

export const SECTIONS = ['applications', 'payments', 'registry', 'tours', 'results', 'transfers', 'roles', 'move', 'personal'] as const;
/** `move` — перевод команды в другую лигу; `personal` — даты рождения и телефоны. */
export type Section = (typeof SECTIONS)[number];
export type Level = 'view' | 'edit';
type Row = Partial<Record<Section, Level>>;

/** Роль с областью «лига». */
export const DIVISION_ADMIN = 'league_division_admin';
const ALL: Row = Object.fromEntries(SECTIONS.map((s) => [s, 'edit'])) as Row;

export const MATRIX: Record<string, Row> = {
  federation_admin: ALL,
  gsk_chairman: { applications: 'edit', payments: 'view', registry: 'view', tours: 'edit', results: 'edit', transfers: 'view', move: 'edit', personal: 'view' },
  economist: { applications: 'view', payments: 'edit', personal: 'view' },
  league_admin: { ...ALL, payments: 'view' },
  [DIVISION_ADMIN]: { applications: 'edit', payments: 'view', registry: 'view', tours: 'view', results: 'view', personal: 'view' },
  league_applications: { applications: 'edit', payments: 'view', registry: 'view', tours: 'view', personal: 'view' },
  league_registry: { applications: 'view', registry: 'edit', transfers: 'view', personal: 'view' },
  league_finance: { applications: 'view', payments: 'edit', tours: 'view', personal: 'view' },
  league_tours: { applications: 'view', registry: 'view', tours: 'edit', personal: 'view' },
  league_judge: { applications: 'view', registry: 'view', tours: 'view', results: 'view', transfers: 'view', personal: 'view' },
  league_support: { applications: 'view', registry: 'view', tours: 'view', results: 'view', transfers: 'view', personal: 'view' },
  // Телефоны, даты рождения и чеки наблюдателю не показываются.
  league_observer: { applications: 'view', registry: 'view', tours: 'view', results: 'view' },
};

/** Роли контура лиги — их выдаёт администратор ЕЛНТ. */
export const LEAGUE_KINDS = Object.keys(MATRIX).filter((k) => k.startsWith('league_'));

export interface HeldRole { kind: string; scopeId: string | null }
export interface Grant { section: Section; level: Level; /** `null` — все лиги. */ divisions: string[] | null }

export function grantsOf(roles: HeldRole[]): Grant[] {
  return roles.flatMap((r) => Object.entries(MATRIX[r.kind] ?? {}).map(([section, level]) => ({
    section: section as Section, level: level as Level, divisions: r.kind === DIVISION_ADMIN ? (r.scopeId ? [r.scopeId] : []) : null,
  })));
}

/** Есть ли право. `division` — лига дела; `undefined` — хоть в какой-нибудь лиге; `null` — дело не одной лиги, а всей ЕЛНТ. */
export const allows = (grants: Grant[], section: Section, level: Level, division?: string | null) =>
  grants.some((g) => g.section === section && (level === 'view' || g.level === 'edit') && (g.divisions === null || division === undefined || (division !== null && g.divisions.includes(division))));

/** Лиги, где право есть: `null` — все. */
export function scopeOf(grants: Grant[], section: Section, level: Level = 'view'): string[] | null {
  const mine = grants.filter((g) => g.section === section && (level === 'view' || g.level === 'edit'));
  return mine.some((g) => g.divisions === null) ? null : [...new Set(mine.flatMap((g) => g.divisions!))];
}

const readOnly = (kind: string) => kind === 'league_observer' || kind === 'league_judge';
/** Роли Лиги, которые что-то меняют (или, у взносов, решают). */
const changes = (kind: string) => kind in MATRIX && Object.entries(MATRIX[kind]).some(([, level]) => level === 'edit');

/** Недопустимое совмещение ролей (таблица «Совмещение ролей» документа): наблюдатель и главный судья ЕЛНТ не совмещаются с
    изменяющими ролями; главный судья — ещё и с представителем команды. `null` — можно. */
export function conflict(held: string[], next: string): string | null {
  const all = [...new Set([...held, next])];
  const reader = all.find(readOnly);
  if (!reader || (!readOnly(next) && !changes(next) && next !== 'team_owner')) return null;
  const who = reader === 'league_observer' ? 'Наблюдатель' : 'Главный судья ЕЛНТ';
  if (all.some(changes)) return `${who} не совмещается с ролью, которая меняет данные Лиги.`;
  if (reader === 'league_judge' && all.includes('team_owner')) return 'Главный судья ЕЛНТ не может представлять команду.';
  return null;
}
