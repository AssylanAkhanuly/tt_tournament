'use client';

/* Оболочки кабинетов для `/menu` без памяти ✳ (13.12.2026): перезагрузили «Меню» или открыли его по адресу — кабинет,
   который нарисовал бы «Меню», ещё не открывался, и памяти о нём нет (`workspace/lastShell.ts`). Тогда оболочка
   собирается здесь по роли. Новый кабинет — одна строка в `MENU_SHELLS`; кабинета нет в списке — ведём на главную роли. */

import { ROLE_PLAYER, ROLE_REFEREE, ROLE_TEAM_COACH, ROLE_TEAM_OWNER } from '@/entities/session';
import { playerMenuShell } from '@/views/national';
import { TEAM_NAV } from '@/views/team';
import { REFEREE_NAV, REFEREE_PROFILE, type ShellMemory } from '@/views/workspace';

export const MENU_SHELLS: Record<string, () => ShellMemory> = {
  [ROLE_PLAYER]: playerMenuShell,
  [ROLE_REFEREE]: () => ({ kind: ROLE_REFEREE, title: 'Судья', nav: REFEREE_NAV, profileHref: REFEREE_PROFILE }),
  [ROLE_TEAM_OWNER]: () => ({ kind: ROLE_TEAM_OWNER, title: 'Представитель команды', nav: TEAM_NAV }),
  [ROLE_TEAM_COACH]: () => ({ kind: ROLE_TEAM_COACH, title: 'Тренер команды', nav: TEAM_NAV }),
};
