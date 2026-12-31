import type { Metadata } from 'next';

import { CoachesView } from '@/views/landing/CoachesView';

/* Тренеры на сайте ✳ (31.12.2026, просьба федерации: «тренеров между спортсменами и рейтингом»; SITE.md «Тренеры»). */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Тренеры — Федерация настольного тенниса Республики Казахстан' };

export default function CoachesPage() {
  return <CoachesView />;
}
