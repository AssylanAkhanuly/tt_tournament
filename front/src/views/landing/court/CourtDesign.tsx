'use client';

/* Вариант 1 ✳ 20.12.2026 — раскладка образца владельца продукта (dribbble.com/shots/27822301, «Tennis Sports Club Landing
   Page»): снимок первого экрана в рамке с «язычком» под знак, строка «снимок — текст — снимок», белая панель, плитки, две крупные карточки, ряд людей, подвал карточкой. Содержание и
   снимки — наши, цвета — брендбука (стр. 9–11) вместо цветов образца: коралловый, бирюзовый, тёмно-синий. */

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import type { LandingBanner } from '@/server/site/banners';

import { hallPhoto } from '../calendarParts';
import { newsDate } from '../format';
import { SOCIAL_LABEL, SocialIcon, socialsOf } from '../social';
import { FILL, Head, HEAD_LINK, INNER } from './courtKit';
import { CourtHeader, NAV } from './CourtHeader';
import { Events, Rating, Team } from './CourtSport';
import { Gallery } from './Gallery';
import { HeroSlides, type Slide } from './HeroSlides';
import { coverOf, days, IMG, LOGO, PartnerRow, type DesignProps } from './parts';
import { THEMES, themeStyle } from './themes';

/* eslint-disable @next/next/no-img-element -- снимки из public и хранилища */

/** Слайды первого экрана: федерация, затем баннеры администратора; нет их — ближайший турнир, сборная и рейтинг. */
function heroSlides(banners: LandingBanner[], next: DesignProps['data']['sport']['upcoming'][number] | undefined): Slide[] {
  const first: Slide = { id: 'federation', title: 'Федерация настольного тенниса Республики Казахстан', image: `${IMG}/court.webp`, at: 'object-[52%_50%] md:object-[70%_100%]', href: '/federation', label: 'О федерации' };
  if (banners.length) return [first, ...banners.map((b) => ({ id: b.id, title: b.title, note: b.description || undefined, image: b.image ?? hallPhoto(b.id), href: b.linkUrl || undefined, label: b.linkLabel || undefined }))];
  return [
    first,
    ...(next ? [{ id: 'next', title: next.name, note: [days(next.startsOn, next.endsOn), next.city].filter(Boolean).join(' · '), image: '/landing/hero/slide-hall.webp', at: 'object-[40%_50%] md:object-[50%_60%]', href: `/competitions/${next.id}`, label: 'О турнире' }] : []),
    { id: 'teams', title: 'Сборные Казахстана', image: '/landing/hero/slide-team.webp', at: 'object-[62%_50%] md:object-[50%_6%]', href: '/teams', label: 'Составы' },
    { id: 'rating', title: 'Национальный рейтинг', image: '/landing/hero/slide-rating.webp', at: 'object-[64%_50%] md:object-[50%_10%]', href: '/rating', label: 'Смотреть рейтинг' },
  ];
}

/** Уже этого снимок — афиша: в кадре он целиком, на своей же размытой подложке. Шире — фото, заполняет кадр. */
const POSTER = 0.85;

/** Обложка новости любой формы: у федерации это и квадратные, и высокие афиши, и фото. */
function Cover({ src, className, eager = false }: { src: string; className: string; eager?: boolean }) {
  const img = useRef<HTMLImageElement>(null);
  const [poster, setPoster] = useState(false);
  const measure = () => {
    const i = img.current;
    if (i?.naturalWidth) setPoster(i.naturalWidth / i.naturalHeight < POSTER);
  };
  // Снимок мог загрузиться раньше, чем страница ожила, — тогда `onLoad` уже не придёт.
  useEffect(() => {
    const id = window.setTimeout(measure, 0);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <span className={`relative isolate block shrink-0 overflow-hidden bg-sky-950 ${className}`}>
      {poster && <img src={src} alt="" className={`${FILL} -z-10 scale-125 opacity-70 blur-2xl`} />}
      <img ref={img} src={src} alt="" loading={eager ? undefined : 'lazy'} onLoad={measure} className={`absolute inset-0 size-full transition-transform duration-500 group-hover:scale-[1.03] ${poster ? 'object-contain' : 'object-cover object-[50%_20%]'}`} />
    </span>
  );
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

const MARK = 'rounded-full bg-(--pv-mark) px-3 text-(--pv-on-mark)';
const FOOT_TITLE = 'mb-2 text-[18px] font-medium text-sky-950';
const ABOUT = [['/federation', 'Руководство'], ['/news', 'Новости'], ['/documents', 'Документы'], ['/partners', 'Партнёры']];

function Footer({ settings }: DesignProps) {
  const links = socialsOf(settings.social);
  const { address, phones, email } = settings.contacts;
  const list = 'flex flex-col gap-2.5 text-[15px] text-neutral-700';
  return (
    <footer className="mt-14 rounded-[28px] bg-white px-5 py-9 md:mt-20 md:px-10 md:py-12" data-testid="preview-footer">
      <div className="grid gap-9 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.7fr)_1fr_1fr_minmax(0,1.5fr)]">
        <div className="flex flex-col justify-between gap-12">
          <img src={LOGO} alt="QAZ TABLE TENNIS" className="h-14 w-fit" />
          <p className="m-0 max-w-sm text-[26px] leading-[1.35] font-medium tracking-[-0.04em]"><span className={MARK}>Настольный теннис</span> Республики <span className={MARK}>Казахстан</span></p>
        </div>
        <nav aria-label="Спорт" className={list}><span className={FOOT_TITLE}>Спорт</span>{NAV.slice(1).map(([h, l]) => <Link key={h} href={h} className="hover:text-sky-950">{l}</Link>)}</nav>
        <nav aria-label="Федерация" className={list}><span className={FOOT_TITLE}>Федерация</span>{ABOUT.map(([h, l]) => <Link key={h} href={h} className="hover:text-sky-950">{l}</Link>)}</nav>
        <div className={list}>
          <span className={FOOT_TITLE}>Контакты</span>
          {address && <span>{address}</span>}
          {phones.map((p) => <a key={p} href={`tel:${p.replace(/[^+\d]/g, '')}`}>{p}</a>)}
          {email && <a href={`mailto:${email}`}>{email}</a>}
          <Link href="/contacts" className="mt-3 flex h-12 w-fit items-center rounded-full bg-sky-950 px-6 font-medium text-white transition-colors hover:bg-sky-800">Написать</Link>
        </div>
      </div>
      {/* Соцсети — значками в нижней строке ✳ 20.12.2026 (просьба владельца продукта). */}
      <div className="mt-10 flex flex-col items-center gap-5 border-t border-sky-950/12 pt-6 text-center text-[13px] text-neutral-600 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:text-left">
        <span className="max-lg:order-last">© {new Date().getFullYear()} Федерация настольного тенниса Республики Казахстан</span>
        <span className="flex gap-1 max-lg:order-first" data-testid="preview-socials">
          {links.map((k) => <a key={k} href={settings.social[k]} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABEL[k]} title={SOCIAL_LABEL[k]} className="flex size-11 items-center justify-center rounded-full text-sky-950 outline-sky-950 transition-colors hover:text-(--pv-hover) focus-visible:outline-2"><SocialIcon name={k} className="size-7" /></a>)}
        </span>
        <Link href="/privacy" className="hover:text-sky-950 lg:justify-self-end">Политика конфиденциальности</Link>
      </div>
    </footer>
  );
}

export function CourtDesign({ color, today, banners, ...props }: DesignProps & { color: number; today: string; banners: LandingBanner[] }) {
  const theme = THEMES[color - 1] ?? THEMES[0];
  const open = props.data.sport.upcoming.filter((t) => t.status !== 'cancelled');
  return (
    <div className="site-palette min-h-screen overflow-x-clip bg-(--pv-page) py-2 text-sky-950 md:py-3" style={themeStyle(theme)} data-testid="preview-court">
      {/* Выбор схемы — только у варианта на просмотр. */}
      <nav aria-label="Цвета" className="fixed top-1/2 left-2 z-50 flex -translate-y-1/2 flex-col gap-1 rounded-full bg-white p-1.5 shadow-[0_14px_40px_-12px_color-mix(in_srgb,var(--color-sky-950)_60%,transparent)]" data-testid="preview-colors">
        {THEMES.map((x, i) => (
          <Link key={i} href={`?c=${i + 1}`} scroll={false} replace aria-label={`Цвета ${i + 1}`} aria-current={x === theme ? 'true' : undefined} className="flex size-9 items-center justify-center rounded-full text-[14px] font-semibold aria-[current=true]:bg-sky-950 aria-[current=true]:text-white">{i + 1}</Link>
        ))}
      </nav>
      <div className="mx-auto w-full max-w-[1440px] px-2 md:px-3">
        <CourtHeader />
        <HeroSlides slides={heroSlides(banners, open[0])} />
        <News news={props.data.news} />
        <Events list={open} today={today} />
        <Gallery {...props} />
        <Rating {...props} />
        <Team {...props} />
        <div className="pt-14 md:pt-20"><PartnerRow partners={props.partners} /></div>
        <Footer {...props} />
      </div>
    </div>
  );
}
