import type { Metadata } from 'next';

import { teamPage } from '@/views/landing/TeamsView';

/* Сборные на сайте ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные»). Публичны только поля,
   названные ТЗ сайта; подтверждение федерации на публикацию состава — открытый вопрос (SITE.md).
   ✳ 24.12.2026 — раздел «Спортсмены» по структуре сайта федерации: здесь национальная команда, пара- и сурдо-
   национальная — `/teams/para`, `/teams/deaf` (`[division]/page.tsx`); возраст — `?team=`. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Национальная команда — Федерация настольного тенниса Республики Казахстан' };

export default async function TeamsPage({ searchParams }: { searchParams: Promise<{ team?: string; q?: string }> }) {
  return teamPage('main', await searchParams);
}
