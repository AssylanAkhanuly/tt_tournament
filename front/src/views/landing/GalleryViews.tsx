/* Галерея сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Галерея»; SITE.md «Документы и галерея»). `/gallery` — два
   вида, «Фото» (альбомы мероприятий плитками, как у ttfrk.kz: обложка, значок камеры, дата, название) и «Видео»
   (`?view=video`, ролики YouTube); `/gallery/<slug>` — альбом: снимки сеткой и просмотр на весь экран. Данные — с
   сервера готовыми (`app/(site)/gallery`). */

import { ArrowLeft, ArrowRight, Camera, Images } from 'lucide-react';
import Link from 'next/link';

import type { AlbumCard, AlbumPage, VideoCard } from '@/server/site/gallery';

import { newsDate } from './format';
import { PhotoGrid, VideoTile } from './GalleryClient';
import { SiteBand, SiteFrame } from './SiteFrame';

const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('.');

/** Плитка альбома: обложка во всю плитку, камера в углу, дата и название на затемнении снизу. Одна на главную и
 *  галерею. */
export function AlbumTile({ a }: { a: AlbumCard }) {
  return (
    <li className="flex" data-testid="album-card">
      <Link href={`/gallery/${a.slug}`} className="group relative block aspect-[4/3] w-full overflow-hidden bg-brand-950 text-white">
        {a.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
          <img src={a.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-brand-300" aria-hidden>
            <Images className="size-10" />
          </span>
        )}
        <span className="absolute top-3 left-3 flex size-9 items-center justify-center bg-black/45 text-white" aria-hidden>
          <Camera className="size-5" />
        </span>
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-4 pt-14 pb-4">
          <time dateTime={a.eventOn} className="text-xs font-semibold tracking-widest text-white/75 uppercase">
            {ddmmyyyy(a.eventOn)}
          </time>
          <span className="line-clamp-2 font-semibold leading-snug text-white" data-testid="album-card-title">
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
      className={`inline-flex h-10 items-center border-b-2 px-1 text-sm font-semibold tracking-wide uppercase ${on ? 'border-brand-400 text-white' : 'border-transparent text-white/60 hover:text-white'}`}
      data-testid={testId}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Вид галереи" className="mt-1 flex gap-6">
      {tab('/gallery', view === 'photo', 'Фото', 'gallery-tab-photo')}
      {tab('/gallery?view=video', view === 'video', 'Видео', 'gallery-tab-video')}
    </nav>
  );
}

export function GalleryView(props: { view: 'photo'; albums: AlbumCard[]; page: number; pages: number } | { view: 'video'; videos: VideoCard[] }) {
  return (
    <SiteFrame testId="site-gallery">
      <SiteBand title="Галерея">
        <Tabs view={props.view} />
      </SiteBand>
      <div className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14">
        {props.view === 'photo' ? (
          props.albums.length ? (
            <>
              <ul className="m-0 grid list-none gap-1.5 p-0 sm:grid-cols-2 lg:grid-cols-3" data-testid="gallery-albums">
                {props.albums.map((a) => (
                  <AlbumTile key={a.slug} a={a} />
                ))}
              </ul>
              {props.pages > 1 && (
                <nav aria-label="Страницы" className="mt-10 flex items-center justify-center gap-6 text-sm" data-testid="gallery-pages">
                  {props.page > 1 ? (
                    <Link href={pageHref(props.page - 1)} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-500" data-testid="gallery-prev">
                      <ArrowLeft className="size-4" aria-hidden /> Новее
                    </Link>
                  ) : (
                    <span className="w-16" />
                  )}
                  <span className="text-neutral-500 tabular-nums">
                    {props.page} из {props.pages}
                  </span>
                  {props.page < props.pages ? (
                    <Link href={pageHref(props.page + 1)} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-500" data-testid="gallery-next">
                      Старее <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  ) : (
                    <span className="w-16" />
                  )}
                </nav>
              )}
            </>
          ) : (
            <p className="border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500" data-testid="gallery-empty">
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
          <p className="border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500" data-testid="gallery-empty">
            Видео пока нет
          </p>
        )}
      </div>
    </SiteFrame>
  );
}

export function AlbumView({ album }: { album: AlbumPage }) {
  return (
    <SiteFrame testId="site-album">
      <SiteBand
        kicker={
          <Link href="/gallery" className="inline-flex items-center gap-1 hover:text-white">
            <ArrowLeft className="size-3.5" aria-hidden /> Галерея
          </Link>
        }
        title={album.title}
      >
        <p className="m-0 flex flex-wrap gap-x-2 text-sm text-white/70">
          <time dateTime={album.eventOn} data-testid="album-date">
            {newsDate(album.eventOn)}
          </time>
          <span aria-hidden>·</span>
          <span data-testid="album-count">{album.items.length} фото</span>
          {album.tournament && (
            <>
              <span aria-hidden>·</span>
              <Link href={`/competitions/${album.tournament.id}`} className="text-brand-300 underline-offset-2 hover:text-white hover:underline" data-testid="album-tournament">
                {album.tournament.name}
              </Link>
            </>
          )}
        </p>
      </SiteBand>
      {album.description && (
        <div className="mx-auto max-w-7xl px-4 pt-8 md:px-8">
          <p className="m-0 max-w-3xl text-[17px] leading-relaxed whitespace-pre-line text-neutral-700">{album.description}</p>
        </div>
      )}
      <div className="px-2 py-6 md:px-4 md:py-8">
        <PhotoGrid photos={album.items} title={album.title} />
      </div>
    </SiteFrame>
  );
}
