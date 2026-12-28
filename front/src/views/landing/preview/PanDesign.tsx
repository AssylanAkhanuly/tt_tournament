/* Вариант 2 ✳ 20.12.2026 — раскладка образца владельца продукта («Tennis Training Website», Dribbble): снимок с проводкой
   во весь экран, заголовок во всю ширину за головой игрока, слева внизу призыв, справа стеклянная карточка; ниже —
   песочная полоса с ракеткой и плитки в три колонки вокруг высокого снимка. Вместо бордового — синий и песочный
   брендбука. */

import { ArrowRight, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

import { num2 } from '@/entities/rating/lib/format';

import { newsDate } from '../format';
import { SOCIAL_LABEL, socialsOf } from '../social';
import { coverOf, days, IMG, LOGO_INVERSE, PartnerRow, type DesignProps } from '../court/parts';

/* eslint-disable @next/next/no-img-element -- снимки из public и хранилища */

const PAD = 'mx-auto w-full max-w-[97.5rem] px-4 md:px-10';
const CAPS = 'font-extrabold uppercase tracking-[-0.045em]';
const TILE = 'group relative isolate flex flex-col overflow-hidden p-6 md:p-7';
const FILL = 'absolute inset-0 size-full object-cover';
const WARM = 'min-h-[13.125rem] bg-[color-mix(in_srgb,var(--color-qtt-peach)_42%,var(--color-qtt-sand))]';
const DARK_LEFT = 'absolute inset-0 -z-10 bg-[linear-gradient(to_left,var(--color-sky-950)_35%,color-mix(in_srgb,var(--color-sky-950)_30%,transparent))]';
/** Фон и игрок — два слоя одного снимка: кадрируются одинаково, иначе игрок съедет со своей тени. */
const SHOT = 'absolute inset-0 size-full object-cover object-[50%_100%] md:object-[90%_35%]';
const FOOT = [['/federation', 'Федерация'], ['/documents', 'Документы'], ['/partners', 'Партнёры'], ['/calendar', 'Календарь'], ['/contacts', 'Контакты']];

export function PanDesign({ data, partners, settings }: DesignProps) {
  const open = data.sport.upcoming.filter((t) => t.status !== 'cancelled');
  const [next, after] = open;
  const news = data.news[0];
  const album = data.media.albums[0];
  const best = data.sport.leaders.men[0] ?? data.sport.leaders.women[0];
  const links = socialsOf(settings.social);
  return (
    <div className="site-palette min-h-screen overflow-x-clip bg-qtt-sand text-sky-950" data-testid="preview-pan">
      <section className="relative isolate h-svh max-h-[62.5rem] min-h-[40rem] overflow-hidden bg-sky-950 text-qtt-sand" data-testid="preview-hero">
        <img src={`${IMG}/pan.webp`} alt="" fetchPriority="high" className={`${SHOT} -z-30`} />
        {/* Заголовок — между фоном и игроком: голова перекрывает буквы. */}
        <h1 className={`${CAPS} absolute inset-x-0 top-24 -z-20 m-0 px-4 text-left text-[12.6vw] leading-[.94] md:px-0 md:text-center md:top-[6.4rem] md:text-[8.35vw] md:leading-none md:whitespace-nowrap`}>Настольный <br className="md:hidden" />теннис</h1>
        <img src={`${IMG}/pan-player.webp`} alt="" fetchPriority="high" className={`${SHOT} pointer-events-none -z-10`} />
        <span className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-[linear-gradient(to_top_right,color-mix(in_srgb,var(--color-sky-950)_82%,transparent),transparent_55%)]" aria-hidden />
        <nav aria-label="Разделы сайта" className={`${PAD} grid grid-cols-[1fr_auto_1fr] items-center gap-4 pt-5 text-[0.9375rem] md:pt-6`}>
          <span className="hidden gap-8 lg:flex"><Link href="/competitions">Соревнования</Link><Link href="/teams">Сборные</Link><Link href="/rating">Рейтинг</Link><Link href="/news">Новости</Link></span>
          <Link href="/" aria-label="На главную" className="col-start-2"><img src={LOGO_INVERSE} alt="QAZ TABLE TENNIS" className="h-10 w-auto md:h-12" /></Link>
          <span className="col-start-3 flex items-center justify-end gap-7">
            <Link href="/login" className="max-md:hidden">Войти</Link>
            <Link href="/register" aria-label="Регистрация" className="inline-flex h-11 items-center gap-2.5 rounded-full border border-qtt-sand px-4 transition-colors hover:bg-qtt-sand hover:text-sky-950 md:px-6"><span className="max-sm:hidden">Регистрация</span><ArrowUpRight className="size-4" aria-hidden /></Link>
          </span>
        </nav>
        <div className="absolute inset-x-0 bottom-7 md:bottom-9">
          <div className={`${PAD} flex items-end justify-between gap-8`}>
            <div className="max-w-[34rem]">
              <p className={`${CAPS} m-0 text-[1.375rem] leading-[1.08] md:text-[2.125rem]`}>Федерация настольного<br />тенниса Республики<br />Казахстан</p>
              <Link href="/federation" className="mt-6 inline-flex h-13 items-center gap-5 rounded-full bg-qtt-sand px-8 text-[1rem] font-medium text-sky-950 transition-colors hover:bg-white">О федерации <ArrowRight className="size-5" aria-hidden /></Link>
            </div>
            {next && (
              <Link href={`/competitions/${next.id}`} className="hidden w-[22.5rem] items-center gap-5 rounded-[1.125rem] border border-white/25 bg-white/12 p-3 backdrop-blur-xl transition-colors hover:bg-white/20 lg:flex" data-testid="preview-next">
                <img src={`${IMG}/rally.webp`} alt="" className="h-24 w-32 shrink-0 rounded-xl object-cover object-[62%_40%]" />
                <span className="flex min-w-0 flex-1 flex-col gap-2"><span className="text-[0.75rem] tracking-wide uppercase">{days(next.startsOn, next.endsOn)}</span><span className="text-[1.0625rem] leading-[1.15] font-semibold">{next.name}</span></span>
                <span className="flex size-10 shrink-0 items-center justify-center self-end rounded-full bg-qtt-sand text-sky-950"><ArrowRight className="size-4" aria-hidden /></span>
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className={`${PAD} grid items-center gap-6 py-8 md:grid-cols-[300px_1fr_auto] md:gap-10 md:py-10`} data-testid="preview-strip">
        <span className="relative block h-52 md:-my-4 md:h-48"><img src={`${IMG}/racket.webp`} alt="" className="absolute inset-0 size-full object-contain mix-blend-multiply" /></span>
        <h2 className={`${CAPS} m-0 text-[2rem] leading-[1.02] md:text-[3.125rem]`}>Соревнования<br />по всему Казахстану</h2>
        <Link href="/competitions" className="inline-flex h-12 w-fit items-center gap-3 rounded-full border border-sky-950 px-7 text-[0.9375rem] transition-colors hover:bg-sky-950 hover:text-qtt-sand">Все соревнования <ArrowRight className="size-4" aria-hidden /></Link>
      </section>

      <section className={`${PAD} grid gap-3 md:grid-cols-2 lg:grid-cols-[1.07fr_1fr_1.07fr] lg:grid-rows-[auto_auto]`} data-testid="preview-bento">
        {after && (
          <Link href={`/competitions/${after.id}`} className={`${TILE} ${WARM}`}>
            <svg viewBox="0 0 400 240" preserveAspectRatio="xMaxYMax slice" className="absolute inset-0 -z-10 size-full text-white/55" fill="none" stroke="currentColor" strokeWidth="7" aria-hidden><path d="M205 250 420 30M300 152l120 34" /></svg>
            <span className="text-[0.8125rem] font-medium tracking-[.14em] uppercase">{after.status === 'in_progress' ? 'Идёт' : 'Скоро'}</span>
            <span className="mt-5 max-w-[75%] text-[1.75rem] leading-[1.08] font-bold tracking-[-0.03em]">{after.name}</span>
            <span className="mt-auto flex items-center gap-2 pt-5 text-[0.9375rem]">{[days(after.startsOn, after.endsOn), after.city].filter(Boolean).join(' · ')} <ArrowUpRight className="size-4" aria-hidden /></span>
          </Link>
        )}
        <Link href="/teams" className={`${TILE} min-h-[28.75rem] justify-end text-white md:row-span-2`}>
          <img src={`${IMG}/face.webp`} alt="" className={`${FILL} -z-20 object-[50%_30%] transition-transform duration-500 group-hover:scale-[1.03]`} />
          <span className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-[linear-gradient(to_top,var(--color-sky-950),transparent)]" aria-hidden />
          <span className="flex items-end justify-between gap-4 text-[1.875rem] leading-[1.1] font-medium tracking-[-0.03em]"><span>Национальная<br />сборная</span> <ArrowUpRight className="size-7 shrink-0" aria-hidden /></span>
        </Link>
        {news && (
          <Link href={`/news/${news.slug}`} className={`${TILE} ${WARM}`}>
            <svg viewBox="0 0 240 240" className="absolute -right-16 -bottom-20 -z-10 size-72 text-white/55" fill="none" stroke="currentColor" strokeWidth="7" aria-hidden><circle cx="120" cy="120" r="108" /><path d="M14 98c70 8 140 8 212 0" /></svg>
            <span className="w-fit rounded-full border border-sky-950 px-4 py-1.5 text-[0.8125rem]">Новости</span>
            <span className="mt-5 line-clamp-3 max-w-[88%] text-[1.5rem] leading-[1.12] font-bold tracking-[-0.03em]">{news.title}</span>
            <span className="mt-auto flex items-center gap-2 pt-5 text-[0.9375rem]">{newsDate(news.publishedOn)} <ArrowUpRight className="size-4" aria-hidden /></span>
          </Link>
        )}
        {best && (
          <Link href="/rating" className={`${TILE} min-h-[14.375rem] justify-center text-white`}>
            <img src={`${IMG}/medals.webp`} alt="" loading="lazy" className={`${FILL} -z-20`} />
            <span className={DARK_LEFT} aria-hidden />
            <span className="ml-auto flex w-[58%] flex-col gap-3"><span className="text-[1.625rem] leading-[1.1] font-medium tracking-[-0.03em]">Рейтинг<br />спортсменов</span><span className="flex items-center gap-2 text-[0.9375rem]">1. {best.name} · {num2(best.value)} <ArrowUpRight className="size-4 shrink-0" aria-hidden /></span></span>
          </Link>
        )}
        {album && (
          <Link href={`/gallery/${album.slug}`} className={`${TILE} min-h-[14.375rem] justify-center text-white`}>
            <img src={coverOf(album.slug, album.cover)} alt="" loading="lazy" className={`${FILL} -z-20`} />
            <span className={DARK_LEFT} aria-hidden />
            <span className="ml-auto flex w-[58%] flex-col gap-3"><span className="text-[1.625rem] leading-[1.1] font-medium tracking-[-0.03em]">Галерея</span><span className="flex items-center gap-2 text-[0.9375rem]">{newsDate(album.eventOn)} · {album.photos} фото <ArrowUpRight className="size-4 shrink-0" aria-hidden /></span></span>
          </Link>
        )}
      </section>

      <div className={`${PAD} py-12 md:py-16`}><PartnerRow partners={partners} tone="bg-white" /></div>
      <footer className="bg-sky-950 text-qtt-sand" data-testid="preview-footer">
        <div className={`${PAD} flex flex-col gap-10 py-12 md:flex-row md:items-end md:justify-between`}>
          <img src={LOGO_INVERSE} alt="QAZ TABLE TENNIS" className="h-16 w-fit" />
          <nav aria-label="Подвал" className="flex flex-wrap gap-x-7 gap-y-3 text-[0.9375rem]">
            {FOOT.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}
            {links.map((k) => <a key={k} href={settings.social[k]} target="_blank" rel="noopener noreferrer">{SOCIAL_LABEL[k]}</a>)}
          </nav>
        </div>
        <div className={`${PAD} pb-8 text-[0.8125rem] text-qtt-sand/75`}>© {new Date().getFullYear()} Федерация настольного тенниса Республики Казахстан</div>
      </footer>
    </div>
  );
}
