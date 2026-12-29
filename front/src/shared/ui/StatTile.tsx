/* Счётчик сводки ✳ (30.11.2026): подпись и крупное число — обзор менеджеров (Э3.1), судьи региона (Э15.1),
   организация руководителя клуба (Э23.1). Ряд счётчиков — `StatTiles`: две колонки на телефоне, четыре шире. */

import type { ReactNode } from 'react';

export function StatTile({ label, value, testId }: { label: string; value: ReactNode; testId?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-neutral-200 bg-white px-4 py-3" data-testid={testId}>
      <span className="truncate text-[0.75rem] text-neutral-500">{label}</span>
      <span className="text-[1.75rem] leading-none font-semibold text-neutral-900 tabular-nums">{value}</span>
    </div>
  );
}

export function StatTiles({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
}

/** Панель сводки: заголовок и содержимое (список, таблица). */
export function Panel({ title, badge, actions, children, testId }: { title: string; badge?: ReactNode; actions?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-neutral-200 bg-white" data-testid={testId}>
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="m-0 text-[0.875rem] font-semibold">{title}</h2>
          {badge}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
