/* Меню кабинета спортсмена ✳ (22.11.2026): одно на профиль сборной и
   прочие страницы кабинета — отдельным файлом, чтобы виды не ссылались друг
   на друга по кругу. Своего профиля в меню нет — он открывается пунктом
   «Профиль» в меню человека (`PLAYER_PROFILE`, решение владельца продукта).

   ✳ (30.11.2026, flows/14 Э14.5, Э14.6): «Мой матч» и «Аналитика». Во флоу
   приложения аналитика — строка профиля, а матч — первая строка списка
   турниров; у веб-кабинета списка турниров «моих» нет (календарь общий), и
   оба экрана стояли разделами меню. ✳ (30.11.2026, решение владельца продукта: «убрать „Аналитику“ и „Мой
   матч“») — из меню убраны: свой матч теперь на странице турнира (`widgets/player-tournament`, карточка на
   фото зала); страницы `/player/match` и `/player/analytics` остались по адресу. */

import { House, Newspaper, PenLine, Trophy, Users } from 'lucide-react';

import { HeroLink } from '@/shared/ui/HeroLink';
import type { RoleNavItem } from '@/views/workspace';
import { mvpOnly } from '@/shared/config/mvp';

const FULL_PLAYER_NAV: RoleNavItem[] = [
  // Главная ✳ (30.11.2026, решение владельца продукта: образцы «Let's make today productive» и HomeLuxe).
  // Календаря у спортсмена нет (решение владельца продукта): турниры — с главной.
  { label: 'Главная', href: '/player/home', icon: <House size={16} /> },
  // Свои турниры ✳ (13.12.2026, просьба владельца продукта: «во вкладки», вид — образец «Matches»).
  { label: 'Турниры', href: '/player/played', icon: <Trophy size={16} /> },
  // Свои команды Евразийской лиги ✳ (30.12.2026, просьба владельца продукта): туры и расписание встреч.
  { label: 'Лига', href: '/player/league', icon: <Users size={16} /> },
  // Новости ✳ (13.12.2026, просьба владельца продукта; образец «Trending News»): лента сайта карточками.
  { label: 'Новости', href: '/player/news', icon: <Newspaper size={16} /> },
  // Взносы ✳ (08.12.2026, роль 2 и flows/14 Э14.7; FEES.md) — не в сайдбаре ✳ 16.12.2026 (просьба владельца продукта): строкой
  // группы «Аккаунт» меню под карточкой человека и «Меню» телефона (`useProfileGroups`).
];

/** В MVP — «Главная», «Турниры» и «Лига» ✳ 30.12.2026: новости скрыты. */
export const PLAYER_NAV = mvpOnly(FULL_PLAYER_NAV, (n) => n.label !== 'Новости');

/** Свой профиль — пункт «Профиль» в меню человека. */
export const PLAYER_PROFILE = '/player';
/** «Изменение данных» (Э14.9) — с шапки своего профиля. */
export const PLAYER_DATA = '/player/data';

export const EditDataLink = ({ href = PLAYER_DATA }: { href?: string }) => (
  <HeroLink href={href} icon={<PenLine size={16} />} testId="profile-edit-data">
    Изменить данные
  </HeroLink>
);
