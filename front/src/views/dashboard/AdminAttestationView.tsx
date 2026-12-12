'use client';

/* «Аттестация» администратора федерации ✳ (08.12.2026; решение владельца продукта: базу вопросов ведёт и попытки
   добавляет администратор; REFEREES.md «Аттестация»). Виды — подпунктами: «Результаты» (по умолчанию), «Вопросы»
   (`?view=bank`), «Настройки» (`?view=settings`). */

import { useSearchParams } from 'next/navigation';

import { AttestationQuestions, AttestationResults, AttestationSettingsForm } from '@/widgets/attestation';

import { AdminShell } from './AdminShell';

const BASE = '/dashboard/attestation';

export function AdminAttestationView() {
  const asked = useSearchParams().get('view');
  const view = asked === 'bank' || asked === 'settings' ? asked : 'results';
  return (
    <AdminShell
      active="Аттестация"
      bleed
      sub={[
        { label: 'Результаты', href: BASE, active: view === 'results' },
        { label: 'Вопросы', href: BASE + '?view=bank', active: view === 'bank' },
        { label: 'Настройки', href: BASE + '?view=settings', active: view === 'settings' },
      ]}
    >
      {view === 'bank' ? <AttestationQuestions /> : view === 'settings' ? <AttestationSettingsForm /> : <AttestationResults />}
    </AdminShell>
  );
}
