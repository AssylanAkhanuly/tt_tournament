'use client';

/* Главная страница сайта федерации ✳ (30.11.2026, решение владельца продукта: «корень — лендинг по ТЗ нового
   сайта»; ТЗ — docs/refs/tz-novyy-sayt-2026-11-29.docx, разбор и границы — SITE.md). Клиентский компонент
   только потому, что берёт значок вида из `entities/tournament` (там же клиентские хуки); данные приходят с
   сервера готовыми, разметка всё равно рисуется на сервере. */

import type { LandingData } from '@/server/site/landing';

import { CompetitionsSection } from './CompetitionsSection';
import { LandingFooter } from './LandingFooter';
import { LandingHeader } from './LandingHeader';
import { LandingHero } from './LandingHero';
import { LandingNews } from './NewsCards';
import { PartnersBand } from './PartnersBand';
import { RatingLeaders } from './RatingLeaders';

export function LandingView({ data }: { data: LandingData }) {
  // Отменённый в баннер не попадает ✳ 30.11.2026 — в списке он остаётся с отметкой.
  const featured = data.upcoming.find((t) => t.status !== 'cancelled') ?? data.recent[0] ?? null;
  return (
    <div className="min-h-screen bg-white text-neutral-900" data-testid="site-landing">
      <LandingHeader />
      <main>
        <LandingHero featured={featured} live={featured?.status === 'in_progress'} stats={data.stats} />
        <LandingNews news={data.news} />
        <CompetitionsSection upcoming={data.upcoming} recent={data.recent} />
        <RatingLeaders men={data.leaders.men} women={data.leaders.women} />
        <PartnersBand />
      </main>
      <LandingFooter />
    </div>
  );
}
