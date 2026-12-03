import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { MIN_QUERY, siteSearch } from '@/server/site/search';
import { SearchView } from '@/views/landing/SearchView';

/* Поиск по сайту ✳ (03.12.2026, «ТЗ новый сайт» §7; SITE.md): `/search?q=`. Ищет на сервере прямо в базе. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Поиск — Федерация настольного тенниса Республики Казахстан', robots: { index: false } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : (raw ?? '')).trim().slice(0, 200);
  const tooShort = q.length > 0 && q.length < MIN_QUERY;
  return <SearchView q={q} groups={tooShort ? [] : await siteSearch(db(), q)} tooShort={tooShort} />;
}
