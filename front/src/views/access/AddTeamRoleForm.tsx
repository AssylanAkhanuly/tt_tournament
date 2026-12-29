'use client';

/* «Представитель команды» своей учётке ✳ (29.12.2026, ACCESS.md «Регистрация»): без полей — новых данных о человеке нет,
   проверяют не его, а заявку его команды. После — в кабинет команды. */

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { addTeamRole, type AccessError } from '@/entities/access';
import { useSession } from '@/entities/session';
import { FieldError } from '@/shared/ui/FieldError';

import { ADD_ROLE_FORM } from './AddRoleForm';

export function AddTeamRoleForm({ onBusy }: { onBusy: (busy: boolean) => void }) {
  const router = useRouter();
  const { reload } = useSession();
  const [error, setError] = useState('');

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    onBusy(true);
    try {
      await addTeamRole();
      await reload();
      router.push('/team');
    } catch (e) {
      const err = e as AccessError;
      setError(Object.values(err.fields ?? {})[0] ?? err.message);
      onBusy(false);
    }
  }

  return (
    <form id={ADD_ROLE_FORM} onSubmit={onSubmit} className="flex flex-col gap-3" data-testid="add-role-form" data-as="team">
      <FieldError text={error} testId="add-role-error" />
    </form>
  );
}
