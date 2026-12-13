/* Кабинет судьи — разделы меню ✳ (вынесены 13.12.2026). Здесь, а не в `views/referee`: тем же меню открываются страницы
   должностей турнира (главный судья, главный секретарь, заместитель, врач соревнований) — они часть кабинета судьи, а
   не отдельные роли (просьба владельца продукта 13.12.2026; `RoleShell` `underReferee`). В сайдбаре они — своей группой
   «Должности» под главным меню, только те, что у человека есть (`refereeNav`). */

import { CalendarDays, ClipboardCheck, ClipboardList, FileText, Gavel, History, House, ListOrdered, Stethoscope, Trophy, UserCog } from 'lucide-react';

import { ROLE_CHIEF_REFEREE, ROLE_CHIEF_SECRETARY, ROLE_COMPETITION_DOCTOR, ROLE_DEPUTY_CHIEF_REFEREE, type SessionUser } from '@/entities/session';

import type { RoleNavItem } from './RoleShell';

/** Разделы кабинета. Новый раздел — строка здесь. */
export const REFEREE_NAV: RoleNavItem[] = [
  // Главная вместо календаря и «Моего стола» ✳ (01.12.2026, решение владельца продукта): матч стола, назначения,
  // приём заявок судей — на ней (`RefereeHome`).
  { label: 'Главная', href: '/referee', icon: <House size={16} /> },
  // Календарь турниров — подать заявку на судейство ✳ (08.12.2026, просьба владельца продукта): «Подробнее» ведёт на
  // страницу турнира кабинета судьи с полосой «Подать заявку».
  { label: 'Календарь', href: '/referee/calendar', icon: <CalendarDays size={16} /> },
  // Рейтинг судей открыт судьям ✳ (07.12.2026, TZ.md §7.2; REFEREES.md «Рейтинг судей»).
  { label: 'Рейтинг судей', href: '/referee/rating', icon: <Trophy size={16} /> },
  // Онлайн-аттестация ✳ (08.12.2026, flows/00j Э0.14; REFEREES.md «Аттестация»): своим разделом и карточкой сбоку
  // в профиле (как медкарта у сборной) — обе ведут на `/referee/attestation` (просьба владельца продукта).
  { label: 'Аттестация', href: '/referee/attestation', icon: <ClipboardCheck size={16} /> },
  // Журнал начислений, документы и история судейства — разделами меню ✳ (08.12.2026, просьба владельца продукта); сюда же
  // ведут плитки своего профиля.
  { label: 'Журнал начислений', href: '/referee/journal', icon: <ListOrdered size={16} /> },
  { label: 'Документы', href: '/referee/documents', icon: <FileText size={16} /> },
  { label: 'История судейства', href: '/referee/history', icon: <History size={16} /> },
  // «Лига» из меню снята ✳ (23.11.2026, решение владельца продукта); страница
  // `/referee/league` (встречи Лиги, которые он судит) осталась по адресу.
];

/** Своя карточка судьи (Э0.8) — пункт «Профиль» в меню человека ✳ (30.11.2026), как у спортсмена. */
export const REFEREE_PROFILE = '/referee/profile';

const MAIN = 'Главное меню';
const POSITIONS_GROUP = 'Должности';

/** Должности турнира и их список турниров. Новая должность — строка здесь. */
export const REFEREE_POSITIONS: { kind: string; item: RoleNavItem }[] = [
  { kind: ROLE_CHIEF_REFEREE, item: { label: 'Главный судья', href: '/chief', icon: <Gavel size={16} /> } },
  { kind: ROLE_CHIEF_SECRETARY, item: { label: 'Главный секретарь', href: '/secretary', icon: <ClipboardList size={16} /> } },
  { kind: ROLE_DEPUTY_CHIEF_REFEREE, item: { label: 'Заместитель главного судьи', href: '/deputy', icon: <UserCog size={16} /> } },
  { kind: ROLE_COMPETITION_DOCTOR, item: { label: 'Врач соревнований', href: '/medic', icon: <Stethoscope size={16} /> } },
];

/** Пункт должности в меню судьи — чтобы её страница подсвечивала его. */
export const positionLabel = (kind: string) => REFEREE_POSITIONS.find((p) => p.kind === kind)?.item.label;

/** Меню кабинета судьи: главное меню и, если у человека есть должности на турнирах, — группа «Должности». */
export function refereeNav(user: SessionUser | null): RoleNavItem[] {
  const held = REFEREE_POSITIONS.filter((p) => user?.roles.some((r) => r.kind === p.kind));
  if (!held.length) return REFEREE_NAV;
  return [...REFEREE_NAV.map((n) => ({ ...n, group: MAIN })), ...held.map((p) => ({ ...p.item, group: POSITIONS_GROUP }))];
}
