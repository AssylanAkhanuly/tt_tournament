'use client';

/* Главная страница сайта федерации ✳ (30.11.2026, решение владельца продукта: «корень — лендинг по ТЗ нового
   сайта»; ТЗ — docs/refs/tz-novyy-sayt-2026-11-29.docx, разбор и границы — SITE.md). Клиентский компонент: карусель,
   отсчёт, вкладки рейтинга и плеер живут в браузере; данные приходят с сервера готовыми.

   ✳ 04.12.2026 — раскладка по трём образцам владельца продукта (новостная главная и страница клуба): первый экран —
   баннеры (нет — последние новости) и тёмная колонка «Календарь»; новости плитками и списком; ближайший турнир с
   отсчётом, последние результаты и лидеры рейтинга рядом; сборные; галерея; видео; партнёры; контакты. Состав блоков —
   прежний, по ТЗ сайта §4. У каждой части свой файл: спорт — `SportSections`, медиа — `MediaSections`, федерация —
   `FederationSections`. Шапку и подвал кладёт макет сайта (`app/(site)/layout.tsx`). */

import type { LandingData } from '@/server/site/landing';

import { FederationSections } from './FederationSections';
import { LandingHero } from './LandingHero';
import { MediaSections } from './MediaSections';
import { LandingNews } from './NewsCards';
import { SportSections } from './SportSections';

/** Новостей в первом экране, когда своих баннеров нет. */
const HERO_STORIES = 3;

export function LandingView({ data }: { data: LandingData }) {
  const { sport, federation, media, news } = data;
  // Отменённый на место ближайшего не встаёт ✳ 30.11.2026 — в календаре он остаётся с отметкой.
  const featured = sport.upcoming.find((t) => t.status !== 'cancelled') ?? sport.recent[0] ?? null;
  const stories = federation.banners.length ? [] : news.slice(0, HERO_STORIES);
  return (
    <div className="bg-white text-neutral-900" data-testid="site-landing">
      <LandingHero banners={federation.banners} stories={stories} events={sport.events} />
      <LandingNews news={news.slice(stories.length)} />
      <SportSections data={sport} featured={featured} />
      <MediaSections data={media} />
      <FederationSections data={federation} />
    </div>
  );
}
