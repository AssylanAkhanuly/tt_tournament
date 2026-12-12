'use client';

import { useEffect } from 'react';

/* Отметка «новость прочитана» ✳ (12.12.2026, просьба владельца продукта: число читателей в редакторе; SITE.md
   «Новости»). Один раз на браузер: адреса открытых новостей лежат в нём самом, на сервер уходит только адрес новости.
   Роботы без скриптов не считаются. */

const KEY = 'fnt.news-read';
/** Сколько последних новостей помнить. */
const KEEP = 300;

export function NewsReader({ slug }: { slug: string }) {
  useEffect(() => {
    try {
      const read = JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[];
      if (read.includes(slug)) return;
      localStorage.setItem(KEY, JSON.stringify([...read, slug].slice(-KEEP)));
    } catch {
      // Хранилище закрыто (приватное окно) — отличить повтор нечем, не считаем.
      return;
    }
    void fetch('/api/site/news/readers/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug }), keepalive: true }).catch(() => undefined);
  }, [slug]);
  return null;
}
