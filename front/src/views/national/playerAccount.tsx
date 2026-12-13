'use client';

/* Голова «Меню» спортсмена на телефоне ✳ (13.12.2026): цифры, баннер с фигурой и смена фото. Отдельным файлом, потому что
   её надевают две оболочки кабинета спортсмена — своя (`PlayerShell`) и карточка сборной, когда спортсмен в составе
   (`NationalMemberView` с кабинетом `player`). Без второй «Меню», открытое после «Профиля», теряло баннер и цифры. */

import { Label, Switch } from '@heroui/react';
import { Banknote, Camera, Check, ChevronRight, HeartPulse, Info, Languages, ListChecks, Moon, PenLine, Swords, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { fetchMember, fetchNationalMe, useLoad } from '@/entities/national';
import { num2, useAnalytics, useRatingCard } from '@/entities/rating';
import { ROLE_PLAYER, setMyAvatar, setMyFigure, useSession } from '@/entities/session';
import { placeholderFigure } from '@/shared/lib/figure';
import { setTheme, useTheme } from '@/shared/lib/theme';
import { i18n, LANGS, setLang, type Lang } from '@/shared/i18n/config';
import { BottomSheet } from '@/shared/ui/BottomSheet';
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
          <text x="0" y="73" fontSize="104" textLength="100" lengthAdjust="spacingAndGlyphs" fill="currentColor" className="font-[family-name:var(--font-jersey)]">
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
  const { t } = useTranslation();
  const me = useLoad(fetchNationalMe, 'me');
  const id = me.data?.member ?? null;
  const member = useLoad(() => (id ? fetchMember(id) : Promise.resolve(null)), 'member:' + (id ?? ''));
  const m = member.data;
  const page = (part: string) => `${PLAYER_PROFILE}/profile/${part}`;
  if (!me.data && !me.error) return null;
  const national = [
    { label: t('facts'), href: page('facts'), icon: <Info />, show: !!m },
    { label: t('points'), href: page('points'), icon: <ListChecks />, show: !!m?.access.plans },
    { label: t('medical'), href: `${PLAYER_PROFILE}/members/${id}/medical`, icon: <HeartPulse />, show: !!m && m.access.medical !== null },
  ].filter((i) => i.show);
  return (
    <>
      <AccountLinks
        title={t('group_performance')}
        items={[
          { label: t('rating'), href: page('rating'), icon: <TrendingUp /> },
          { label: t('h2h'), href: page('h2h'), icon: <Swords /> },
        ]}
      />
      <AccountLinks title={t('group_national')} items={national} />
      <AccountLinks
        title={t('group_account')}
        items={[
          { label: t('my_data'), href: PLAYER_DATA, icon: <PenLine /> },
          { label: t('fees'), href: `${PLAYER_PROFILE}/fees`, icon: <Banknote /> },
        ]}
      />
      <PlayerSettings />
    </>
  );
}

/** «Настройки» ✳ (14.12.2026, решение владельца продукта: настоящая тёмная тема и язык): тёмная тема — переключателем
 *  (`shared/lib/theme.ts`), язык — строкой со значением, выбор — панелью снизу (`shared/i18n/config.ts`). Выбор — на
 *  устройстве. */
export function PlayerSettings() {
  const { t } = useTranslation();
  const theme = useTheme();
  const lang = (i18n.language as Lang) || 'ru';
  const [langOpen, setLangOpen] = useState(false);
  return (
    <section data-testid="account-settings">
      <p className="px-4 pb-2 text-[12px] font-semibold tracking-wider text-shell-faint uppercase">{t('group_settings')}</p>
      <div className="divide-y divide-shell-line border-y border-shell-line">
        {/* Вся строка — переключатель: у HeroUI v3 он работает только с `Switch.Content` внутри. */}
        <Switch isSelected={theme === 'dark'} onChange={(on) => setTheme(on ? 'dark' : 'light')} className="w-full" data-testid="settings-theme">
          <Switch.Content className="flex w-full items-center gap-3 px-4 py-3 text-[15px]">
            <span className="text-shell-muted [&_svg]:size-[18px]">
              <Moon />
            </span>
            <Label className="min-w-0 flex-1 cursor-pointer truncate text-[15px] font-normal">{t('dark_mode')}</Label>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
          </Switch.Content>
        </Switch>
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
              {l.id === lang && <Check size={18} className="text-brand-600 dark:text-brand-400" />}
            </button>
          ))}
        </div>
      </BottomSheet>
    </section>
  );
}

/** Подпись вкладки на выбранном языке; адрес — ключ, подпись `label` остаётся русской (по ней оболочка ищет выбранную). */
const TAB_KEY: Record<string, string> = { '/player/home': 'tab_home', '/player/played': 'tab_tournaments', '/player/news': 'tab_news', '/player/fees': 'tab_fees' };

/** Оболочка кабинета спортсмена для `/menu` ✳ (13.12.2026): её же надевает `PlayerShell`, и `/menu` после перезагрузки
 *  собирает ту же голову и строки (`views/menu/shells.tsx`). */
export const playerMenuShell = (): ShellMemory => ({
  kind: ROLE_PLAYER,
  title: 'Спортсмен',
  nav: PLAYER_NAV.map((n) => (TAB_KEY[n.href] ? { ...n, short: i18n.t(TAB_KEY[n.href]) } : n)),
  profileHref: PLAYER_PROFILE,
  account: <PlayerAccountStats />,
  accountBanner: <PlayerAccountBanner />,
  accountAvatar: <PlayerAvatarEdit />,
  accountLinks: <PlayerProfileLinks />,
});
