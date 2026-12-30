/* Кабинет спортсмена: раздел турнира ✳ (31.12.2026) — информация, расписание, результаты, сетка, участники. */

import { notFound } from 'next/navigation';

import { PlayerTournamentPartView } from '@/views/national';

const PARTS = ['info', 'schedule', 'results', 'bracket', 'players'] as const;

export default async function Page({ params }: { params: Promise<{ id: string; part: string }> }) {
  const { id, part } = await params;
  const known = PARTS.find((p) => p === part);
  if (!known) notFound();
  return <PlayerTournamentPartView id={id} part={known} />;
}
