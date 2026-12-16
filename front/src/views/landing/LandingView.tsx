/* Главная страница сайта федерации ✳ (30.11.2026, решение владельца продукта: «корень — лендинг по ТЗ нового
   сайта»; ТЗ — docs/refs/tz-novyy-sayt-2026-11-29.docx, разбор и границы — SITE.md).

   ✳ 16.12.2026 (решение владельца продукта: «скопировать образец — всю главную», toulousefc.com) — вся главная по
   сайту «Тулузы», блок в блок: тёмная страница с узором, первый экран (`LandingHero`), закреплённые сверху партнёры,
   знак и вход (`LandingTopBar`), плавающая навигация снизу (`LandingDock`), ниже — новости, ближайший матч, другие
   турниры, сборные с игроками и рейтингом, видео, галерея, жёлтая полоса с соцсетями, партнёры и подвал
   (`LandingSections`). Обычных шапки и подвала сайта на главной нет. Прежняя раскладка «Shot News» (10.12.2026) снята
   целиком. Цвета — голубой и золотой флага (палитра Tailwind), не брендбук. Разбор — SITE.md «Главная». */

import type { LandingData } from '@/server/site/landing';
import type { PartnerGroup } from '@/server/site/partners';
import type { SiteSettings } from '@/server/site/settings';

import { LandingDock } from './LandingDock';
import { LandingHero } from './LandingHero';
import { LandingFollow, LandingFooter, LandingGallery, LandingNews, LandingNextMatch, LandingPartners, LandingTeams, LandingUpcoming, LandingVideos } from './LandingSections';
import { LandingTopBar } from './LandingTopBar';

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
    <div className="relative isolate overflow-x-clip bg-sky-950 text-white" data-testid="site-landing">
      {/* Узор страницы, как у образца: полосы по краям и светлые клинья. */}
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[repeating-linear-gradient(90deg,color-mix(in_srgb,var(--color-white)_4%,transparent)_0_2px,transparent_2px_16px)] [mask-image:linear-gradient(to_right,black,transparent_22%,transparent_78%,black)]" aria-hidden />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[conic-gradient(from_210deg_at_30%_120%,transparent_0deg,color-mix(in_srgb,var(--color-white)_4%,transparent)_25deg,transparent_50deg,transparent_100deg,color-mix(in_srgb,var(--color-white)_3%,transparent)_130deg,transparent_160deg)]" aria-hidden />
      <LandingTopBar partners={partners} />
      <LandingHero />
      <LandingNews news={news.slice(0, NEWS)} />
      <LandingNextMatch match={nextMatch} tournament={featured} />
      <LandingUpcoming list={others} />
      <LandingTeams teams={sport.teams} leaders={sport.leaders} />
      <LandingVideos videos={media.videos.slice(0, VIDEOS)} />
      <LandingGallery album={media.albums[0] ?? null} />
      <LandingFollow social={settings.social} />
      <LandingPartners groups={partners} />
      <LandingFooter />
      <LandingDock next={featured} />
    </div>
  );
}
