'use client';

/* Тур Лиги у главного судьи тура ✳ (30.11.2026, LEAGUE.md «Протокол тура»):
   встречи тура, окно счёта и «Закрыть протокол» — та же страница «Встречи»,
   что у федерации (`useTourPage`), в оболочке кабинета судьи. Что можно —
   решает сервер: счёт — главному судье, пока тур не завершён; закрыть —
   когда сыграны все встречи. */

import { useRouter } from 'next/navigation';

import { useTourPage } from '@/widgets/league';

import { RefereeShell } from './RefereeShell';

const BACK = '/referee/league';

export function RefereeChiefTourView({ id }: { id: string }) {
  const router = useRouter();
  const page = useTourPage({ id, section: 'matches', base: BACK, view: 'list', sections: ['matches'] });
  return (
    <RefereeShell active="Лига" bleed home={BACK} title={page.title || ' '} back={{ label: 'Лига', onPress: () => router.push(BACK) }}>
      {page.body}
    </RefereeShell>
  );
}
