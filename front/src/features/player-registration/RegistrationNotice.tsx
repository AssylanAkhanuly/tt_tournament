'use client';

/* «Профиль не подтверждён» ✳ (20.12.2026, просьба владельца продукта) — полосой над каждой страницей кабинета спортсмена и
   ✳ 21.12.2026 судьи,
   пока технический специалист не проверил регистрацию. Щелчок — своя регистрация: что на проверке или что исправить. */

import { ChevronRight, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';

import { useSession } from '@/entities/session';

export const REGISTRATION_PATH = '/player/registration';
/** Своя регистрация в кабинете судьи ✳ 21.12.2026. */
export const REFEREE_REGISTRATION_PATH = '/referee/registration';

export function RegistrationNotice() {
  const { user } = useSession();
  const { t } = useTranslation();
  const referee = (usePathname() ?? '').startsWith('/referee');
  const status = user?.registration;
  if (!status || status === 'confirmed') return null;
  return (
    <Link
      href={referee ? REFEREE_REGISTRATION_PATH : REGISTRATION_PATH}
      className="mx-3 mt-3 flex shrink-0 items-center gap-2.5 rounded-2xl bg-amber-400 px-4 py-2.5 text-[13.5px] font-semibold text-sky-950 no-underline hover:brightness-105"
      data-testid="registration-notice"
      data-status={status}
    >
      <ShieldAlert size={17} className="shrink-0" />
      <span className="min-w-0 flex-1">{t(status === 'changes' ? 'unconfirmed_changes' : 'unconfirmed')}</span>
      <ChevronRight size={17} className="shrink-0" />
    </Link>
  );
}
