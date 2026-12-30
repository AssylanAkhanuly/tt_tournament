'use client';

/* Экран разряда с выбором разряда ✳ (30.12.2026, решение владельца продукта): на компьютере — в левом верхнем углу страницы,
   вровень с вкладками; на телефоне и у кабинета без вкладок (`inline`: врач) — строкой над содержимым, `--page-top` (место под
   шапку кабинета) достаётся ей. `shared` — раздел один на весь турнир (судьи): разряда у него нет. */

import type { ReactNode } from 'react';

import { EventSwitch, type TournamentSummary } from '@/entities/tournament';
import { useNarrow } from '@/shared/kit/app';
import { PageCorner } from '@/widgets/app-shell';

export function WithEvents({ t, shared = false, inline = false, children }: { t: Pick<TournamentSummary, 'id' | 'events'> | null | undefined; shared?: boolean; inline?: boolean; children: ReactNode }) {
  const narrow = useNarrow();
  if (!t || shared || t.events.length < 2) return children;
  if (!narrow && !inline)
    return (
      <>
        {children}
        <PageCorner side="left">
          <EventSwitch t={t} />
        </PageCorner>
      </>
    );
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 px-4 pt-3 pb-2">
        <EventSwitch t={t} />
      </div>
      <div className="min-h-0 flex-1 [--page-top:0px]">{children}</div>
    </div>
  );
}
