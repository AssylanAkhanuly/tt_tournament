import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { publishedLeaders } from '@/server/site/leaders';
import { FederationView } from '@/views/landing/FederationView';

/* «Руководство федерации» ✳ (03.12.2026, SITE.md). Данные — прямо из базы, только опубликованные карточки. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Руководство — Федерация настольного тенниса Республики Казахстан' };

export default async function FederationPage() {
  return <FederationView leaders={await publishedLeaders(db())} />;
}
