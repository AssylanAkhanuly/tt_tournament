'use client';

/* Страницы Лиги — одни на кабинеты ✳ (30.11.2026): сезон («Лиги · Команды ·
   Итоги») → лига («Таблица · Команды · Туры») → тур («Встречи · Судьи ·
   Расписание · Столы»). Хук отдаёт заголовок, вкладки, куда ведёт знак и тело
   страницы; оболочку кладёт кабинет — администратор федерации (`/dashboard/league`)
   и председатель ГСК (`/gsk/league`), как `useTournamentPage` у турнира.
   Адреса строятся от `base` кабинета. */

import { CalendarDays, List } from 'lucide-react';
import { Spinner } from '@heroui/react';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';

import { fetchDivision, fetchLeagueAccess, fetchSeason, fetchTour, useLoad } from '@/entities/league';

import { DIVISION_SECTIONS, DivisionPage, type DivisionSection } from './DivisionPage';
import { SEASON_SECTIONS, SeasonPage, type SeasonSection } from './SeasonPage';
import { TourPage } from './TourPage';
import { TourReferees } from './TourReferees';
import { TourSchedule, type TourScheduleView } from './TourSchedule';
import { TourTables } from './TourTables';

export type TourSection = 'my-table' | 'matches' | 'referees' | 'schedule' | 'tables';

/** Адреса Лиги в кабинете с корнем `base` (`/dashboard/league`, `/gsk/league`). */
export const leagueHrefs = (base: string) => ({
  season: (id: string, section = 'leagues') => `${base}/seasons/${id}/${section}`,
  division: (id: string, section = 'tours') => `${base}/${id}/${section}`,
  tour: (id: string, section: TourSection = 'matches') => `${base}/tours/${id}/${section}`,
});

export type LeaguePage = {
  title: string;
  sections: { label: string; href: string; disabled?: boolean }[];
  section: string;
  sub?: { label: string; href: string; active: boolean; icon?: ReactNode }[];
  /** Куда ведёт знак в шапке — уровнем выше; нет — кабинет. */
  home?: string;
  body: ReactNode;
};

function Failed({ error }: { error: string }) {
  return (
    <p className="p-6 text-[13px] text-red-600" data-testid="league-error">
      {error}
    </p>
  );
}

/** Правит ли смотрящий раздел Лиги ✳ 29.12.2026: кнопки показываем по правам, решает всё равно сервер. */
function useLeagueEdit(section: 'tours' | 'applications') {
  return useLoad(fetchLeagueAccess, 'league-access').data?.sections[section] === 'edit';
}

const seasonLabel = (name: string) => 'Евразийская лига · ' + name;

export function useSeasonPage({ id, section, base }: { id: string; section: SeasonSection; base: string }): LeaguePage {
  const router = useRouter();
  const href = leagueHrefs(base);
  const season = useLoad(() => fetchSeason(id), id);
  const canEdit = useLeagueEdit('tours');
  return {
    title: season.data ? seasonLabel(season.data.name) : '',
    sections: SEASON_SECTIONS.map((s) => ({ label: s.label, href: href.season(id, s.id) })),
    section: SEASON_SECTIONS.find((s) => s.id === section)!.label,
    body: season.error ? (
      <Failed error={season.error} />
    ) : !season.data ? (
      <Spinner className="m-auto self-center" />
    ) : (
      <SeasonPage
        season={season.data}
        section={section}
        canEdit={canEdit}
        onOpenSeason={(seasonId) => router.push(href.season(seasonId, section))}
        onOpenDivision={(divisionId) => router.push(href.division(divisionId))}
        onOpenTour={(tourId) => router.push(href.tour(tourId))}
        onChanged={season.reload}
      />
    ),
  };
}

export function useDivisionPage({ id, section, base }: { id: string; section: DivisionSection; base: string }): LeaguePage {
  const router = useRouter();
  const href = leagueHrefs(base);
  const division = useLoad(() => fetchDivision(id), id);
  const canEdit = useLeagueEdit('tours');
  const canEnter = useLeagueEdit('applications');
  const d = division.data;
  return {
    title: d?.name ?? '',
    sections: DIVISION_SECTIONS.map((s) => ({ label: s.label, href: href.division(id, s.id) })),
    section: DIVISION_SECTIONS.find((s) => s.id === section)!.label,
    home: d ? href.season(d.seasonId) : undefined,
    body: division.error ? (
      <Failed error={division.error} />
    ) : !d ? (
      <Spinner className="m-auto self-center" />
    ) : (
      <DivisionPage
        division={d}
        section={section}
        canEdit={canEdit}
        canEnter={canEnter}
        onOpenTour={(tourId) => router.push(href.tour(tourId))}
        onChanged={division.reload}
      />
    ),
  };
}

const TOUR_SECTIONS: { id: TourSection; label: string }[] = [
  { id: 'my-table', label: 'Мой стол' },
  { id: 'matches', label: 'Встречи' },
  { id: 'referees', label: 'Судьи' },
  { id: 'schedule', label: 'Расписание' },
  { id: 'tables', label: 'Столы' },
];

const tourTitle = (t: { number: number; city: string }) => 'Тур ' + t.number + (t.city ? ' · ' + t.city : '');

/** Тур: «Встречи» (счёт и протокол), «Судьи» (главный и судьи стола), «Расписание» — у него виды
 *  «Список · День» (`?view=day`), «Столы» — что на каждом столе; без отправленного расписания
 *  вкладка неактивна, как у турнира. `sections` — какие вкладки показать; `judgeId` — смотрящий в кабинете судьи: «Мой стол» есть,
 *  если его посадили на встречу тура. */
export function useTourPage({
  id,
  section,
  base,
  view,
  sections = ['matches', 'referees', 'schedule', 'tables'],
  judgeId,
}: {
  id: string;
  section: TourSection;
  base: string;
  view: TourScheduleView;
  sections?: TourSection[];
  judgeId?: string;
}): LeaguePage {
  const router = useRouter();
  const href = leagueHrefs(base);
  const tour = useLoad(() => fetchTour(id), id);
  const t = tour.data;
  const at = (s: TourSection) => href.tour(id, s);
  const judges = !!t && !!judgeId && t.matches.some((m) => m.referee?.id === judgeId);
  const judge = judgeId ? { id: judgeId, scoreHref: (m: number) => `${base}/matches/${m}`, open: router.push } : undefined;
  return {
    title: t ? tourTitle(t) : '',
    sections: TOUR_SECTIONS.filter((s) => sections.includes(s.id) && (s.id !== 'my-table' || judges)).map((s) => ({ label: s.label, href: at(s.id), disabled: s.id === 'tables' && !!t && t.schedule.status !== 'final' })),
    section: TOUR_SECTIONS.find((s) => s.id === section)!.label,
    sub:
      section === 'schedule' && t && t.schedule.status !== 'none'
        ? [
            { label: 'Список', href: at('schedule'), active: view === 'list', icon: <List size={18} /> },
            { label: 'День', href: at('schedule') + '?view=day', active: view === 'day', icon: <CalendarDays size={18} /> },
          ]
        : undefined,
    home: t ? href.division(t.division.id, 'tours') : undefined,
    body: tour.error ? (
      <Failed error={tour.error} />
    ) : !t ? (
      <Spinner className="m-auto self-center" />
    ) : section === 'schedule' ? (
      <TourSchedule tour={t} view={view} onChanged={tour.reload} />
    ) : section === 'tables' || section === 'my-table' ? (
      <TourTables tour={t} judge={judge} mineOnly={section === 'my-table'} onChanged={tour.reload} />
    ) : section === 'referees' ? (
      <TourReferees tour={t} onChanged={tour.reload} />
    ) : (
      <TourPage tour={t} onChanged={tour.reload} />
    ),
  };
}
