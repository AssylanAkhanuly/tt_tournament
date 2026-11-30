'use client';

/* «Сведения» бригады турнира ✳ (24.11.2026): главный секретарь (flows/07) и
   заместитель главного судьи (flows/08) видят тот же обзор, что главный судья
   (решение владельца продукта: «вид — как у главного судьи»), только на
   чтение (`readOnly`): показатели, сетка, карта, даты, параметры, лучшие по
   рейтингу. Полосы полномочий нет ✳ (01.12.2026) — «Доступ к правке» во вкладке «Судьи». Отдельного списка работ (Э7.1) нет — расписание и
   ход турнира открываются вкладками. */

import { TournamentDashboard } from './TournamentDashboard';

export function BrigadeDesk({ id }: { id: string }) {
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="brigade-desk">
      <div className="min-h-0 flex-1">
        <TournamentDashboard id={id} readOnly />
      </div>
    </div>
  );
}
