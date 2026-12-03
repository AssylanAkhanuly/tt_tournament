import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { nationalTeams, TEAM_KEYS, type TeamKey } from '@/server/site/teams';
import { TeamsView } from '@/views/landing/TeamsView';

/* Сборные на сайте ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные»). Публичны только поля,
   названные ТЗ сайта; подтверждение федерации на публикацию состава — открытый вопрос (SITE.md). */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Сборные — Федерация настольного тенниса Республики Казахстан' };

export default async function TeamsPage({ searchParams }: { searchParams: Promise<{ team?: string }> }) {
  const key = ((await searchParams).team ?? 'adult') as TeamKey;
  const teams = await nationalTeams(db());
  const team = teams.find((t) => t.key === (TEAM_KEYS.includes(key) ? key : 'adult'))!;
  return <TeamsView team={team} />;
}
