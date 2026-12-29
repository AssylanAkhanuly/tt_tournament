/* Разделы Лиги ✳ (29.12.2026) — одни на меню сотрудника Лиги (`LeagueViews`) и на подпункты «Лиги» у администратора
   федерации (`AdminShell`). */

import { ArrowLeftRight, Banknote, CalendarDays, IdCard, UserCog, Users } from 'lucide-react';

import type { LeagueSection } from '@/entities/league';
import type { RoleNavItem } from '@/views/workspace';

export const LEAGUE_OFFICE = '/league';
export const SEASONS = LEAGUE_OFFICE + '/seasons';

export type OfficeTab = 'applications' | 'payments' | 'players' | 'seasons' | 'transfers' | 'roles';
export const OFFICE_TABS: (RoleNavItem & { id: OfficeTab; section: LeagueSection })[] = [
  { id: 'applications', section: 'applications', label: 'Заявки', href: LEAGUE_OFFICE, icon: <Users size={16} /> },
  { id: 'payments', section: 'payments', label: 'Взносы', href: LEAGUE_OFFICE + '/payments', icon: <Banknote size={16} /> },
  { id: 'players', section: 'registry', label: 'Игроки', href: LEAGUE_OFFICE + '/players', icon: <IdCard size={16} /> },
  { id: 'seasons', section: 'tours', label: 'Сезоны и туры', href: SEASONS, icon: <CalendarDays size={16} /> },
  { id: 'transfers', section: 'transfers', label: 'Передача команд', href: LEAGUE_OFFICE + '/transfers', icon: <ArrowLeftRight size={16} /> },
  { id: 'roles', section: 'roles', label: 'Роли', href: LEAGUE_OFFICE + '/roles', icon: <UserCog size={16} /> },
];
