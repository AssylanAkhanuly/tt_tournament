'use client';

/* Главная страница сайта федерации ✳ (30.11.2026, решение владельца продукта: «корень — лендинг по ТЗ нового
   сайта»; ТЗ — docs/refs/tz-novyy-sayt-2026-11-29.docx, разбор и границы — SITE.md). Клиентский компонент
   только потому, что берёт значок вида из `entities/tournament` (там же клиентские хуки); данные приходят с
   сервера готовыми, разметка всё равно рисуется на сервере.

   ✳ 03.12.2026 — порядок блоков по ТЗ сайта (§4 «Главная страница») и по нынешнему ttfrk.kz: баннер,
   новости, соревнования, сборная, рейтинг, медиа, партнёры, контакты. У каждой части свой файл: спорт —
   `SportSections`, медиа — `MediaSections`, федерация — `FederationSections`. Шапку и подвал кладёт макет
   сайта (`app/(site)/layout.tsx`). */

import type { LandingData } from '@/server/site/landing';

import { FederationSections } from './FederationSections';
import { LandingHero } from './LandingHero';
import { MediaSections } from './MediaSections';
import { LandingNews } from './NewsCards';
import { SportSections } from './SportSections';

export function LandingView({ data }: { data: LandingData }) {
  const { sport, federation, media, news } = data;
  // Отменённый в баннер не попадает ✳ 30.11.2026 — в списке он остаётся с отметкой.
  const featured = sport.upcoming.find((t) => t.status !== 'cancelled') ?? sport.recent[0] ?? null;
  return (
    <div className="bg-white text-neutral-900" data-testid="site-landing">
      <LandingHero banners={federation.banners} featured={featured} live={featured?.status === 'in_progress'} stats={sport.stats} />
      <LandingNews news={news} />
      <SportSections data={sport} />
      <MediaSections data={media} />
      <FederationSections data={federation} />
    </div>
  );
}
