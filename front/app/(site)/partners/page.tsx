import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { publishedPartners } from '@/server/site/partners';
import { PartnersView } from '@/views/landing/PartnersView';

/* «Партнёры» ✳ (03.12.2026, SITE.md). Данные — прямо из базы, только опубликованные, по категориям. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Партнёры — Федерация настольного тенниса Республики Казахстан' };

export default async function PartnersPage() {
  return <PartnersView groups={await publishedPartners(db())} />;
}
