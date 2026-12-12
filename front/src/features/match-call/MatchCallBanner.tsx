'use client';

/* Вызов на стол на странице турнира спортсмена ✳ (09.12.2026; flows/06 Э6.6, flows/14 Э14.5): «Вас вызвали на стол N».
   Счёт спортсмен не вносит — даже у пары «без судьи» его вносит главный судья (решение владельца продукта 09.12.2026).
   Берёт свой матч этого турнира из «Моего матча» (`useMyMatches`, опрос 15 с) — вызов появляется сам, без перезагрузки.
   Нет вызова — ничего не рисует. */

import { Megaphone } from 'lucide-react';

import { useMyMatches } from '@/entities/tournament';

export function MatchCallBanner({ tournamentId }: { tournamentId: string }) {
  const d = useMyMatches().data;
  const m = [d?.current, d?.next].find((x) => x && x.tournament.id === tournamentId && x.calledAt && x.status !== 'finished') ?? null;
  if (!m) return null;
  return (
    <section className="flex items-center gap-3 rounded-[18px] bg-amber-50 px-4 py-3 text-amber-900" data-testid="player-called">
      <Megaphone size={20} className="shrink-0" />
      <span className="text-[15px] font-semibold">Вас вызвали на стол {m.table}</span>
    </section>
  );
}
