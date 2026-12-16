'use client';

/* Главная страница сайта федерации ✳ (30.11.2026, решение владельца продукта: «корень — лендинг по ТЗ нового
   сайта»; ТЗ — docs/refs/tz-novyy-sayt-2026-11-29.docx, разбор и границы — SITE.md). Клиентский компонент: вкладки
   рейтинга живут в браузере; данные приходят с сервера готовыми.

   ✳ 10.12.2026 (решение владельца продукта: «шаблон — на 100 %, даже если часть содержимого уйдёт») — раскладка
   образца «Shot News — Sport News Web Design» (dribbble.com/shots/24020923) блок в блок; под шапкой — полоса ближайших
   матчей (`MatchStrip`, ✳ 10.12.2026, образец — строка счёта «Sport88»); первый экран —
   крупная новость и три строками (`NewsLead`); «В центре внимания»; «Соревнования» (на месте «Latest news» образца —
   ближайший турнир крупно и три строками); «Ближайший матч»; «Видео» и
   «Рейтинг» рядом; «Галерея»; ✳ 11.12.2026 «Партнёры» бегущей строкой (`PartnersRun`, как у лендинга Astana 2027). Белая страница, колонка образца 1320 px. Чего в образце нет, с главной снято: баннеры
   администратора, полоса видов соревнований и «Календарь», «Последние результаты», международные, сборные,
   партнёры, контакты (у каждого — свой раздел сайта). Список и причины — SITE.md «Главная по образцу Shot News».
   Шапку и подвал кладёт макет сайта (`app/(site)/layout.tsx`).

   ✳ 16.12.2026 (просьба владельца продукта: «первый экран — снимки игроков, сейчас скучно») — над полосой матчей
   первый экран с игроками сборной (`PlayerHero`, тот же день — образец «Athletic Website Design for Sports Clubs»,
   dribbble.com/shots/27602704). Цвета главной — не брендбук: `landing-palette` во входе Tailwind. */

import type { LandingData } from '@/server/site/landing';
import type { PartnerGroup } from '@/server/site/partners';

import { NewsLead } from './NewsLead';
import { PlayerHero } from './PlayerHero';
import { PartnersRun } from './PartnersRun';
import { MatchStrip } from './MatchStrip';
import { GalleryCards, NextMatch, Tournaments, TrendingNews, VideosAndRating } from './ShotSections';

/** Сколько в каждом блоке образца: новостей в первом экране и «В центре внимания», турниров в «Соревнованиях». */
const LEAD = 4;
const TRENDING = 4;
const TOURNAMENTS = 4;
const VIDEOS = 4;
const ALBUMS = 4;

export function LandingView({ data, partners }: { data: LandingData; partners: PartnerGroup[] }) {
  const { sport, media, news, matches, nextMatch } = data;
  // Отменённый на место ближайшего не встаёт ✳ 30.11.2026 — в календаре он остаётся с отметкой.
  const featured = sport.upcoming.find((t) => t.status !== 'cancelled') ?? null;
  const trending = news.slice(LEAD, LEAD + TRENDING);
  // «Соревнования»: ближайшие по дате начала, не хватает — последние завершённые.
  const tournaments = [...sport.upcoming, ...sport.recent].slice(0, TOURNAMENTS);
  return (
    <div className="landing-palette bg-white text-neutral-900" data-testid="site-landing">
      <PlayerHero />
      <MatchStrip matches={matches} />
      <NewsLead news={news.slice(0, LEAD)} />
      <TrendingNews news={trending} />
      <Tournaments list={tournaments} />
      <NextMatch match={nextMatch} tournament={featured} />
      <VideosAndRating videos={media.videos.slice(0, VIDEOS)} leaders={sport.leaders} />
      <GalleryCards albums={media.albums.slice(0, ALBUMS)} />
      <PartnersRun groups={partners} />
    </div>
  );
}
