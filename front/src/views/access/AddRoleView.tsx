'use client';

/* «Добавить роль» (`/account/role`) ✳ (21.12.2026, просьба владельца продукта: «в профиле, а не на регистрации»).
   Открывается из «+ Добавить роль» в «Работать как»; страница — в оболочке последнего кабинета, как «Меню» (`views/menu`).
   ✳ 29.12.2026 (просьба владельца продукта): сначала роль — плитками посередине страницы, потом одна кнопка «Добавить» в
   нижней полосе; роли, которые уже есть,
   видны и недоступны. `?as=` выбирает роль заранее. Не вошёл — на вход с возвратом сюда; все роли есть — в
   кабинет. Не `menuPage`: на телефоне он рисует «Меню» вместо содержимого, и формы не было видно. */

import { Button } from '@heroui/react';
import { House } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import type { SignupAs } from '@/entities/access';
import { homeFor, ROLE_TEAM_OWNER, useSession, workspacesOf } from '@/entities/session';
import { shellFor } from '@/views/menu/MenuView';
import { RoleShell } from '@/views/workspace';

import { ADD_ROLE_FORM, AddRoleForm } from './AddRoleForm';
import { AddTeamRoleForm } from './AddTeamRoleForm';
import { RoleTiles } from './RoleTiles';

const KIND: Record<SignupAs, string> = { player: 'player', referee: 'referee', team: ROLE_TEAM_OWNER };
const ALL = Object.keys(KIND) as SignupAs[];

export function AddRoleView() {
  const router = useRouter();
  const params = useSearchParams();
  const wanted = ALL.find((k) => k === params.get('as')) ?? null;
  const { user, loading } = useSession();
  const [picked, setPicked] = useState<SignupAs | null>(wanted);
  const [busy, setBusy] = useState(false);
  const taken = ALL.filter((k) => user?.roles.some((r) => r.kind === KIND[k]));
  const full = taken.length === ALL.length;
  const as = picked && !taken.includes(picked) ? picked : null;
  // Перезагрузили страницу в кабинете без записи в `MENU_SHELLS` — меню из одного пункта, его главной.
  const own = workspacesOf(user)[0];
  const shell = loading ? null : (shellFor(user) ?? (own ? { kind: own.kind, title: own.title, nav: [{ label: 'Главная', href: own.to, icon: <House size={16} /> }] } : null));
  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login?next=' + encodeURIComponent('/account/role' + (wanted ? '?as=' + wanted : '')));
    else if (full || !shell) router.replace(homeFor(user));
  }, [loading, user, full, shell, wanted, router]);
  if (!user || !shell || full) return null;
  return (
    <RoleShell
      {...shell}
      pageTitle="Добавить роль"
      actions={
        <Button type="submit" form={ADD_ROLE_FORM} variant="primary" className="rounded-xl max-md:flex-1" isDisabled={!as || busy} data-testid="add-role-submit">
          {busy ? 'Добавляем…' : 'Добавить'}
        </Button>
      }
    >
      <div className="m-auto flex w-full max-w-4xl flex-col" data-testid="add-role-page">
        <RoleTiles label="Роль" value={as} onPick={setPicked} taken={taken} testId="add-role-pick" large />
        <div className="mx-auto w-full max-w-[34rem] [&>:not(:empty)]:mt-6">
          {as === 'team' ? <AddTeamRoleForm onBusy={setBusy} /> : as && <AddRoleForm key={as} as={as} onBusy={setBusy} />}
        </div>
      </div>
    </RoleShell>
  );
}
