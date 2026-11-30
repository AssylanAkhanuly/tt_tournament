'use client';

/* Полоса над «Сведениями» турнира: отметка «Отменён» слева (`before`) и кнопки справа (отмена и перенос ✳
   30.11.2026, `actions`). Сведений о публикации здесь нет ✳ (30.11.2026, решения владельца продукта:
   «публикация — в календаре, а не у каждого турнира», «убрать эти подробности» — версия и «Публикации»):
   публикуют и видят, что ждёт публикации, в календаре (`CalendarPublish`, цвет метки турнира).
   `data-state` — состояние публикации для проверок (`draft | changed | published`), на экране его нет. */

import { type ReactNode } from 'react';

import { awaitsPublication, type TournamentSummary } from '@/entities/tournament';

export function PublicationBar({ t, before, actions }: { t: TournamentSummary; onPublished?: () => void; before?: ReactNode; actions?: ReactNode }) {
  const state = !t.publication ? 'draft' : awaitsPublication(t) ? 'changed' : 'published';
  if (!before && !actions) return <span hidden data-testid="publication-bar" data-state={state} />;
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="publication-bar" data-state={state}>
      {before}
      <span className="ml-auto flex gap-2">{actions}</span>
    </div>
  );
}
