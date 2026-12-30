'use client';

/* Голова «Меню» спортсмена на телефоне ✳ (13.12.2026): цифры, баннер с фигурой и смена фото. Отдельным файлом, потому что
   её надевают две оболочки кабинета спортсмена — своя (`PlayerShell`) и карточка сборной, когда спортсмен в составе
   (`NationalMemberView` с кабинетом `player`). Без второй «Меню», открытое после «Профиля», теряло баннер и цифры. */


import { Banknote, Camera, Check, ChevronRight, HeartPulse, IdCard, Info, Languages, ListChecks, PenLine, Swords, TrendingUp, Trophy } from 'lucide-react';
import { Dropdown, Label } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { fetchMember, fetchNationalMe, type NationalMember } from '@/entities/national';
import { num2, useAnalytics, useRatingCard } from '@/entities/rating';
import { ROLE_PLAYER, setMyAvatar, setMyFigure, useSession } from '@/entities/session';
import { REGISTRATION_PATH, RegistrationNotice } from '@/features/player-registration';
import { placeholderFigure } from '@/shared/lib/figure';
import { i18n, LANGS, setLang, type Lang } from '@/shared/i18n/config';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { AccountLinks } from '@/widgets/app-shell';
import { ImageDialog } from '@/widgets/national';

import type { ShellMemory } from '@/views/workspace';

import { PLAYER_DATA, PLAYER_NAV, PLAYER_PROFILE } from './playerNav';
import { MVP } from '@/shared/config/mvp';

/** Цифры спортсмена на «Меню» телефона ✳ (13.12.2026): рейтинг, матчи, победы — те же, что на главной. Грузятся, только когда
 *  «Меню» открыто: узел монтируется вместе со страницей. */
export function PlayerAccountStats() {
  const { user } = useSession();
  const card = useRatingCard(user?.id ?? '');
  const totals = useAnalytics(user?.id ?? '', null).data?.totals;
  const { t } = useTranslation();
  const tiles: [string, string | number][] = [
    [t('rating'), card.data ? num2(card.data.profile.value) : '—'],
    [t('matches'), totals?.matches ?? '—'],
    [t('wins'), totals ? totals.wins : '—'],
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
          {/* Гарнитура номера на майке — Bebas Neue (`--font-jersey`, как место в составе сборной) ✳ (14.12.2026). */}
          <text x="0" y="73" fontSize="104" textLength="100" lengthAdjust="spacingAndGlyphs" fill="currentColor" className="font-[family-name:var(--font-jersey)] font-extrabold tracking-tighter">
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
type ProfileGroup = { title: string; items: { label: string; href: string; icon: ReactNode }[] };

/** Доступ к разделам сборной — один раз за открытие кабинета ✳ 16.12.2026 (просьба владельца продукта: «загрузить один
 *  раз, а не при каждом открытии меню»): запрос уходит, как только рисуется оболочка спортсмена (`playerMenuShell`), и
 *  меню под карточкой открывается уже со всеми строками. */
type ProfileAccess = { member: string | null; m: NationalMember | null };
let access: ProfileAccess | null = null;
let pending: Promise<ProfileAccess> | null = null;
function loadAccess(): Promise<ProfileAccess> {
  pending ??= fetchNationalMe()
    .then(async (me) => (access = { member: me.member ?? null, m: me.member ? await fetchMember(me.member) : null }))
    .catch((e) => {
      pending = null;
      throw e;
    });
  return pending;
}
function useAccess(): ProfileAccess | null {
  const [a, set] = useState(access);
  useEffect(() => {
    if (!a) loadAccess().then(set, () => set({ member: null, m: null }));
  }, [a]);
  return a;
}

/** Группы разделов профиля — одни для «Меню» телефона и меню под карточкой в сайдбаре ✳ 16.12.2026. */
function useProfileGroups(): ProfileGroup[] | null {
  const { t } = useTranslation();
  const { user } = useSession();
  const a = useAccess();
  const id = a?.member ?? null;
  const m = a?.m ?? null;
  const page = (part: string) => `${PLAYER_PROFILE}/profile/${part}`;
  if (!a) return null;
  return [
    {
      title: t('group_performance'),
      items: [
        { label: t('rating'), href: page('rating'), icon: <TrendingUp /> },
        { label: t('h2h'), href: page('h2h'), icon: <Swords /> },
        { label: t('league'), href: `${PLAYER_PROFILE}/league`, icon: <Trophy /> },
      ],
    },
    {
      title: t('group_national'),
      items: [
        { label: t('facts'), href: page('facts'), icon: <Info />, show: !!m },
        { label: t('points'), href: page('points'), icon: <ListChecks />, show: !!m?.access.plans },
        { label: t('medical'), href: `${PLAYER_PROFILE}/members/${id}/medical`, icon: <HeartPulse />, show: !!m && m.access.medical !== null },
      ]
        // Сборная в MVP скрыта ✳ 21.12.2026.
        .filter((i) => i.show && !MVP)
        .map(({ label, href, icon }) => ({ label, href, icon })),
    },
    {
      title: t('group_account'),
      items: [
        { label: t('my_data'), href: PLAYER_DATA, icon: <PenLine /> },
        // Только у того, кто регистрировался сам ✳ 20.12.2026.
        ...(user?.registration ? [{ label: t('registration'), href: REGISTRATION_PATH, icon: <IdCard /> }] : []),
        { label: t('fees'), href: `${PLAYER_PROFILE}/fees`, icon: <Banknote /> },
      ],
    },
  ];
}

export function PlayerProfileLinks() {
  const groups = useProfileGroups();
  if (!groups) return null;
  return (
    <>
      {groups.filter((g) => g.items.length).map((g) => (
        <AccountLinks key={g.title} title={g.title} items={g.items} />
      ))}
      <PlayerSettings />
    </>
  );
}

/** Разделы профиля в меню под карточкой человека в сайдбаре ✳ 16.12.2026 (просьба владельца продукта: «здесь, в меню
 *  профиля») — группами, как на «Меню» телефона; на странице профиля их больше нет. */
export function PlayerProfileMenu() {
  const router = useRouter();
  const groups = useProfileGroups();
  if (!groups) return null;
  return (
    <>
      {groups
        .filter((g) => g.items.length)
        .map((g) => (
          <Dropdown.Section key={g.title}>
            <Dropdown.Item textValue={g.title} isDisabled className="rounded-xl opacity-100! py-1">
              <span className="font-[family-name:var(--font-poster)] text-[13px] font-bold tracking-wide text-yellow-400 uppercase">{g.title}</span>
            </Dropdown.Item>
            {g.items.map((i) => (
              <Dropdown.Item key={i.href} id={i.href} textValue={i.label} className="rounded-xl [&_svg]:size-4" onAction={() => router.push(i.href)} data-testid="person-menu-link">
                {i.icon}
                <Label>{i.label}</Label>
              </Dropdown.Item>
            ))}
          </Dropdown.Section>
        ))}
    </>
  );
}

/** «Настройки» ✳ (14.12.2026): язык — строкой со значением, выбор — панелью снизу (`shared/i18n/config.ts`), на
 *  устройстве. Переключатель тёмной темы снят ✳ 16.12.2026 (решение владельца продукта: «убрать тёмную и светлую
 *  тему» — тема одна, `shared/lib/theme.ts`). */
export function PlayerSettings() {
  const { t } = useTranslation();
  const lang = (i18n.language as Lang) || 'ru';
  const [langOpen, setLangOpen] = useState(false);
  return (
    <section data-testid="account-settings">
      <p className="px-4 pb-2 text-[12px] font-semibold tracking-wider text-shell-faint uppercase">{t('group_settings')}</p>
      <div className="mx-3 overflow-hidden rounded-3xl glass divide-y divide-shell-line">
        <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px]" onClick={() => setLangOpen(true)} data-testid="settings-lang">
          <span className="text-shell-muted [&_svg]:size-[18px]">
            <Languages />
          </span>
          <span className="min-w-0 flex-1 truncate">{t('language')}</span>
          <span className="text-[14px] text-shell-muted" data-testid="settings-lang-value">
            {LANGS.find((l) => l.id === lang)?.name}
          </span>
          <ChevronRight size={18} className="text-shell-faint" />
        </button>
      </div>
      <BottomSheet isOpen={langOpen} onOpenChange={setLangOpen} title={t('language')} testId="settings-lang-sheet" bodyClassName="pb-6">
        <div className="divide-y divide-shell-line">
          {LANGS.map((l) => (
            <button
              key={l.id}
              type="button"
              className="flex w-full items-center gap-3 px-6 py-3.5 text-left text-[15px] text-shell-ink"
              onClick={() => {
                setLang(l.id);
                setLangOpen(false);
              }}
              aria-pressed={l.id === lang}
              data-testid={'settings-lang-' + l.id}
            >
              <span className="flex-1">{l.name}</span>
              {l.id === lang && <Check size={18} className="text-brand-600" />}
            </button>
          ))}
        </div>
      </BottomSheet>
    </section>
  );
}

/** Подпись вкладки на выбранном языке; адрес — ключ, подпись `label` остаётся русской (по ней оболочка ищет выбранную). */
const TAB_KEY: Record<string, string> = { '/player/home': 'tab_home', '/player/played': 'tab_tournaments', '/player/league': 'tab_league', '/player/news': 'tab_news', '/player/fees': 'tab_fees' };

/** Оболочка кабинета спортсмена для `/menu` ✳ (13.12.2026): её же надевает `PlayerShell`, и `/menu` после перезагрузки
 *  собирает ту же голову и строки (`views/menu/shells.tsx`). */
export const playerMenuShell = (): ShellMemory => {
  // Разделы меню под карточкой — грузим сразу с оболочкой, один раз.
  if (typeof window !== 'undefined') void loadAccess().catch(() => undefined);
  return {
  kind: ROLE_PLAYER,
  title: 'Спортсмен',
  nav: PLAYER_NAV.map((n) => (TAB_KEY[n.href] ? { ...n, short: i18n.t(TAB_KEY[n.href]) } : n)),
  profileHref: PLAYER_PROFILE,
  account: <PlayerAccountStats />,
  accountBanner: <PlayerAccountBanner />,
  accountAvatar: <PlayerAvatarEdit />,
  accountLinks: <PlayerProfileLinks />,
  accountMenu: <PlayerProfileMenu />,
  notice: <RegistrationNotice />,
  };
};
