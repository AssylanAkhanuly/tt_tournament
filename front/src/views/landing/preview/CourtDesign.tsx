'use client';

/* Вариант 1 ✳ 20.12.2026 — раскладка образца владельца продукта (dribbble.com/shots/27822301, «Tennis Sports Club Landing
   Page»): снимок первого экрана в рамке с «язычком» под знак, строка «снимок — текст — снимок», белая панель, плитки, две крупные карточки, ряд людей, подвал карточкой. Содержание и
   снимки — наши, цвета — брендбука (стр. 9–11) вместо цветов образца: коралловый, бирюзовый, тёмно-синий. */

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { newsDate } from '../format';
import { QttLogoAnimated } from '../QttLogoAnimated';
import { SOCIAL_LABEL, SocialIcon, socialsOf } from '../social';
import { IconDate, IconMail, IconNews, IconNext, IconOpen, IconPhone, IconPhoto, IconPlace } from './courtIcons';
import { FILL, Head, HEAD_ICON, HEAD_LINK, INNER, Round, Strip, WIDE } from './courtKit';
import { CourtHeader, NAV } from './CourtHeader';
import { Events, Rating, Team } from './CourtSport';
import { coverOf, days, IMG, LOGO, PartnerRow, type DesignProps } from './parts';
import { THEMES, themeStyle } from './themes';

/* eslint-disable @next/next/no-img-element -- снимки из public и хранилища */

function Button({ href, children, light = false }: { href: string; children: ReactNode; light?: boolean }) {
  return (
    <Link href={href} className={`group inline-flex h-12 w-fit shrink-0 items-center gap-4 rounded-full pr-1.5 pl-5 whitespace-nowrap text-[15px] font-medium transition-colors ${light ? 'bg-white text-sky-950 hover:bg-neutral-100' : 'bg-sky-950 text-white hover:bg-sky-900'}`}>
      {children}
      <Round dark={light}><IconOpen /></Round>
    </Link>
  );
}

type Event = DesignProps['data']['sport']['upcoming'][number];

function Hero({ next }: { next: Event | undefined }) {
  return (
    <section className="relative isolate h-[calc(100svh-1rem)] max-h-[900px] min-h-[600px] overflow-hidden rounded-[22px] text-white md:rounded-[28px]" data-testid="preview-hero">
      <img src={`${IMG}/court.webp`} alt="" fetchPriority="high" className={`${FILL} -z-20 object-[52%_50%] md:object-[70%_100%]`} />
      <span className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,color-mix(in_srgb,var(--color-sky-950)_72%,transparent),transparent_60%)] md:bg-[linear-gradient(to_top_right,color-mix(in_srgb,var(--color-sky-950)_76%,transparent),transparent_36%)]" aria-hidden />
      {/* «Язычок» образца: страница заходит на снимок сверху посередине, в нём знак. */}
      <svg viewBox="0 0 300 78" className="absolute top-0 left-1/2 h-[62px] w-auto -translate-x-1/2 text-(--pv-page) md:h-[78px]" aria-hidden><path fill="currentColor" d="M0 0h300c-26 0-34 12-44 34-12 28-24 44-52 44H96C68 78 56 62 44 34 34 12 26 0 0 0Z" /></svg>
      <Link href="/" aria-label="На главную" className="absolute top-2 left-1/2 -translate-x-1/2 md:top-2.5"><QttLogoAnimated light className="h-9 w-auto text-sky-950 md:h-12" /></Link>
      {/* Заголовок — под ногами игрока, кнопка — рядом, до карточки турнира. */}
      <div className="absolute inset-x-5 bottom-6 flex flex-col items-start gap-6 md:right-72 md:bottom-9 md:left-10 xl:flex-row xl:items-end xl:justify-between">
        <h1 className="m-0 text-[34px] leading-[1.04] font-normal tracking-[-0.05em] text-balance md:text-[32px] md:whitespace-nowrap xl:text-[41px] min-[87.5rem]:text-[50px]">Федерация настольного тенниса <br className="max-md:hidden" />Республики Казахстан</h1>
        <Button href="/federation" light>О федерации</Button>
      </div>
      {next && (
        <Link href={`/competitions/${next.id}`} className="absolute right-6 bottom-6 hidden w-60 flex-col gap-5 rounded-[20px] bg-white p-5 text-sky-950 md:flex" data-testid="preview-next">
          <span className="text-[19px] leading-[1.15] font-medium tracking-[-0.03em]">{next.name}</span>
          <span className="flex items-center justify-between gap-3 rounded-full border border-sky-950 py-1 pr-1 pl-2.5 text-[14px]"><span className="flex items-center gap-2"><IconDate />{days(next.startsOn, next.endsOn)}</span><Round size="size-8"><IconOpen /></Round></span>
        </Link>
      )}
    </section>
  );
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
      <Head icon={<IconNews className={HEAD_ICON} />} title="Новости"><Link href="/news" className={HEAD_LINK}>Все новости</Link></Head>
      <Link href={`/news/${lead.slug}`} className={`${RING} group flex flex-col overflow-hidden rounded-[28px] bg-(--pv-accent) text-(--pv-on) md:flex-row`} data-testid="preview-lead">
        <Cover src={coverOf(lead.slug, lead.cover)} eager className="aspect-square md:w-[44%] lg:w-[32.5rem]" />
        <span className="flex min-w-0 flex-1 flex-col gap-5 p-6 md:p-8 lg:p-12">
          <span className="text-[15px]">{newsDate(lead.publishedOn)}</span>
          <span className="line-clamp-5 pb-1.5 text-[30px] leading-[1.07] font-medium tracking-[-0.045em] text-balance lg:text-[46px] xl:text-[52px]" data-testid="preview-news-title">{lead.title}</span>
          {lead.lead && <span className="line-clamp-3 max-w-[36rem] text-[16px] leading-[1.5] opacity-90 md:max-lg:hidden lg:text-[17px]">{lead.lead}</span>}
          <span className="mt-auto inline-flex h-12 w-fit items-center gap-4 rounded-full bg-white pr-1.5 pl-5 text-[15px] font-medium text-sky-950">Читать <Round><IconOpen /></Round></span>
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

/** Галерея ✳ 20.12.2026: последние альбомы, а не снимки одного — обложки в своих широких кадрах, люди не обрезаны. */
function Gallery({ data }: DesignProps) {
  const albums = data.media.albums.filter((a) => a.cover);
  if (!albums.length) return null;
  return (
    <section className={`${WIDE} mt-14 bg-white py-12 md:mt-20 md:py-16`} data-testid="preview-gallery">
      <div className="mx-auto max-w-[1440px] px-2 md:px-3">
        <div className={INNER}><Head icon={<IconPhoto className={HEAD_ICON} />} title="Галерея"><Link href="/gallery" className={HEAD_LINK}>Все альбомы</Link></Head></div>
        <Strip label="Альбомы" testId="preview-albums">
          {albums.map((a) => (
            <Link key={a.slug} href={`/gallery/${a.slug}`} className="group flex w-[80vw] max-w-[460px] shrink-0 snap-start flex-col gap-4" data-testid="preview-album">
              <span className="relative isolate block aspect-[3/2] overflow-hidden rounded-[20px] bg-sky-950/10">
                <img src={a.cover!} alt="" loading="lazy" className={`${FILL} -z-10 object-[50%_35%] transition-transform duration-500 group-hover:scale-[1.03]`} />
                <span className="absolute right-4 bottom-4"><Round dark={false}><IconOpen /></Round></span>
              </span>
              <span className="flex flex-col gap-1.5 pr-4"><span className="flex items-center gap-4 text-[14px] text-neutral-700"><span className="flex items-center gap-1.5"><IconDate />{newsDate(a.eventOn)}</span><span className="flex items-center gap-1.5"><IconPhoto />{a.photos} фото</span></span><span className="line-clamp-2 text-[18px] leading-[1.25] font-medium tracking-[-0.02em] text-sky-950">{a.title}</span></span>
            </Link>
          ))}
        </Strip>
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
  const line = 'flex items-start gap-2.5';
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
          {address && <span className={line}><IconPlace />{address}</span>}
          {phones.map((p) => <a key={p} href={`tel:${p.replace(/[^+\d]/g, '')}`} className={line}><IconPhone />{p}</a>)}
          {email && <a href={`mailto:${email}`} className={line}><IconMail />{email}</a>}
          <Link href="/contacts" className="mt-3 flex h-12 items-center justify-between rounded-full border border-sky-950/50 pr-1.5 pl-5 text-sky-950">Написать <Round><IconNext /></Round></Link>
        </div>
      </div>
      {/* Соцсети — значками в нижней строке ✳ 20.12.2026 (просьба владельца продукта). */}
      <div className="mt-10 flex flex-col items-center gap-5 border-t border-sky-950/12 pt-6 text-center text-[13px] text-neutral-600 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:text-left">
        <span className="max-lg:order-last">© {new Date().getFullYear()} Федерация настольного тенниса Республики Казахстан</span>
        <span className="flex gap-2 max-lg:order-first" data-testid="preview-socials">
          {links.map((k) => <a key={k} href={settings.social[k]} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABEL[k]} title={SOCIAL_LABEL[k]} className="flex size-12 items-center justify-center rounded-full bg-sky-950 text-white outline-offset-2 outline-sky-950 transition-colors hover:bg-sky-400 hover:text-sky-950 focus-visible:outline-2"><SocialIcon name={k} className="size-6" /></a>)}
        </span>
        <Link href="/privacy" className="hover:text-sky-950 lg:justify-self-end">Политика конфиденциальности</Link>
      </div>
    </footer>
  );
}

export function CourtDesign({ color, today, ...props }: DesignProps & { color: number; today: string }) {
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
        <Hero next={open[0]} />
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
