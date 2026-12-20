/* Кабинет судьи — разделы меню ✳ (вынесены 13.12.2026). Здесь, а не в `views/referee`: тем же меню открываются страницы
   должностей турнира (главный судья, главный секретарь, заместитель) — они часть кабинета судьи, а не отдельные роли
   (просьба владельца продукта 13.12.2026; `RoleShell` `underReferee`). Врач соревнований — отдельная роль со своим
   кабинетом `/medic` ✳ 17.12.2026 (решение владельца продукта). В сайдбаре они — своей группой
   «Должности» под главным меню, только те, что у человека есть (`refereeNav`). */

import { CalendarDays, ClipboardCheck, ClipboardList, FileText, Gavel, Table2, UserCog } from 'lucide-react';

import { ROLE_CHIEF_REFEREE, ROLE_CHIEF_SECRETARY, ROLE_DEPUTY_CHIEF_REFEREE, ROLE_REFEREE, type SessionUser } from '@/entities/session';

import type { RoleNavItem } from './RoleShell';
import { mvpOnly } from '@/shared/config/mvp';

/** Разделы кабинета. Новый раздел — строка здесь. */
const FULL_REFEREE_NAV: RoleNavItem[] = [
  // В меню — только календарь, аттестация и документы ✳ 17.12.2026 (просьба владельца продукта). Главная (`/referee`,
  // матч стола и назначения), рейтинг судей, журнал начислений, история судейства и `/referee/league` остались по адресу;
  // на журнал и историю ведут плитки своего профиля.
  // Календарь турниров — подать заявку на судейство ✳ (08.12.2026): «Подробнее» ведёт на страницу турнира кабинета судьи.
  { label: 'Календарь', href: '/referee/calendar', icon: <CalendarDays size={16} /> },
  // Онлайн-аттестация ✳ (08.12.2026, flows/00j Э0.14; REFEREES.md «Аттестация»).
  { label: 'Аттестация', href: '/referee/attestation', icon: <ClipboardCheck size={16} /> },
  { label: 'Документы', href: '/referee/documents', icon: <FileText size={16} /> },
];

/** В MVP — только «Календарь» ✳ 21.12.2026: аттестация и документы скрыты. */
export const REFEREE_NAV = mvpOnly(FULL_REFEREE_NAV, (n) => n.label === 'Календарь');

/** Своя карточка судьи (Э0.8) — пункт «Профиль» в меню человека ✳ (30.11.2026), как у спортсмена. */
export const REFEREE_PROFILE = '/referee/profile';

const MAIN = 'Главное меню';
const POSITIONS_GROUP = 'Должности';

/** Должности турнира и их список турниров. Новая должность — строка здесь. */
export const REFEREE_POSITIONS: { kind: string; item: RoleNavItem; tournamentOnly?: boolean }[] = [
  // Судья за столом ✳ 17.12.2026 (просьба владельца продукта): назначение судьёй турнира (`referee` с областью
  // `tournament`; системная роль «Судья» есть у всех судей и пункт не открывает). Ведёт на главную судьи — там матчи
  // стола и вход в ввод счёта.
  { kind: ROLE_REFEREE, tournamentOnly: true, item: { label: 'Судья за столом', href: '/referee', icon: <Table2 size={16} /> } },
  { kind: ROLE_CHIEF_REFEREE, item: { label: 'Главный судья', href: '/chief', icon: <Gavel size={16} /> } },
  { kind: ROLE_CHIEF_SECRETARY, item: { label: 'Главный секретарь', href: '/secretary', icon: <ClipboardList size={16} /> } },
  { kind: ROLE_DEPUTY_CHIEF_REFEREE, item: { label: 'Заместитель главного судьи', href: '/deputy', icon: <UserCog size={16} /> } },
];

/** Пункт должности в меню судьи — чтобы её страница подсвечивала его. */
export const positionLabel = (kind: string) => REFEREE_POSITIONS.find((p) => p.kind === kind)?.item.label;

/** Меню кабинета судьи: главное меню и, если у человека есть должности на турнирах, — группа «Должности». */
export function refereeNav(user: SessionUser | null): RoleNavItem[] {
  const held = REFEREE_POSITIONS.filter((p) => user?.roles.some((r) => r.kind === p.kind && (!p.tournamentOnly || r.scope === 'tournament')));
  if (!held.length) return REFEREE_NAV;
  return [...REFEREE_NAV.map((n) => ({ ...n, group: MAIN })), ...held.map((p) => ({ ...p.item, group: POSITIONS_GROUP }))];
}
