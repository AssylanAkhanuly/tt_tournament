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
import { Camera } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';

import { fetchNationalMe, useLoad } from '@/entities/national';
import { ROLE_PLAYER, setMyAvatar, setMyFigure, useMyProfile, useSession } from '@/entities/session';
import { num2, useAnalytics, useRatingCard } from '@/entities/rating';
import { useTournament } from '@/entities/tournament';
import { placeholderFigure } from '@/shared/lib/figure';
import { RoleShell } from '@/views/workspace';
import { AnalyticsBoard, MyMatchBoard } from '@/widgets/athlete';
import { MyDataBoard } from '@/widgets/my-data';
import { ImageDialog, PlayerProfile } from '@/widgets/national';
import { SelfApplicationBar } from '@/features/self-application';
import { PlayerHome } from '@/widgets/player-home';
import { PlayerTournament } from '@/widgets/player-tournament';
import { boardViews, TournamentBoard, useBoardView } from '@/widgets/tournament-board';

import { NationalMemberView } from './NationalViews';
import { EditDataLink, PLAYER_NAV, PLAYER_PROFILE } from './playerNav';
import { MyFeesBoard } from '@/widgets/fees';

/** Цифры спортсмена на «Меню» телефона ✳ (13.12.2026): рейтинг, матчи, победы — те же, что на главной. Грузятся, только когда
 *  «Меню» открыто: узел монтируется вместе со страницей. */
function PlayerAccountStats() {
  const { user } = useSession();
  const card = useRatingCard(user?.id ?? '');
  const totals = useAnalytics(user?.id ?? '', null).data?.totals;
  const tiles: [string, string | number][] = [
    ['Рейтинг', card.data ? num2(card.data.profile.value) : '—'],
    ['Матчей', totals?.matches ?? '—'],
    ['Побед', totals ? totals.wins : '—'],
  ];
  return (
    <div className="grid grid-cols-3 gap-2" data-testid="account-stats">
      {tiles.map(([label, value]) => (
        <div key={label} className="flex flex-col items-center gap-0.5 rounded-2xl bg-shell-side px-2 py-3 text-center shadow-sm ring-1 ring-shell-line">
          <span className="text-[22px] leading-none font-semibold tabular-nums">{value}</span>
          <span className="text-[12px] text-shell-muted">{label}</span>
        </div>
      ))}
    </div>
  );
}

/** Баннер карточки на «Меню» ✳ (13.12.2026): градиент бренда, по центру фигура по пояс из рейтинговой карточки; нет снимка —
 *  белый контур своего пола (`placeholderFigure`), как в шапке профиля. */
function PlayerAccountBanner() {
  const { user } = useSession();
  const card = useRatingCard(user?.id ?? '');
  const r = card.data?.profile;
  const figure = r?.figure ?? null;
  return (
    <div className="absolute inset-0 bg-[linear-gradient(110deg,var(--color-brand-700)_0%,var(--color-brand-600)_45%,color-mix(in_srgb,var(--color-brand-500)_70%,var(--color-brand-600))_100%)]">
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур из `public` */}
      <img
        src={figure ?? placeholderFigure(user?.id ?? '', r?.sex)}
        alt=""
        className={'absolute bottom-0 left-1/2 h-[90%] w-auto max-w-none -translate-x-1/2 object-contain object-bottom ' + (figure ? '' : 'opacity-70 brightness-0 invert')}
        data-testid="account-figure"
        data-photo={figure ? 'yes' : 'no'}
      />
      {/* Сменить фигуру ✳ (13.12.2026): то же окно с обрезкой, что в шапке профиля. */}
      <span className="absolute top-3 right-3">
        <ImageDialog save={setMyFigure} kind="figure" has={!!figure} onChanged={card.reload}>
          <span className="flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-[12px] font-medium text-neutral-700 shadow-sm hover:bg-white">
            <Camera size={14} /> Фигура
          </span>
        </ImageDialog>
      </span>
    </div>
  );
}

/** Сменить своё фото с «Меню» ✳ (13.12.2026): окно с круглой обрезкой; после — перечитать сессию, аватар в оболочке из неё. */
function PlayerAvatarEdit() {
  const { user, reload } = useSession();
  return (
    <ImageDialog save={setMyAvatar} kind="avatar" has={!!user?.avatar} onChanged={() => void reload()}>
      <span className="grid size-9 place-items-center rounded-full border-2 border-white bg-brand-500 text-white shadow-md hover:brightness-110">
        <Camera size={15} />
      </span>
    </ImageDialog>
  );
}

function PlayerShell({ active, sub, actions, title, back, phoneBare, children }: {
  active: string;
  /** Телефон без панели разделов ✳ (30.11.2026): страница турнира — своя «назад» на фото, внизу одна кнопка. */
  phoneBare?: boolean;
  sub?: { label: string; href: string; active?: boolean }[];
  actions?: ReactNode;
  title?: string;
  back?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  return (
    <RoleShell
      kind={ROLE_PLAYER}
      title="Спортсмен"
      nav={PLAYER_NAV}
      active={active}
      sub={sub}
      profileHref={PLAYER_PROFILE}
      actions={actions}
      pageTitle={title}
      sections={title ? [] : undefined}
      back={back}
      phoneBare={phoneBare}
      account={<PlayerAccountStats />}
      accountBanner={<PlayerAccountBanner />}
      accountAvatar={<PlayerAvatarEdit />}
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
        <Spinner className="m-auto" />
      ) : user ? (
        <PlayerProfile userId={user.id} name={user.name} avatar={mine.data?.avatar ?? null} actions={<EditDataLink />} />
      ) : null}
    </PlayerShell>
  );
}

/** Главная спортсмена ✳ (30.11.2026, `widgets/player-home`): вход спортсмена ведёт сюда. */
export function PlayerHomeView() {
  const { user } = useSession();
  const mine = useMyProfile();
  return (
    <PlayerShell active="Главная">
      <div className="h-full overflow-y-auto bg-neutral-100">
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

export function PlayerTournamentView({ id }: { id: string }) {
  const router = useRouter();
  const tournament = useTournament(id);
  const { user } = useSession();
  const t = tournament.data;
  return (
    // Страница по образцу Deuce ✳ (30.11.2026, `widgets/player-tournament`); заявка — полосой внизу, у завершённого и
    // отменённого полосы нет (user: «убрать „Турнир завершён — нельзя зарегистрироваться“»).
    <PlayerShell active="Главная" phoneBare actions={t && user && t.status !== 'finished' && t.status !== 'cancelled' && <SelfApplicationBar tournamentId={t.id} userId={user.id} onChanged={tournament.reload} />}>
      {tournament.error ? (
        <p className="p-6 text-[13px] text-red-600" data-testid="tournament-error">
          {tournament.error}
        </p>
      ) : !t ? (
        <Spinner className="m-auto" />
      ) : (
        <div className="h-full overflow-y-auto bg-white">
          {user && <PlayerTournament t={t} me={user.id} onBack={() => (history.length > 1 ? router.back() : router.push('/player/calendar'))} />}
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

/** «Изменение данных» (Э14.9): фото и контакты; «назад» — в профиль. */
export function PlayerDataView() {
  const router = useRouter();
  return (
    <PlayerShell active="" title="Изменение данных" back={{ label: 'Профиль', onPress: () => router.push(PLAYER_PROFILE) }}>
      <MyDataBoard />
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
