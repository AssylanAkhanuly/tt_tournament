'use client';

/* Вариант 1 ✳ 20.12.2026 — раскладка образца владельца продукта (dribbble.com/shots/27822301, «Tennis Sports Club Landing
   Page»): снимок первого экрана в рамке с «язычком» под знак, строка «снимок — текст — снимок», белая панель, плитки, две крупные карточки, ряд людей, подвал карточкой. Содержание и
   снимки — наши, цвета — брендбука (стр. 9–11) вместо цветов образца: коралловый, бирюзовый, тёмно-синий. */

import Link from 'next/link';
import { hallPhoto } from '@/shared/lib/hallPhoto';
import type { LandingBanner } from '@/server/site/banners';

import { newsDate } from '../format';
import { VideoTile } from '../GalleryClient';
import { Head } from './courtKit';
import { HEAD_LINK, INNER } from './courtStyles';
import { Cover } from './Cover';
import { CourtHeader } from './CourtHeader';
import { Events, Rating, Team } from './CourtSport';
import { Footer } from './Footer';
import { Gallery } from './Gallery';
import { HeroSlides, type Slide } from './HeroSlides';
import { LiveScores } from './LiveScores';
import { coverOf, days, IMG, type DesignProps } from './parts';
import { PagePartners } from './PagePartners';
import { THEMES, themeStyle } from './themes';

/* eslint-disable @next/next/no-img-element -- снимки из public и хранилища */

/** Слайды первого экрана: федерация, затем баннеры администратора; нет их — ближайший турнир, сборная и рейтинг. */
function heroSlides(banners: LandingBanner[], next: DesignProps['data']['sport']['upcoming'][number] | undefined): Slide[] {
  const first: Slide = { id: 'federation', title: 'Федерация настольного тенниса Республики Казахстан', image: `${IMG}/court.webp`, at: 'object-[52%_50%] md:object-[70%_100%]', href: '/federation', label: 'О федерации' };
  if (banners.length) return [first, ...banners.map((b) => ({ id: b.id, title: b.title, note: b.description || undefined, image: b.image ?? hallPhoto(b.id), video: b.video ?? undefined, href: b.linkUrl || undefined, label: b.linkLabel || undefined }))];
  return [
    first,
    ...(next ? [{ id: 'next', title: next.name, note: [days(next.startsOn, next.endsOn), next.city].filter(Boolean).join(' · '), image: '/landing/hero/slide-hall.webp', at: 'object-[40%_50%] md:object-[50%_60%]', href: `/competitions/${next.id}`, label: 'О турнире' }] : []),
    { id: 'teams', title: 'Сборные Казахстана', image: '/landing/hero/slide-team.webp', at: 'object-[62%_50%] md:object-[50%_6%]', href: '/teams', label: 'Составы' },
    { id: 'rating', title: 'Национальный рейтинг', image: '/landing/hero/slide-rating.webp', at: 'object-[64%_50%] md:object-[50%_10%]', href: '/rating', label: 'Смотреть рейтинг' },
  ];
}

/** Новости ✳ 20.12.2026 (просьба владельца продукта: «переделай»): главная — крупной карточкой цвета палитры, под ней
 *  четыре карточки со снимками. Каждая сразу ведёт на новость; текста поверх снимков нет — обложки часто афиши. */
const MORE_NEWS = 4;
const RING = 'outline-offset-4 outline-(--pv-accent) focus-visible:outline-2';

function News({ news }: { news: DesignProps['data']['news'] }) {
  if (!news.length) return null;
  const [lead, ...rest] = news;
  return (
    <section className={`${INNER} pt-14 md:pt-24`} data-testid="preview-news">
      <Head title="Новости"><Link href="/news" className={HEAD_LINK}>Все новости</Link></Head>
      <Link href={`/news/${lead.slug}`} className={`${RING} group flex flex-col overflow-hidden rounded-[28px] bg-(--pv-accent) text-(--pv-on) md:flex-row`} data-testid="preview-lead">
        <Cover src={coverOf(lead.slug, lead.cover)} eager className="aspect-square md:w-[44%] lg:w-[32.5rem]" />
        <span className="flex min-w-0 flex-1 flex-col gap-5 p-6 md:p-8 lg:p-12">
          <span className="text-[15px]">{newsDate(lead.publishedOn)}</span>
          <span className="line-clamp-5 pb-1.5 text-[30px] leading-[1.07] font-medium tracking-[-0.045em] text-balance lg:text-[46px] xl:text-[52px]" data-testid="preview-news-title">{lead.title}</span>
          {lead.lead && <span className="line-clamp-3 max-w-[36rem] text-[16px] leading-[1.5] opacity-90 md:max-lg:hidden lg:text-[17px]">{lead.lead}</span>}
          <span className="mt-auto inline-flex h-12 w-fit items-center gap-4 rounded-full bg-white px-6 text-[15px] font-medium text-sky-950">Читать</span>
        </span>
      </Link>
      <div className="mt-5 grid gap-5 sm:mt-8 sm:grid-cols-2 sm:gap-x-4 sm:gap-y-8 lg:grid-cols-4">
        {rest.slice(0, MORE_NEWS).map((n) => (
          <Link key={n.slug} href={`/news/${n.slug}`} className={`${RING} group flex items-center gap-4 rounded-[20px] text-sky-950 sm:flex-col sm:items-stretch`} data-testid="preview-news-card">
            <Cover src={coverOf(n.slug, n.cover)} className="aspect-[4/3] w-36 rounded-[16px] sm:w-full sm:rounded-[20px]" />
            <span className="flex min-w-0 flex-col gap-1.5"><span className="text-[14px] text-neutral-700">{newsDate(n.publishedOn)}</span><span className="line-clamp-3 text-[17px] leading-[1.28] font-medium tracking-[-0.02em] decoration-1 underline-offset-4 group-hover:underline sm:text-[19px]">{n.title}</span></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

const VIDEOS = 3;

/** Последние видео и трансляции канала (структура сайта федерации от 19.12.2026: «последние видео с трансляции»). */
function Videos({ videos }: { videos: DesignProps['data']['media']['videos'] }) {
  if (!videos.length) return null;
  return (
    <section className={`${INNER} pt-16 md:pt-28`} data-testid="site-videos">
      <Head title="Видео"><Link href="/videos" className={HEAD_LINK}>Все видео</Link></Head>
      <ul className="m-0 grid list-none gap-x-4 gap-y-9 p-0 sm:grid-cols-2 lg:grid-cols-3">{videos.slice(0, VIDEOS).map((v) => <VideoTile key={v.id} video={v} />)}</ul>
    </section>
  );
}

/** Блоки главной: рамку (шапку, подвал, фон) кладёт `SiteChrome`. */
export function CourtHome({ today, banners, ...props }: DesignProps & { today: string; banners: LandingBanner[] }) {
  // Отменённый в блок не попадает — в календаре он остаётся с отметкой.
  const open = props.data.sport.upcoming.filter((t) => t.status !== 'cancelled');
  return (
    <div data-testid="site-landing">
      <HeroSlides slides={heroSlides(banners, open[0])} />
      <News news={props.data.news} />
      <Events list={open} today={today} />
      <LiveScores matches={props.data.matches} />
      <Videos videos={props.data.media.videos} />
      <Gallery {...props} />
      <Rating {...props} />
      <Team {...props} />
    </div>
  );
}

/** Та же главная с выбором цветов — только страница просмотра `/preview/1`. */
export function CourtDesign({ color, ...props }: DesignProps & { color: number; today: string; banners: LandingBanner[] }) {
  const theme = THEMES[color - 1] ?? THEMES[0];
  return (
    <div className="site-palette min-h-screen overflow-x-clip bg-(--pv-page) py-2 text-sky-950 md:py-3" style={themeStyle(theme)} data-testid="preview-court">
      <nav aria-label="Цвета" className="fixed top-1/2 left-2 z-50 flex -translate-y-1/2 flex-col gap-1 rounded-full bg-white p-1.5 shadow-[0_14px_40px_-12px_color-mix(in_srgb,var(--color-sky-950)_60%,transparent)]" data-testid="preview-colors">
        {THEMES.map((x, i) => (
          <Link key={i} href={`?c=${i + 1}`} scroll={false} replace aria-label={`Цвета ${i + 1}`} aria-current={x === theme ? 'true' : undefined} className="flex size-9 items-center justify-center rounded-full text-[14px] font-semibold aria-[current=true]:bg-sky-950 aria-[current=true]:text-white">{i + 1}</Link>
        ))}
      </nav>
      <div className="mx-auto w-full max-w-[1440px] px-2 md:px-3">
        <CourtHeader />
        <CourtHome {...props} />
        <PagePartners partners={props.partners} />
        <Footer settings={props.settings} />
      </div>
    </div>
  );
}
