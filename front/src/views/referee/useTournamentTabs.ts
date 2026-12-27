import { useSession } from '@/entities/session';
import { isTableReferee, refereeCabinet, tournamentHref } from '@/entities/tournament';
import { tournamentNav, type TournamentSectionId } from '@/widgets/tournament-board';

const BRIGADE: TournamentSectionId[] = ['info', 'players', 'referees', 'schedule', 'tables', 'my-table'];

/** Вкладки турнира у судьи стола ✳ (27.12.2026): «Сведения» и «Мой стол»; у того, кто ещё и в бригаде, — вкладки бригады
 *  и «Мой стол» одним рядом. Они же стоят над табло. Не судья стола — вкладок нет. `home` — его «Мой стол».
 *  `known` — роли, уже известные серверу страницы. */
export function useTournamentTabs(id: string, known?: { kind: string; scope_id?: string | null }[]) {
  const { user } = useSession();
  const roles = known ?? user?.roles ?? [];
  const cabinet = refereeCabinet(roles, id);
  const mine = isTableReferee(roles, id);
  const page = tournamentHref(cabinet, id);
  const tabs = !mine
    ? undefined
    : cabinet !== 'referee'
      ? tournamentNav(page, BRIGADE, { tab: 'roster', view: 'matches', pending: 0, myTable: true }, true)
      : // Сведения судьи — сама страница турнира, без раздела в адресе.
        tournamentNav(page, ['info', 'my-table'], { tab: 'roster', view: 'matches', pending: 0, myTable: true }).map((t) => (t.href === page + '/info' ? { ...t, href: page } : t));
  return { tabs, home: mine ? tournamentHref(cabinet, id, 'my-table') : '/referee' };
}
