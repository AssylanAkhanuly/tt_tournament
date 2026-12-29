'use client';

/* Кабинет экономиста ✳ (08.12.2026; роль 2 по карте ролей `diagrams/flow-roles.d2`, ROLES.md §2, FEES.md). Платёж
   один — годовой взнос спортсмена (решение владельца продукта 09.12.2026: «только годовой взнос игроков»).
   `/economist` — «Спортсмены» (Э2.1 → карточка Э2.2 с тремя действиями; сумма и основание взноса — окном с плитки
   «Взнос», Э2.5), `/economist/journal` — «Журнал платежей». Год — в адресе (`?year=`). */

import { ScrollText, Trophy, UserRound } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { ROLE_ECONOMIST } from '@/entities/session';
import { AthleteFeesBoard, FeeJournal } from '@/widgets/fees';
import { ApplicationsBoard } from '@/widgets/league';
import { RoleShell, type RoleNavItem } from '@/views/workspace';

const NAV: RoleNavItem[] = [
  { label: 'Спортсмены', href: '/economist', icon: <UserRound size={16} /> },
  // Взносы команд ЕЛНТ ✳ 29.12.2026: тот же раздел, что у финансового менеджера Лиги.
  { label: 'Взносы лиги', href: '/economist/league', icon: <Trophy size={16} /> },
  { label: 'Журнал платежей', href: '/economist/journal', icon: <ScrollText size={16} /> },
];

const THIS_YEAR = new Date().getFullYear();
const YEARS = [THIS_YEAR + 1, THIS_YEAR, THIS_YEAR - 1, THIS_YEAR - 2];

function useQuery() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const year = Number(params.get('year')) || THIS_YEAR;
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    router.replace(`${path}${next.size ? '?' + next : ''}`);
  };
  return { year, set };
}

export function EconomistFeesView() {
  const { year, set } = useQuery();
  return (
    <RoleShell kind={ROLE_ECONOMIST} title="Экономист / бухгалтер" nav={NAV} active="Спортсмены" home="/economist" bleed>
      <AthleteFeesBoard year={year} years={YEARS} onYear={(y) => set({ year: String(y) })} />
    </RoleShell>
  );
}

export function EconomistLeagueView() {
  return (
    <RoleShell kind={ROLE_ECONOMIST} title="Экономист / бухгалтер" nav={NAV} active="Взносы лиги" home="/economist" bleed>
      <ApplicationsBoard kind="payments" />
    </RoleShell>
  );
}

export function EconomistJournalView() {
  return (
    <RoleShell kind={ROLE_ECONOMIST} title="Экономист / бухгалтер" nav={NAV} active="Журнал платежей" home="/economist" bleed>
      <FeeJournal />
    </RoleShell>
  );
}
