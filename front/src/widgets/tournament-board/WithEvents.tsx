'use client';

/* Экран разряда с выбором разряда ✳ (30.12.2026, решение владельца продукта): на компьютере — в левом верхнем углу страницы,
   вровень с вкладками; на телефоне и у кабинета без вкладок (`inline`: врач) — строкой над содержимым, `--page-top` (место под
   шапку кабинета) достаётся ей. `shared` — раздел один на весь турнир (судьи): разряда у него нет.
   `onEdited` — смотрящий правит разряды ✳ (30.12.2026, просьба владельца продукта): выбор виден и при одном, в нём «Добавить разряд». */

import { FLOAT_BAR } from '@/shared/ui/useUnderHeader';
import { useState, type ReactNode } from 'react';

import { EventSwitch, type TournamentSummary } from '@/entities/tournament';
import { EventsDialog } from '@/features/tournament-create';
import { useNarrow } from '@/shared/kit/app';
import { PageCorner } from '@/widgets/app-shell';

export function WithEvents({ t, shared = false, inline = false, onEdited, children }: { t: Pick<TournamentSummary, 'id' | 'events'> | null | undefined; shared?: boolean; inline?: boolean; onEdited?: () => void; children: ReactNode }) {
  const narrow = useNarrow();
  const [editing, setEditing] = useState(false);
  if (!t || shared || (t.events.length < 2 && !onEdited)) return children;
  const change = onEdited && (() => setEditing(true));
  const dialog = onEdited && <EventsDialog t={t} isOpen={editing} onOpenChange={setEditing} onSaved={onEdited} />;
  if (!narrow && !inline)
    return (
      <>
        {children}
        <PageCorner side="left">
          <EventSwitch t={t} onAdd={change} />
        </PageCorner>
        {dialog}
      </>
    );
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div data-float className={'flex shrink-0 px-4 pt-3 pb-2 ' + FLOAT_BAR}>
        <EventSwitch t={t} onAdd={change} />
        {dialog}
      </div>
      <div className="flex min-h-0 flex-1 flex-col [--page-top:0px]">{children}</div>
    </div>
  );
}
