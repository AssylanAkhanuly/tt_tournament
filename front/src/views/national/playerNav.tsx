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

import { Banknote, House, Newspaper, PenLine, Trophy } from 'lucide-react';

import { HeroLink } from '@/shared/ui/HeroLink';
import type { RoleNavItem } from '@/views/workspace';

export const PLAYER_NAV: RoleNavItem[] = [
  // Главная ✳ (30.11.2026, решение владельца продукта: образцы «Let's make today productive» и HomeLuxe).
  // Календаря у спортсмена нет (решение владельца продукта): турниры — с главной.
  { label: 'Главная', href: '/player/home', icon: <House size={16} /> },
  // Свои турниры ✳ (13.12.2026, просьба владельца продукта: «во вкладки», вид — образец «Matches»).
  { label: 'Турниры', href: '/player/played', icon: <Trophy size={16} /> },
  // Новости ✳ (13.12.2026, просьба владельца продукта; образец «Trending News»): лента сайта карточками.
  { label: 'Новости', href: '/player/news', icon: <Newspaper size={16} /> },
  // Взносы ✳ (08.12.2026, роль 2 и flows/14 Э14.7; FEES.md): свой годовой взнос и квитанция. На телефоне — не во вкладках,
  // а строкой «Разделов» на «Меню» ✳ (13.12.2026, просьба владельца продукта).
  { label: 'Взносы', href: '/player/fees', icon: <Banknote size={16} />, secondary: true },
];

/** Свой профиль — пункт «Профиль» в меню человека. */
export const PLAYER_PROFILE = '/player';
/** «Изменение данных» (Э14.9) — с шапки своего профиля. */
export const PLAYER_DATA = '/player/data';

export const EditDataLink = ({ href = PLAYER_DATA }: { href?: string }) => (
  <HeroLink href={href} icon={<PenLine size={16} />} testId="profile-edit-data">
    Изменить данные
  </HeroLink>
);
