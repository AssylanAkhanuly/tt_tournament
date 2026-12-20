'use client';

/* Кабинет технического специалиста ✳ (20.12.2026, просьба владельца продукта; роль 26, ROLES.md §26): `/technician` —
   регистрации спортсменов на проверке (Э26.1 → карточка Э26.2). */

import { IdCard } from 'lucide-react';

import { ROLE_TECHNICIAN } from '@/entities/session';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import { RegistrationQueue } from '@/widgets/registration';

const NAV: RoleNavItem[] = [{ label: 'Регистрации', href: '/technician', icon: <IdCard size={16} /> }];

export function TechnicianView() {
  return (
    <RoleShell kind={ROLE_TECHNICIAN} title="Технический специалист" nav={NAV} active="Регистрации" home="/technician" bleed>
      <RegistrationQueue />
    </RoleShell>
  );
}
