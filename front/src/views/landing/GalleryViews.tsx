/* Галерея сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Галерея»; SITE.md «Документы и галерея»). `/gallery` — два
   вида, «Фото» (альбомы мероприятий плитками, как у ttfrk.kz: обложка, значок камеры, дата, название) и «Видео»
   (`?view=video`, ролики YouTube); `/gallery/<slug>` — альбом: снимки сеткой и просмотр на весь экран. Данные — с
   сервера готовыми (`app/(site)/gallery`).

   ✳ 16.12.2026 (рамка сайта — по образцу toulousefc.com, как календарь): обе страницы тёмные — огромный узкий заголовок,
   таблетки «Фото · Видео» тёмные (выбранная красная), плитки альбомов скруглены, камера и стрелки страниц — золотом. */

import { ArrowLeft, ArrowRight, Camera, Images } from 'lucide-react';
import Link from 'next/link';

import type { AlbumCard, AlbumPage, VideoCard } from '@/server/site/gallery';

import { newsDate } from './format';
import { PhotoGrid, VideoTile } from './GalleryClient';
import { CONDENSED } from './landingStyles';
import { PageHero } from './PageHero';
import { CONTAINER } from './shot';
import { PILL, PILL_OFF_DARK, PILL_ON_DARK, SiteFrame } from './SiteFrame';

const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('.');

/** Плитка альбома: обложка во всю плитку, камера в углу, дата и название на затемнении снизу. Одна на главную и
 *  галерею. */
export function AlbumTile({ a }: { a: AlbumCard }) {
  return (
    <li className="flex" data-testid="album-card">
      <Link href={`/gallery/${a.slug}`} className="group relative block aspect-[4/3] w-full overflow-hidden rounded-3xl bg-sky-900 text-white">
        {a.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
          <img src={a.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-white/30" aria-hidden>
            <Images className="size-10" />
          </span>
        )}
        <span className="absolute top-3 left-3 flex size-9 items-center justify-center rounded-full bg-yellow-400 text-sky-950" aria-hidden>
          <Camera className="size-5" />
        </span>
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-[linear-gradient(to_top,var(--color-sky-950),color-mix(in_srgb,var(--color-sky-950)_55%,transparent),transparent)] px-5 pt-14 pb-5">
          <time dateTime={a.eventOn} className={`${CONDENSED} text-xs tracking-widest text-yellow-400`}>
            {ddmmyyyy(a.eventOn)}
          </time>
          <span className={`${CONDENSED} line-clamp-2 text-xl leading-[1.05] text-white`} data-testid="album-card-title">
            {a.title}
          </span>
        </span>
      </Link>
    </li>
  );
}

const pageHref = (page: number) => '/gallery' + (page > 1 ? `?page=${page}` : '');

function Tabs({ view }: { view: 'photo' | 'video' }) {
  const tab = (href: string, on: boolean, label: string, testId: string) => (
    <Link
      href={href}
      aria-current={on ? 'page' : undefined}
      className={`${PILL} ${on ? PILL_ON_DARK : PILL_OFF_DARK}`}
      data-testid={testId}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Вид галереи" className="flex gap-2">
      {tab('/gallery', view === 'photo', 'Фото', 'gallery-tab-photo')}
      {tab('/gallery?view=video', view === 'video', 'Видео', 'gallery-tab-video')}
    </nav>
  );
}

export function GalleryView(props: { view: 'photo'; albums: AlbumCard[]; page: number; pages: number } | { view: 'video'; videos: VideoCard[] }) {
  return (
    <SiteFrame testId="site-gallery" dark>
      <PageHero title="Галерея" dark>
        <Tabs view={props.view} />
      </PageHero>
      <div className="mx-auto max-w-7xl px-4 pb-14 md:px-8 md:pb-20">
        {props.view === 'photo' ? (
          props.albums.length ? (
            <>
              <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 md:gap-5 lg:grid-cols-3" data-testid="gallery-albums">
                {props.albums.map((a) => (
                  <AlbumTile key={a.slug} a={a} />
                ))}
              </ul>
              {props.pages > 1 && (
                <nav aria-label="Страницы" className="mt-10 flex items-center justify-center gap-6 text-sm" data-testid="gallery-pages">
                  {props.page > 1 ? (
                    <Link href={pageHref(props.page - 1)} className={`${CONDENSED} inline-flex items-center gap-1 text-yellow-400 hover:text-yellow-300`} data-testid="gallery-prev">
                      <ArrowLeft className="size-4" aria-hidden /> Новее
                    </Link>
                  ) : (
                    <span className="w-16" />
                  )}
                  <span className="text-white/60 tabular-nums">
                    {props.page} из {props.pages}
                  </span>
                  {props.page < props.pages ? (
                    <Link href={pageHref(props.page + 1)} className={`${CONDENSED} inline-flex items-center gap-1 text-yellow-400 hover:text-yellow-300`} data-testid="gallery-next">
                      Старее <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  ) : (
                    <span className="w-16" />
                  )}
                </nav>
              )}
            </>
          ) : (
            <p className="rounded-3xl border border-dashed border-white/20 px-6 py-10 text-center text-white/60" data-testid="gallery-empty">
              Альбомов пока нет
            </p>
          )
        ) : props.videos.length ? (
          <ul className="m-0 grid list-none gap-x-4 gap-y-6 p-0 sm:grid-cols-2 lg:grid-cols-3" data-testid="gallery-videos">
            {props.videos.map((v) => (
              <VideoTile key={v.id} video={v} />
            ))}
          </ul>
        ) : (
          <p className="rounded-3xl border border-dashed border-white/20 px-6 py-10 text-center text-white/60" data-testid="gallery-empty">
            Видео пока нет
          </p>
        )}
      </div>
    </SiteFrame>
  );
}

export function AlbumView({ album }: { album: AlbumPage }) {
  return (
    <SiteFrame testId="site-album" dark>
      {/* Своя шапка альбома: названия длинные («…турнир „Сарыарка-2026“, 14-17 июля, город Караганда»), а у общей тёмной
          шапки заголовок до 128 px — на три экрана ✳ 16.12.2026. */}
      <section className={`${CONTAINER} flex flex-col items-center gap-5 pt-10 pb-8 text-center md:pt-14 md:pb-10`}>
        <Link href="/gallery" className={`${CONDENSED} inline-flex items-center gap-1 text-sm text-white/70 hover:text-white`}>
          <ArrowLeft className="size-3.5" aria-hidden /> Галерея
        </Link>
        <h1 className={`${CONDENSED} m-0 max-w-5xl text-[clamp(32px,4.6vw,64px)] leading-[0.95] break-words text-white`} data-testid="site-page-title">
          {album.title}
        </h1>
        <p className="m-0 flex flex-wrap justify-center gap-x-2 text-sm text-white/60">
          <time dateTime={album.eventOn} data-testid="album-date">
            {newsDate(album.eventOn)}
          </time>
          <span aria-hidden>·</span>
          <span data-testid="album-count">{album.items.length} фото</span>
          {album.tournament && (
            <>
              <span aria-hidden>·</span>
              <Link href={`/competitions/${album.tournament.id}`} className="text-yellow-400 underline-offset-2 hover:underline" data-testid="album-tournament">
                {album.tournament.name}
              </Link>
            </>
          )}
        </p>
      </section>
      {album.description && (
        <div className="mx-auto max-w-7xl px-4 pb-8 md:px-8">
          <p className="m-0 mx-auto max-w-3xl text-[17px] leading-relaxed whitespace-pre-line text-white/80">{album.description}</p>
        </div>
      )}
      <div className="px-2 py-6 md:px-4 md:py-8">
        <PhotoGrid photos={album.items} title={album.title} />
      </div>
    </SiteFrame>
  );
}
