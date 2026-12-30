'use client';

/* Кабинет спортсмена (`/player`) ✳ (22.11.2026, решения владельца продукта;
   до того — пустой). Свой профиль — по адресу кабинета, открывается пунктом
   «Профиль» в меню человека (отдельного раздела нет — решение владельца
   продукта); в меню разделов — **«Календарь»** турниров, ✳ (30.11.2026)
   **«Мой матч»** и **«Аналитика»**.

   - Член сборной видит свою карточку сборной — тот же профиль, что у штаба,
     только смотреть: план подготовки, медкарта без диагнозов и УМО
     (`NationalMemberView` с кабинетом `player`; права — с сервера).
   - Остальные — свой профиль по рейтинговой карточке, без медкарты и плана
     (`PlayerProfile`); фото — своё фото учётки.
   - У обоих на шапке — «Изменить данные» ✳ (30.11.2026, Э14.9): `/player/data`,
     фото, телефон и почта (`MyDataBoard`).
   - «Календарь» — тот же `TournamentBoard`, что у судьи, без «Нового
     турнира»; «Подробнее» — сведения турнира (`TournamentOverview`) и ✳
     (30.11.2026, Э14.3–Э14.4) полоса заявки внизу (`SelfApplicationBar`).
   - «Мой матч» (Э14.5) — идёт, следующий и последний сыгранный матч
     (`MyMatchBoard`); «Аналитика» (Э14.6) — сводки сезона (`AnalyticsBoard`). */

import { Spinner } from '@heroui/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { poolLabel } from '@/entities/bracket/sections';
import { useTranslation } from 'react-i18next';
import { useState, type ReactNode } from 'react';

import { fetchNationalMe, useLoad } from '@/entities/national';
import { useMyProfile, useSession } from '@/entities/session';
import { useRatingCard } from '@/entities/rating';
import { useEventEntries, useTournament, type TournamentSummary } from '@/entities/tournament';
import { RoleShell } from '@/views/workspace';
import { AnalyticsBoard, MyMatchBoard, PlayedTournaments } from '@/widgets/athlete';
import { MyDataBoard } from '@/widgets/my-data';
import { NewsFeed } from '@/widgets/news-feed';
import { PlayerProfile, type ProfilePart } from '@/widgets/national';
import { MENU_PATH } from '@/views/workspace';
import { SelfApplicationBar } from '@/features/self-application';
import { EventEntryDialog } from '@/features/tournament-application';
import { PlayerHome } from '@/widgets/player-home';
import { partLabel, PlayerTournament, PlayerTournamentPart, type TournamentPart } from '@/widgets/player-tournament';
import { boardViews, TournamentBoard, useBoardView } from '@/widgets/tournament-board';

import { NationalMemberView } from './NationalViews';
import { playerMenuShell } from './playerAccount';
import { EditDataLink, PLAYER_PROFILE } from './playerNav';
import { MyTeams } from '@/widgets/league';
import { MyFeesBoard } from '@/widgets/fees';
import { MyRegistration } from '@/widgets/registration';

function PlayerShell({ active, sub, actions, floatActions, title, back, phoneBare, children }: {
  active: string;
  /** Заявка — плавающей кнопкой поверх страницы, а не полосой под ней ✳ (17.12.2026). */
  floatActions?: boolean;
  /** Телефон без панели разделов ✳ (30.11.2026): страница турнира — своя «назад» на фото, внизу одна кнопка. */
  phoneBare?: boolean;
  sub?: { label: string; href: string; active?: boolean }[];
  actions?: ReactNode;
  title?: string;
  back?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  // Подписка на язык: подписи вкладок берутся при отрисовке (`playerMenuShell`).
  useTranslation();
  return (
    <RoleShell
      // Кабинет, голова «Меню» и строки профиля — одной оболочкой с `/menu` (`playerMenuShell`).
      {...playerMenuShell()}
      active={active}
      sub={sub}
      actions={actions}
      floatActions={floatActions}
      pageTitle={title}
      sections={title ? [] : undefined}
      back={back}
      phoneBare={phoneBare}
      bleed
    >
      {children}
    </RoleShell>
  );
}

const tournamentPath = (id: string) => `/player/tournaments/${id}`;

export function PlayerView() {
  const me = useLoad(fetchNationalMe, 'me');
  const { user } = useSession();
  const mine = useMyProfile();
  if (me.data?.member) return <NationalMemberView cabinet="player" id={me.data.member} />;
  return (
    <PlayerShell active="Мой профиль">
      {!me.data && !me.error ? (
        <Spinner className="m-auto self-center" />
      ) : user ? (
        <PlayerProfile userId={user.id} name={user.name} avatar={mine.data?.avatar ?? null} actions={<EditDataLink />} phoneHeroOnly />
      ) : null}
    </PlayerShell>
  );
}

/** Блок профиля своей страницей ✳ (13.12.2026): строка на «Меню». Член сборной — раздел своей карточки сборной; остальные —
 *  блок профиля по рейтинговой карточке (у них есть только рейтинг и личные встречи). */
export function PlayerProfilePartView({ part }: { part: ProfilePart }) {
  const router = useRouter();
  const me = useLoad(fetchNationalMe, 'me');
  const { user } = useSession();
  if (me.data?.member) return <NationalMemberView cabinet="player" id={me.data.member} section={part} />;
  const label = PART_LABEL[part];
  return (
    <PlayerShell active="" title={label} back={{ label: 'Меню', onPress: () => router.push(MENU_PATH) }}>
      {!me.data && !me.error ? <Spinner className="m-auto self-center" /> : user ? <PlayerProfile userId={user.id} part={part} /> : null}
    </PlayerShell>
  );
}

const PART_LABEL: Record<ProfilePart, string> = { rating: 'Рейтинг', points: 'Пункты подготовки', h2h: 'Личные встречи', facts: 'Сведения' };

/** Главная спортсмена ✳ (30.11.2026, `widgets/player-home`): вход спортсмена ведёт сюда. */
export function PlayerHomeView() {
  const { user } = useSession();
  const mine = useMyProfile();
  return (
    <PlayerShell active="Главная">
      <div className="h-full overflow-y-auto ">
        {user && <PlayerHome userId={user.id} name={user.name} avatar={mine.data?.avatar ?? null} tournamentHref={tournamentPath} />}
      </div>
    </PlayerShell>
  );
}

export function PlayerCalendarView() {
  return (
    <PlayerShell active="Главная" sub={boardViews('/player/calendar', useBoardView())}>
      <TournamentBoard detailsPath={tournamentPath} canCreate={false} />
    </PlayerShell>
  );
}

/** Полоса заявки ✳ (30.12.2026): у турнира с несколькими разрядами — одна заявка на все открытые. */
function ApplyBar({ t, userId, onChanged }: { t: TournamentSummary; userId: string; onChanged: () => void }) {
  const events = useEventEntries(t.id, 'self', t.events.length > 1);
  const [round, setRound] = useState(0);
  const open = !!events.data?.some((e) => !e.entered && !e.closed);
  return (
    <SelfApplicationBar
      key={round}
      tournamentId={t.id}
      userId={userId}
      onChanged={() => { events.reload(); onChanged(); }}
      apply={open ? <EventEntryDialog tournamentId={t.id} as="self" me={userId} events={events.data!} onSubmitted={() => { events.reload(); setRound((n) => n + 1); onChanged(); }} /> : undefined}
    />
  );
}

export function PlayerTournamentView({ id }: { id: string }) {
  const router = useRouter();
  const tournament = useTournament(id);
  const { user } = useSession();
  const t = tournament.data;
  return (
    // Страница по образцу Deuce ✳ (30.11.2026, `widgets/player-tournament`); заявка — полосой внизу, у завершённого и
    // отменённого полосы нет (user: «убрать „Турнир завершён — нельзя зарегистрироваться“»).
    <PlayerShell active="Главная" phoneBare floatActions actions={t && user && t.status !== 'finished' && t.status !== 'cancelled' && <ApplyBar t={t} userId={user.id} onChanged={tournament.reload} />}>
      {tournament.error ? (
        <p className="p-6 text-[13px] text-red-600" data-testid="tournament-error">
          {tournament.error}
        </p>
      ) : !t ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <div className="h-full overflow-y-auto bg-shell-page">
          {user && <PlayerTournament t={t} href={tournamentPath(id)} onBack={() => (history.length > 1 ? router.back() : router.push('/player/calendar'))} />}
        </div>
      )}
    </PlayerShell>
  );
}

/** Раздел турнира своей страницей ✳ (31.12.2026): «назад» — на страницу турнира, панели вкладок внизу нет. */
export function PlayerTournamentPartView({ id, part }: { id: string; part: TournamentPart }) {
  const router = useRouter();
  // Финал или подгруппа, выбранные в меню турнира, — страница называется ими.
  const asked = useSearchParams().get('pool');
  const pool = part === 'bracket' && asked && /^(final|\d+)$/.test(asked) ? asked : undefined;
  const tournament = useTournament(id);
  const { user } = useSession();
  const t = tournament.data;
  return (
    <PlayerShell active="" phoneBare title={pool ? poolLabel(pool) : t ? partLabel(t, part) : ' '} back={{ label: 'Турнир', onPress: () => (history.length > 1 ? router.back() : router.push(tournamentPath(id))) }}>
      {tournament.error ? (
        <p className="p-6 text-[13px] text-red-600" data-testid="tournament-error">{tournament.error}</p>
      ) : !t || !user ? (
        <Spinner className="m-auto self-center" />
      ) : (
        // Телефон: страницы строками — на белом ✳ 31.12.2026 (просьба владельца продукта); сетка — на песочном: карточки матчей белые.
        <div className={'h-full overflow-y-auto ' + (part === 'bracket' && t.format !== 'groups' ? '' : 'max-md:bg-shell-page')}>
          <PlayerTournamentPart t={t} me={user.id} part={part} pool={pool} />
        </div>
      )}
    </PlayerShell>
  );
}

/** «Мой матч» (Э14.5). */
export function PlayerMatchView() {
  const { user } = useSession();
  return <PlayerShell active="Мой матч">{user && <MyMatchBoard userId={user.id} />}</PlayerShell>;
}

/** «Аналитика» (Э14.6). */
export function PlayerAnalyticsView() {
  const { user } = useSession();
  return <PlayerShell active="Аналитика">{user && <AnalyticsBoard userId={user.id} tournamentHref={tournamentPath} />}</PlayerShell>;
}

/** «Турниры» — вкладка кабинета ✳ (13.12.2026): сыгранные турниры по образцу «Matches». */
export function PlayerPlayedView() {
  const { user } = useSession();
  const card = useRatingCard(user?.id ?? '');
  return (
    <PlayerShell active="Турниры">
      {user && (
        <PlayedTournaments me={{ id: user.id, name: user.name, avatar: user.avatar, sex: card.data?.profile.sex }} tournamentHref={tournamentPath} />
      )}
    </PlayerShell>
  );
}

/** «Новости» — вкладка кабинета ✳ (13.12.2026): лента сайта карточками. */
export function PlayerNewsView() {
  return (
    <PlayerShell active="Новости">
      <NewsFeed />
    </PlayerShell>
  );
}

/** «Изменение данных» (Э14.9): фото и контакты; «назад» — в профиль. */
export function PlayerDataView() {
  const router = useRouter();
  return (
    <PlayerShell active="" title="Изменение данных" back={{ label: 'Профиль', onPress: () => router.push(PLAYER_PROFILE) }}>
      <MyDataBoard />
    </PlayerShell>
  );
}

/** Своя регистрация ✳ (20.12.2026): на проверке, возвращена с замечанием или подтверждена. */
export function PlayerRegistrationView() {
  const router = useRouter();
  return (
    <PlayerShell active="" title="Регистрация" back={{ label: 'Профиль', onPress: () => router.push(PLAYER_PROFILE) }}>
      <MyRegistration />
    </PlayerShell>
  );
}

/** Свои взносы ✳ (08.12.2026; FEES.md): годовые взносы текущего года и квитанция. */
export function PlayerFeesView() {
  return (
    <PlayerShell active="Взносы">
      <MyFeesBoard year={new Date().getFullYear()} />
    </PlayerShell>
  );
}

/** Свои команды ЕЛНТ ✳ (29.12.2026; LEAGUE.md «Игрок»): туры с отметкой и расписание встреч — только смотреть. */
export function PlayerLeagueView() {
  return (
    <PlayerShell active="Лига">
      <MyTeams />
    </PlayerShell>
  );
}
