/* Главная страница сайта федерации ✳ (30.11.2026, решение владельца продукта: «корень — лендинг по ТЗ нового
   сайта»; ТЗ — docs/refs/tz-novyy-sayt-2026-11-29.docx, разбор и границы — SITE.md).

   ✳ 16.12.2026 (решение владельца продукта: «скопировать образец — всю главную», toulousefc.com) — вся главная по
   сайту «Тулузы», блок в блок: первый экран (`LandingHero`), ниже — новости, ближайший матч, другие турниры, сборные с
   игроками и рейтингом, видео, галерея, жёлтая полоса с соцсетями и партнёры (`LandingSections`). Тёмную страницу с
   узором, тонкую полосу, закреплённые партнёры и знак, плавающую навигацию и подвал кладёт рамка сайта (`SiteChrome`)
   — с 16.12.2026 одна на все страницы. Прежняя раскладка «Shot News» (10.12.2026) снята
   целиком. Цвета — голубой и золотой флага (палитра Tailwind), не брендбук. Разбор — SITE.md «Главная».

   ✳ 20.12.2026 первый экран — по образцу uww.org, «Новости» и «Соревнования» — по образцу ijf.org; остальные блоки —
   пока «Тулуза». */

import type { LandingBanner } from '@/server/site/banners';
import type { LandingData, LandingTournament } from '@/server/site/landing';
import type { PartnerGroup } from '@/server/site/partners';
import type { SiteSettings } from '@/server/site/settings';

import { hallPhoto } from './calendarParts';
import { LandingHero, type HeroSlide } from './LandingHero';
import { LandingEvents, LandingFollow, LandingGallery, LandingNews, LandingPartners, LandingTeams, LandingVideos } from './LandingSections';

/** Сколько видео в блоке. */
const VIDEOS = 8;
/** Слайды первого экрана после слайда федерации ✳ 20.12.2026: баннеры администратора; нет их — ближайший турнир и сборные.
 *  Новостей здесь нет: их обложки — афиши с текстом, заголовок поверх не читается, а сами новости — сразу ниже. */
function heroSlides(banners: LandingBanner[], next: LandingTournament | undefined): HeroSlide[] {
  if (banners.length) return banners.map((b) => ({ id: b.id, title: b.title, image: b.image ?? hallPhoto(b.id), href: b.linkUrl, label: b.linkLabel || 'Подробнее' }));
  return [
    ...(next ? [{ id: next.id, title: next.name, image: '/landing/hero/rally.webp', href: `/competitions/${next.id}`, label: 'О турнире', focus: '86%' }] : []),
    { id: 'teams', title: 'Сборные Казахстана', image: '/landing/hero/back.webp', href: '/teams', label: 'Составы', focus: '76%' },
  ];
}

export function LandingView({ data, banners, partners, settings }: { data: LandingData; banners: LandingBanner[]; partners: PartnerGroup[]; settings: SiteSettings }) {
  const { sport, media, news, nextMatch } = data;
  // Отменённый в блок не попадает ✳ 30.11.2026 — в календаре он остаётся с отметкой.
  const open = sport.upcoming.filter((t) => t.status !== 'cancelled');
  return (
    <div className="relative isolate text-white" data-testid="site-landing">
      <LandingHero slides={heroSlides(banners, open[0])} />
      <LandingNews news={news} />
      <LandingEvents list={open} match={nextMatch} />
      <LandingTeams teams={sport.teams} leaders={sport.leaders} />
      <LandingVideos videos={media.videos.slice(0, VIDEOS)} />
      <LandingGallery album={media.albums[0] ?? null} mosaic={media.mosaic} />
      <LandingFollow social={settings.social} />
      <LandingPartners groups={partners} />
    </div>
  );
}
