/* Главная страница сайта федерации ✳ (30.11.2026, решение владельца продукта: «корень — лендинг по ТЗ нового
   сайта»; ТЗ — docs/refs/tz-novyy-sayt-2026-11-29.docx, разбор и границы — SITE.md).

   ✳ 16.12.2026 (решение владельца продукта: «скопировать образец — всю главную», toulousefc.com) — вся главная по
   сайту «Тулузы», блок в блок: первый экран (`LandingHero`), ниже — новости, ближайший матч, другие турниры, сборные с
   игроками и рейтингом, видео, галерея, жёлтая полоса с соцсетями и партнёры (`LandingSections`). Тёмную страницу с
   узором, тонкую полосу, закреплённые партнёры и знак, плавающую навигацию и подвал кладёт рамка сайта (`SiteChrome`)
   — с 16.12.2026 одна на все страницы. Прежняя раскладка «Shot News» (10.12.2026) снята
   целиком. Цвета — голубой и золотой флага (палитра Tailwind), не брендбук. Разбор — SITE.md «Главная». */

import type { LandingData } from '@/server/site/landing';
import type { PartnerGroup } from '@/server/site/partners';
import type { SiteSettings } from '@/server/site/settings';

import { LandingHero } from './LandingHero';
import { LandingFollow, LandingGallery, LandingNews, LandingNextMatch, LandingPartners, LandingTeams, LandingUpcoming, LandingVideos } from './LandingSections';

/** Сколько в блоках: новостей в карусели, турниров в «Других», видео. */
const NEWS = 12;
const OTHER = 2;
const VIDEOS = 8;

export function LandingView({ data, partners, settings }: { data: LandingData; partners: PartnerGroup[]; settings: SiteSettings }) {
  const { sport, media, news, nextMatch } = data;
  // Отменённый на место ближайшего не встаёт ✳ 30.11.2026 — в календаре он остаётся с отметкой.
  const open = sport.upcoming.filter((t) => t.status !== 'cancelled');
  const featured = open[0] ?? null;
  // «Другие турниры»: следующие после ближайшего (если ближайший показан матчем — с него самого).
  const others = (nextMatch ? open.filter((t) => t.id !== nextMatch.tournamentId) : open.slice(1)).slice(0, OTHER);
  return (
    <div className="relative isolate text-white" data-testid="site-landing">
      <LandingHero />
      <LandingNews news={news.slice(0, NEWS)} />
      <LandingNextMatch match={nextMatch} tournament={featured} />
      <LandingUpcoming list={others} />
      <LandingTeams teams={sport.teams} leaders={sport.leaders} />
      <LandingVideos videos={media.videos.slice(0, VIDEOS)} />
      <LandingGallery album={media.albums[0] ?? null} mosaic={media.mosaic} />
      <LandingFollow social={settings.social} />
      <LandingPartners groups={partners} />
    </div>
  );
}
