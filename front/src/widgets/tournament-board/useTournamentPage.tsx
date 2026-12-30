'use client';

/* Общее у страниц турнира администратора и председателя ГСК ✳ (30.10.2026):
   разделы в сайдбаре и содержимое раздела — и у главного судьи турнира (свой
   набор разделов). Шапки турнира в сайдбаре («← Все турниры», название, дата,
   значок) нет ✳ (19.11.2026, решение владельца продукта): к списку турниров
   ведёт знак в шапке (`home`). Оболочку
   кабинета (`AdminShell`, `RatingShell`, `ChiefShell`) даёт страница кабинета —
   сюда она не попадает, и ветвлений по ролям здесь нет. */

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useSession } from '@/entities/session';
import {
  fetchMyTable,
  isTableReferee,
  tournamentHref,
  usePendingRefereeApplications,
  useProtocol,
  useSchedule,
  useTournament,
  type TournamentCabinet,
} from '@/entities/tournament';
import { useLoad } from '@/shared/lib/useLoad';

import {
  sectionLabel,
  tournamentNav,
  TournamentSection,
  type SectionView,
  type TournamentSectionId,
} from './TournamentPage';
import { WithEvents } from './WithEvents';
import type { ParamRow } from './TournamentDashboard';

export function useTournamentPage({
  id,
  section,
  cabinet,
  back,
  sections,
  recruitment = true,
  readOnly = false,
  refereesReadOnly = false,
  playersReadOnly = false,
  observe = false,
  paramsExtra,
}: {
  id: string;
  /** Свои строки «Параметров» на «Сведениях». */
  paramsExtra?: ParamRow[];
  section: TournamentSectionId;
  /** Кабинет — его адреса у разделов. */
  cabinet: TournamentCabinet;
  /** Список турниров кабинета — туда ведёт знак в шапке. */
  back: string;
  /** Разделы кабинета; нет — все. */
  sections?: TournamentSectionId[];
  recruitment?: boolean;
  /** Состав только смотреть — бригада турнира ✳ (24.11.2026). */
  readOnly?: boolean;
  /** «Судьи» только смотреть (с «Доступом к правке») — главный судья ✳ 24.11.2026. */
  refereesReadOnly?: boolean;
  /** «Спортсмены» только смотреть — главный судья ✳ 09.12.2026 (карта ролей Э6.2). */
  playersReadOnly?: boolean;
  /** Наблюдатель (роли 3–4) ✳ 30.11.2026: всё на чтение, заявки судей — тоже. */
  observe?: boolean;
}) {
  const tournament = useTournament(id);
  // Разряды правят администратор и председатель ГСК, пока турнир идёт; после правки раздел перечитывается.
  const [edited, setEdited] = useState(0);
  const editsEvents = (cabinet === 'gsk' || cabinet === 'dashboard') && !readOnly && !observe && !['finished', 'cancelled'].includes(tournament.data?.status ?? 'finished');
  // Подпункты разделов — из адреса; число ждущих заявок — значок у «Заявок»
  // (только где «Судьи» есть: главному судье сервер заявки не отдаёт).
  const params = useSearchParams();
  const view = params.get('view');
  const pending = usePendingRefereeApplications(id, (observe || (!readOnly && !refereesReadOnly)) && (!sections || sections.includes('referees')));
  // Ждёт ли расписание действия смотрящего ✳ (01.12.2026) — точка у вкладки; экран расписания после своих
  // действий шлёт `tt:schedule`, и точка перечитывается.
  const sched = useSchedule(id);
  const watchesProtocol = cabinet === 'gsk' || cabinet === 'dashboard';
  const proto = useProtocol(id, watchesProtocol);
  const reloadSchedule = sched.reload;
  useEffect(() => {
    const on = () => reloadSchedule();
    window.addEventListener('tt:schedule', on);
    return () => window.removeEventListener('tt:schedule', on);
  }, [reloadSchedule]);
  // «Мой стол» ✳ (27.12.2026): член бригады, он же судья стола, работает на одной странице.
  const { user } = useSession();
  const myTable = !!sections?.includes('my-table') && isTableReferee(user?.roles ?? [], id);
  const table = useLoad(() => (myTable ? fetchMyTable() : Promise.resolve([])), `my-table-dot:${id}:${myTable}`);
  const at: SectionView = {
    discipline: tournament.data?.discipline,
    myTable,
    myTableDot: !!table.data?.some((m) => m.tournament.id === id && (m.status === 'in_progress' || (m.status === 'pending' && !!m.calledAt))),
    tab: params.get('tab') === 'applications' ? 'applications' : 'roster',
    view: view === 'day' || view === 'groups' || view === 'bracket' || view === 'table' ? view : 'matches',
    pending,
    scheduleEmpty: sched.data?.status === 'none',
    noGroups: !!tournament.data && ['single_elimination', 'double_elimination', 'pools'].includes(tournament.data.format),
    noBracket: tournament.data?.format === 'groups',
    scheduleDot: !!sched.data && (sched.data.canApprove || (!!sched.data.returnNote && sched.data.canSubmit)),
    // Закрытый протокол — в ГСК ✳ (01.12.2026): вкладка у председателя ГСК и администратора, точка — пока идёт правка.
    protocol: watchesProtocol && (proto.data?.state === 'closed' || proto.data?.state === 'final'),
    protocolDot: cabinet === 'gsk' && proto.data?.state === 'closed',
  };
  return {
    /** Название турнира — для хлебных крошек кабинета; до ответа — пусто. */
    name: tournament.data?.name ?? '',
    active: sectionLabel(section, tournament.data?.discipline),
    nav: tournamentNav(tournamentHref(cabinet, id), sections, at, readOnly || refereesReadOnly, observe),
    home: back,
    body: tournament.error ? (
      <p className="p-6 text-[13px] text-red-600" data-testid="tournament-error">
        {tournament.error}
      </p>
    ) : (
      <WithEvents t={tournament.data} shared={section === 'referees' || section === 'my-table'} onEdited={editsEvents ? () => { tournament.reload(); setEdited((n) => n + 1); } : undefined}>
        <TournamentSection key={edited} id={id} section={section} recruitment={recruitment} readOnly={readOnly} refereesReadOnly={refereesReadOnly} playersReadOnly={playersReadOnly} observe={observe} paramsExtra={paramsExtra} />
      </WithEvents>
    ),
  };
}
