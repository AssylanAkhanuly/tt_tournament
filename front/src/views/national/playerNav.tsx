/* Меню кабинета спортсмена ✳ (22.11.2026): одно на профиль сборной и
   прочие страницы кабинета — отдельным файлом, чтобы виды не ссылались друг
   на друга по кругу. Своего профиля в меню нет — он открывается пунктом
   «Профиль» в меню человека (`PLAYER_PROFILE`, решение владельца продукта).

   ✳ (30.11.2026, flows/14 Э14.5, Э14.6): «Мой матч» и «Аналитика». Во флоу
   приложения аналитика — строка профиля, а матч — первая строка списка
   турниров; у веб-кабинета списка турниров «моих» нет (календарь общий), и
   оба экрана стоят разделами меню — на телефоне это вкладки плавающей панели
   (их три и «Меню»). */

import { ChartColumn, CalendarDays, PenLine, Swords } from 'lucide-react';

import { HeroLink } from '@/shared/ui/HeroLink';
import type { RoleNavItem } from '@/views/workspace';

export const PLAYER_NAV: RoleNavItem[] = [
  { label: 'Календарь', href: '/player/calendar', icon: <CalendarDays size={16} /> },
  { label: 'Мой матч', href: '/player/match', icon: <Swords size={16} /> },
  { label: 'Аналитика', href: '/player/analytics', icon: <ChartColumn size={16} /> },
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
