'use client';

/* «Рапорты» кабинета администратора федерации ✳ (30.11.2026, NATIONAL.md «Рапорт в федерацию»): рапорты на
   командирование, которые согласовал главный тренер, — «Рапорты» (принять или вернуть автору) и «Сводный
   рапорт» (`?view=summary`: состав по мероприятию из рапортов, которые сейчас в федерации). */

import { useSearchParams } from 'next/navigation';

import { FederationReports, FederationSummary } from '@/widgets/national';

import { AdminShell } from './AdminShell';

export function AdminReportsView() {
  const view = useSearchParams().get('view') === 'summary' ? 'summary' : 'reports';
  return (
    <AdminShell
      active="Рапорты"
      bleed
      sub={[
        { label: 'Рапорты', href: '/dashboard/reports', active: view === 'reports' },
        { label: 'Сводный рапорт', href: '/dashboard/reports?view=summary', active: view === 'summary' },
      ]}
    >
      {view === 'summary' ? <FederationSummary /> : <FederationReports />}
    </AdminShell>
  );
}
