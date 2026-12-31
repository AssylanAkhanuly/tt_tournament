'use client';

import { useEffect, useState } from 'react';

import type { NewsCard } from '@/server/site/news';
import { useSiteLang } from '@/shared/i18n/Site';

/** Первая порция на языке сайта: сервер рисует русскую, казахскую лента берёт сама (`lang=kz`), русская стоит, пока та не пришла. */
export function useNewsOf(ru: { items: NewsCard[]; count: number }, q = ''): { items: NewsCard[]; count: number; lang: string } {
  const lang = useSiteLang() === 'kk' ? 'kz' : 'ru';
  const [kz, setKz] = useState<{ items: NewsCard[]; count: number } | null>(null);
  useEffect(() => {
    if (lang !== 'kz') return;
    let on = true;
    const p = new URLSearchParams({ page: '1', lang });
    if (q) p.set('q', q);
    void fetch(`/api/site/news/feed/?${p}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ count: number; results: NewsCard[] }>) : null))
      .then((b) => on && b && setKz({ items: b.results, count: b.count }))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [lang, q]);
  return lang === 'kz' && kz ? { ...kz, lang } : { items: ru.items, count: ru.count, lang: 'ru' };
}
