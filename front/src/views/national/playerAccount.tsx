'use client';

/* Голова «Меню» спортсмена на телефоне ✳ (13.12.2026): цифры, баннер с фигурой и смена фото. Отдельным файлом, потому что
   её надевают две оболочки кабинета спортсмена — своя (`PlayerShell`) и карточка сборной, когда спортсмен в составе
   (`NationalMemberView` с кабинетом `player`). Без второй «Меню», открытое после «Профиля», теряло баннер и цифры. */

import { Banknote, Camera, HeartPulse, Info, ListChecks, PenLine, Swords, TrendingUp } from 'lucide-react';

import { fetchMember, fetchNationalMe, useLoad } from '@/entities/national';
import { num2, useAnalytics, useRatingCard } from '@/entities/rating';
import { ROLE_PLAYER, setMyAvatar, setMyFigure, useSession } from '@/entities/session';
import { placeholderFigure } from '@/shared/lib/figure';
import { AccountLinks } from '@/widgets/app-shell';
import { ImageDialog } from '@/widgets/national';

import type { ShellMemory } from '@/views/workspace';

import { PLAYER_DATA, PLAYER_NAV, PLAYER_PROFILE } from './playerNav';

/** Цифры спортсмена на «Меню» телефона ✳ (13.12.2026): рейтинг, матчи, победы — те же, что на главной. Грузятся, только когда
 *  «Меню» открыто: узел монтируется вместе со страницей. */
export function PlayerAccountStats() {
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
export function PlayerAccountBanner() {
  const { user } = useSession();
  const card = useRatingCard(user?.id ?? '');
  const r = card.data?.profile;
  const figure = r?.figure ?? null;
  const place = r && !r.removedAt ? card.data?.place : null;
  return (
    <div className="absolute inset-0 bg-[linear-gradient(110deg,var(--color-brand-700)_0%,var(--color-brand-600)_45%,color-mix(in_srgb,var(--color-brand-500)_70%,var(--color-brand-600))_100%)]">
      {/* Место в рейтинге огромной цифрой за фигурой ✳ (13.12.2026, просьба владельца продукта). Удалённый из рейтинга места
          не занимает — цифры нет. */}
      {place != null && (
        // Растянута на весь баннер по ширине и высоте ✳ (13.12.2026, просьба владельца продукта): SVG без сохранения пропорций,
        // цифры ровно в рамку — высота рамки равна высоте цифр Inter (≈0,73 кегля), ширина — `textLength`.
        <svg
          aria-hidden
          viewBox="0 0 100 73"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 size-full text-white/15 select-none"
          data-testid="account-place"
        >
          <text x="0" y="73" fontSize="100" fontWeight="900" textLength="100" lengthAdjust="spacingAndGlyphs" fill="currentColor">
            {place}
          </text>
        </svg>
      )}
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
export function PlayerAvatarEdit() {
  const { user, reload } = useSession();
  return (
    <ImageDialog save={setMyAvatar} kind="avatar" has={!!user?.avatar} onChanged={() => void reload()}>
      <span className="grid size-9 place-items-center rounded-full border-2 border-white bg-brand-500 text-white shadow-md hover:brightness-110">
        <Camera size={15} />
      </span>
    </ImageDialog>
  );
}

/** Меню вкладки «Профиль» по группам ✳ (13.12.2026, просьбы владельца продукта: «блоки — отдельными страницами»,
 *  «разложить разделы»): «Выступления» — рейтинг и личные встречи; «Сборная» — сведения, пункты подготовки и медкарта,
 *  только члену сборной и только открытое сервером (`member.access`); «Аккаунт» — свои данные и взносы. Каждый блок
 *  профиля — своя страница `/player/profile/<блок>`; на телефоне профиль показывает только шапку. */
export function PlayerProfileLinks() {
  const me = useLoad(fetchNationalMe, 'me');
  const id = me.data?.member ?? null;
  const member = useLoad(() => (id ? fetchMember(id) : Promise.resolve(null)), 'member:' + (id ?? ''));
  const m = member.data;
  const page = (part: string) => `${PLAYER_PROFILE}/profile/${part}`;
  if (!me.data && !me.error) return null;
  const national = [
    { label: 'Сведения', href: page('facts'), icon: <Info />, show: !!m },
    { label: 'Пункты подготовки', href: page('points'), icon: <ListChecks />, show: !!m?.access.plans },
    { label: 'Медкарта', href: `${PLAYER_PROFILE}/members/${id}/medical`, icon: <HeartPulse />, show: !!m && m.access.medical !== null },
  ].filter((i) => i.show);
  return (
    <>
      <AccountLinks
        title="Выступления"
        items={[
          { label: 'Рейтинг', href: page('rating'), icon: <TrendingUp /> },
          { label: 'Личные встречи', href: page('h2h'), icon: <Swords /> },
        ]}
      />
      <AccountLinks title="Сборная" items={national} />
      <AccountLinks
        title="Аккаунт"
        items={[
          { label: 'Мои данные', href: PLAYER_DATA, icon: <PenLine /> },
          { label: 'Взносы', href: `${PLAYER_PROFILE}/fees`, icon: <Banknote /> },
        ]}
      />
    </>
  );
}

/** Оболочка кабинета спортсмена для `/menu` ✳ (13.12.2026): её же надевает `PlayerShell`, и `/menu` после перезагрузки
 *  собирает ту же голову и строки (`views/menu/shells.tsx`). */
export const playerMenuShell = (): ShellMemory => ({
  kind: ROLE_PLAYER,
  title: 'Спортсмен',
  nav: PLAYER_NAV,
  profileHref: PLAYER_PROFILE,
  account: <PlayerAccountStats />,
  accountBanner: <PlayerAccountBanner />,
  accountAvatar: <PlayerAvatarEdit />,
  accountLinks: <PlayerProfileLinks />,
});
