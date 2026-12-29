'use client';

/* Тур Лиги в кабинете судьи (LEAGUE.md «Счёт со стола», «Протокол тура») ✳ 30.12.2026: судье стола — «Мой стол», главному судье
   тура — счёт встреч и «Закрыть протокол»; остальное — смотреть. Та же страница, что у федерации (`useTourPage`); что можно,
   решает сервер. */

import { useSearchParams } from 'next/navigation';

import { useSession } from '@/entities/session';
import { useTourPage, type TourSection } from '@/widgets/league';

import { RefereeShell } from './RefereeShell';

const BASE = '/referee/league';

export function RefereeTourView({ id, section }: { id: string; section: TourSection }) {
  const { user } = useSession();
  const view = useSearchParams().get('view') === 'day' ? 'day' : 'list';
  const page = useTourPage({ id, section, base: BASE, view, sections: ['my-table', 'matches', 'schedule', 'tables'], judgeId: user?.id });
  return (
    <RefereeShell active="Календарь" bleed home={BASE} sections={page.sections} section={page.section} sub={page.sub}>
      {page.body}
    </RefereeShell>
  );
}
