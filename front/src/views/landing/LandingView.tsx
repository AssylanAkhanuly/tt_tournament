'use client';

/* Главная страница сайта федерации ✳ (30.11.2026, решение владельца продукта: «корень — лендинг по ТЗ нового
   сайта»; ТЗ — docs/refs/tz-novyy-sayt-2026-11-29.docx, разбор и границы — SITE.md). Клиентский компонент: карусель,
   отсчёт и плеер живут в браузере; данные приходят с сервера готовыми.

   ✳ 04.12.2026 — раскладка по образцу владельца продукта «как можно ближе» (новостная главная USA TODAY): серая
   страница и белая колонка, в ней — полоса из четырёх новостей, тёмный первый экран шире колонки (полоса видов
   соревнований, крупный материал, «Календарь»), «Не пропустите» мозаикой с «Главным» справа, «Видео» с окном шире
   колонки и списком справа. Ниже — остальное по ТЗ сайта §4: ближайший турнир и результаты с лидерами рейтинга,
   сборные, галерея, партнёры, контакты. Шапку и подвал кладёт макет сайта (`app/(site)/layout.tsx`). */

import type { LandingData } from '@/server/site/landing';

import { FederationSections } from './FederationSections';
import { LandingHero } from './LandingHero';
import { GallerySection, VideosSection } from './MediaSections';
import { LandingNews, NewsStrip } from './NewsCards';
import { SportSections } from './SportSections';

/** Сколько новостей в каждом месте: первый экран (когда своих баннеров нет), полоса, мозаика, «Главное». */
const HERO = 3;
const STRIP = 4;
const TILES = 6;
const MORE = 6;

export function LandingView({ data }: { data: LandingData }) {
  const { sport, federation, media, news } = data;
  // Отменённый на место ближайшего не встаёт ✳ 30.11.2026 — в календаре он остаётся с отметкой.
  const featured = sport.upcoming.find((t) => t.status !== 'cancelled') ?? sport.recent[0] ?? null;
  const stories = federation.banners.length ? [] : news.slice(0, HERO);
  const s0 = stories.length;
  const strip = news.slice(s0, s0 + STRIP);
  const tiles = news.slice(s0 + STRIP, s0 + STRIP + TILES);
  const more = news.slice(s0 + STRIP + TILES, s0 + STRIP + TILES + MORE);
  return (
    <div className="bg-neutral-100 pb-12 text-neutral-900" data-testid="site-landing">
      <div className="mx-auto max-w-7xl md:px-6 md:pt-6 lg:px-10">
        <div className="divide-y divide-neutral-100 bg-white shadow-sm md:rounded-xl">
          <NewsStrip news={strip} />
          <LandingHero banners={federation.banners} stories={stories} events={sport.events} />
          <LandingNews tiles={tiles} more={more} />
          <VideosSection videos={media.videos} />
          <SportSections data={sport} featured={featured} />
          <GallerySection albums={media.albums} />
          <FederationSections data={federation} />
        </div>
      </div>
    </div>
  );
}
