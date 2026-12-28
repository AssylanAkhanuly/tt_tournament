'use client';

/* «Добавить роль» (`/account/role?as=referee|player`) ✳ (21.12.2026, просьба владельца продукта: «в профиле, а не на
   регистрации»). Открывается из «+ Добавить роль» в «Работать как»; страница — в оболочке последнего кабинета, как «Меню»
   (`views/menu`). Не вошёл — на вход с возвратом сюда; обе роли уже есть — в кабинет. */

import { ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import type { SignupAs } from '@/entities/access';
import { homeFor, useSession } from '@/entities/session';
import { shellFor } from '@/views/menu/MenuView';
import { RoleShell } from '@/views/workspace';

import { AddRoleForm } from './AddRoleForm';

const LABEL: Record<SignupAs, string> = { referee: 'Судья', player: 'Спортсмен' };

export function AddRoleView() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading } = useSession();
  const missing = (['referee', 'player'] as SignupAs[]).filter((k) => !user?.roles.some((r) => r.kind === k));
  const asked = params.get('as') === 'player' ? 'player' : 'referee';
  const [picked, setPicked] = useState<SignupAs | null>(null);
  const as = picked ?? (missing.includes(asked) ? asked : missing[0]);
  const shell = loading ? null : shellFor(user);
  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login?next=' + encodeURIComponent('/account/role?as=' + asked));
    else if (!missing.length || !shell) router.replace(homeFor(user));
  }, [loading, user, missing.length, shell, asked, router]);
  if (!user || !shell || !as) return null;
  return (
    <RoleShell {...shell} menuPage pageTitle="Добавить роль">
      <div className="mx-auto w-full max-w-[27.5rem] py-6" data-testid="add-role-page">
        {missing.length > 1 && (
          <ToggleButtonGroup
            aria-label="Роль"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[as]}
            onSelectionChange={(keys) => setPicked([...keys][0] as SignupAs)}
            className="mb-5 w-full [&>*]:flex-1"
            data-testid="add-role-pick"
          >
            {missing.map((k) => (
              <ToggleButton key={k} id={k}>
                {LABEL[k]}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}
        <AddRoleForm key={as} as={as} />
      </div>
    </RoleShell>
  );
}
