'use client';

/* Все турниры системы двумя видами — календарь (сетка месяца) и таблица с
   поиском ✳ (28.10.2026). Один и тот же раздел у администратора федерации
   (`/dashboard`) и председателя ГСК (`/calendar`), судьи и главного судьи:
   экран передаёт, куда вести «Подробнее». Вид — подпунктами раздела в
   сайдбаре («Месяц», «Таблица» — `boardViews`) и живёт в адресе
   (`?view=table`), чтобы пережить перезагрузку и ссылку.
   HeroUI + Tailwind. */

import { Spinner } from '@heroui/react';
import { CalendarDays, Table2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo } from 'react';

import { fetchSeasons } from '@/entities/league';
import { awaitsPublication, useTournaments, type TournamentSummary } from '@/entities/tournament';
import { useLoad } from '@/shared/lib/useLoad';
import { CreateTournamentDialog } from '@/features/tournament-create';
import { CalendarPublish } from '@/features/tournament-publication';
import { TournamentCalendar } from '@/widgets/tournament-calendar';
import { TournamentTable } from '@/widgets/tournament-table';

import { seasonRow } from './leagueRows';

type View = 'calendar' | 'table';

/** Вид раздела турниров — подпункты в сайдбаре ✳ (30.10.2026, решение владельца
 *  продукта: вместо вкладок «Календарь · Таблица» на экране). «Месяц» — без
 *  параметра, «Таблица» — `?view=table`. Кабинет вешает их под свой раздел и
 *  может добавить свои виды следом (Лига у администратора) — тогда передаёт
 *  их имя в `view`, и «Месяц» не подсвечивается. */
export function boardViews(basePath: string, view: string) {
  return [
    { label: 'Месяц', href: basePath, active: view === 'calendar', icon: <CalendarDays size={18} /> },
    { label: 'Таблица', href: basePath + '?view=table', active: view === 'table', icon: <Table2 size={18} /> },
  ];
}

/** Вид из адреса. */
export function useBoardView(): View {
  return useSearchParams().get('view') === 'table' ? 'table' : 'calendar';
}

export function TournamentBoard({
  detailsPath,
  canCreate,
  only,
  leaguePath,
  publish = false,
  publishedOnly = true,
  filter,
  badges,
}: {
  /** Страница турнира для «Подробнее» и строки таблицы. */
  detailsPath: (id: string) => string;
  /** «Новый турнир» — только тем, кому сервер разрешит завести турнир. */
  canCreate: boolean;
  /** Только эти турниры (кабинет главного судьи — его турниры); нет — все. */
  only?: string[];
  /** Страница сезона Евразийской лиги. Есть — сезоны стоят в календаре и
   *  таблице рядом с турнирами ✳ (19.11.2026), а «Новый турнир» умеет завести
   *  сезон; нет — только турниры. */
  leaguePath?: (seasonId: string) => string;
  /** Публикация в этом кабинете. По умолчанию нет ✳ (09.12.2026, решение владельца продукта: «никто, кроме ГСК и
   *  администратора, не видит черновиков и публикации календаря») — включают только кабинеты администратора федерации и
   *  председателя ГСК; учётка с правом публиковать в другой роли в чужом кабинете не публикует. */
  publish?: boolean;
  /** Какие турниры кабинету показывать ✳ (09.12.2026: старшему тренеру региона — только те, куда заявку подаёт он);
   *  нет — все. */
  filter?: (t: TournamentSummary) => boolean;
  /** Только опубликованные — по умолчанию; черновики показывают только кабинеты администратора и председателя ГСК
   *  (`publishedOnly={false}`), тем же решением 09.12.2026. */
  publishedOnly?: boolean;
  /** Отметки турнира в карточке и таблице — должности судьи ✳ (27.12.2026, просьба владельца продукта). */
  badges?: (id: string) => string[];
}) {
  const router = useRouter();
  const view = useBoardView();
  const tournaments = useTournaments(publishedOnly);
  const seasons = useLoad(() => (leaguePath ? fetchSeasons() : Promise.resolve([])), leaguePath ? 'league' : 'none');
  const leagueRows = useMemo(() => (seasons.data ?? []).map(seasonRow), [seasons.data]);
  const leagueIds = useMemo(() => new Set(leagueRows.map((r) => r.id)), [leagueRows]);
  const open = (id: string) => router.push(leaguePath && leagueIds.has(id) ? leaguePath(id) : detailsPath(id));

  // Публикация — над календарём, одна на все турниры ✳ (30.11.2026, решение владельца продукта): кнопка у того,
  // кто может публиковать хоть один турнир экрана; число — сколько ждёт публикации.
  const shown = (tournaments.data ?? []).filter((t) => (!only || only.includes(t.id)) && (!publishedOnly || t.publication !== null) && (!filter || filter(t)));
  const mine = shown;
  const publisher = publish && mine.some((t) => t.canPublish);
  const awaiting = mine.filter(awaitsPublication).length;
  const toolbar = (
    <>
      {publisher && <CalendarPublish count={awaiting} onPublished={tournaments.reload} />}
      {canCreate && (
        <CreateTournamentDialog
          withLeague={!!leaguePath}
          onCreated={(created) => {
            // Сразу на страницу заведённого: у сезона дальше лиги и регистрация, у турнира — даты и условия.
            if (created.seasonId && leaguePath) router.push(leaguePath(created.seasonId));
            else if (created.tournamentId) router.push(detailsPath(created.tournamentId));
          }}
        />
      )}
    </>
  );

  if (tournaments.error) {
    return (
      <p className="p-6 text-[13px] text-red-600" data-testid="calendar-error">
        {tournaments.error}
      </p>
    );
  }
  if (!tournaments.data) return <Spinner className="m-auto self-center" />;
  const rows = [...shown, ...leagueRows];
  return view === 'table' ? (
    <TournamentTable tournaments={rows} badges={badges} onOpen={open} toolbar={toolbar} />
  ) : (
    <TournamentCalendar tournaments={rows} badges={badges} onOpen={open} toolbar={toolbar} />
  );
}
