/* Адрес страницы турнира — в кабинете роли ✳ (30.10.2026, решение владельца
   продукта). Страница турнира — своя у каждого кабинета, с фиксированным
   адресом: `/dashboard/tournaments/<id>` у администратора федерации,
   `/gsk/tournaments/<id>` у председателя ГСК, `/referee/tournaments/<id>` у
   судьи. Адрес говорит, в какой роли человек смотрит: одна и та же ссылка
   всегда открывает одно и то же, а кабинет проверяет роль один раз в своей
   оболочке — без ветвлений «если администратор» внутри общей страницы.
   `/tournaments/<id>` — ссылка «поделиться»: она только ведёт в кабинет того,
   кто открыл. Строится здесь, чтобы календари, профиль человека и сами
   страницы не собирали адрес каждый у себя. */

/** Кабинет, в котором открыта страница турнира. `chief` — главный судья этого
 *  турнира ✳ (30.10.2026). */
export type TournamentCabinet = 'dashboard' | 'gsk' | 'chief' | 'secretary' | 'deputy' | 'manager' | 'referee' | 'coach';
/** `entries` — «Заявлены» в кабинете старшего тренера региона ✳ (19.11.2026). */
export type TournamentSectionSlug = 'info' | 'players' | 'referees' | 'schedule' | 'tables' | 'entries' | 'protocol';

export const tournamentHref = (cabinet: TournamentCabinet, id: string, section?: TournamentSectionSlug) =>
  '/' + cabinet + '/tournaments/' + id + (section ? '/' + section : '');

/** Кабинет для ссылки «поделиться»: старшая из ролей, у которых есть страница
 *  этого турнира (главный судья — только своего); ни одной — null (на вход). */
export function cabinetFor(
  roles: { kind: string; scope_id?: string | null }[],
  tournamentId: string,
): TournamentCabinet | null {
  const has = (k: string) => roles.some((r) => r.kind === k);
  if (has('federation_admin')) return 'dashboard';
  if (has('gsk_chairman')) return 'gsk';
  if (roles.some((r) => r.kind === 'chief_referee' && r.scope_id === tournamentId)) return 'chief';
  // Бригада турнира ✳ (24.11.2026): секретарь и заместитель — только своего.
  if (roles.some((r) => r.kind === 'chief_secretary' && r.scope_id === tournamentId)) return 'secretary';
  if (roles.some((r) => r.kind === 'deputy_chief_referee' && r.scope_id === tournamentId)) return 'deputy';
  // Менеджеры-наблюдатели ✳ (30.11.2026, роли 3–4): любой турнир, на чтение.
  if (has('sports_manager') || has('competitions_manager')) return 'manager';
  if (has('referee')) return 'referee';
  // Старший тренер региона ✳ (19.11.2026): сведения и заявка своего региона.
  if (has('regional_head_coach')) return 'coach';
  return null;
}

/** Страница турнира в кабинете судьи ✳ (13.12.2026): где у него должность — её рабочая страница (главный судья, главный
 *  секретарь, заместитель, врач соревнований), иначе — страница турнира судьи. */
export function refereeTournamentHref(roles: { kind: string; scope_id?: string | null }[], tournamentId: string): string {
  const at = (k: string) => roles.some((r) => r.kind === k && r.scope_id === tournamentId);
  if (at('chief_referee')) return tournamentHref('chief', tournamentId);
  if (at('chief_secretary')) return tournamentHref('secretary', tournamentId);
  if (at('deputy_chief_referee')) return tournamentHref('deputy', tournamentId);
  if (at('competition_doctor')) return '/medic/tournaments/' + tournamentId;
  return tournamentHref('referee', tournamentId);
}
