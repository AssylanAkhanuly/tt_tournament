/* Галерея сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Галерея»; SITE.md «Документы и галерея»). `/gallery` — два
   вида, «Фото» (альбомы мероприятий плитками, как у ttfrk.kz: обложка, значок камеры, дата, название) и «Видео»
   (`?view=video`, ролики YouTube); `/gallery/<slug>` — альбом: снимки сеткой и просмотр на весь экран. Данные — с
   сервера готовыми (`app/(site)/gallery`).

   ✳ 20.12.2026 — новый вид сайта: снимок альбома и название под ним.
   ✳ 24.12.2026 — по структуре сайта федерации («Новости / Media»: статьи, обзоры и видео, фотогалерея) видео — своей
   страницей `/videos`; переход между ними — вкладками раздела на снимке шапки (`SITE_NAV`). */

import Link from 'next/link';

import type { AlbumCard, AlbumPage, VideoCard } from '@/server/site/gallery';
import { T } from '@/shared/i18n/Site';

import { newsDate } from './format';
import { PhotoGrid, VideoTile } from './GalleryClient';
import { FILL, INNER } from './court/courtStyles';
import { EMPTY, FACE, FOCUS, LIGHT_BUTTON } from './landingStyles';
import { BackLink, PageHero } from './PageHero';
import { SiteFrame } from './SiteFrame';

/** Карточка альбома: обложка в широком кадре, под ней дата, число снимков и название. */
function AlbumTile({ a }: { a: AlbumCard }) {
  return (
    <li className="flex" data-testid="album-card">
      <Link href={`/gallery/${a.slug}`} className={`${FOCUS} group flex w-full flex-col gap-4 rounded-[1.375rem] text-sky-950`}>
        <span className="relative block aspect-[4/3] overflow-hidden rounded-[1.375rem] bg-sky-950">
          {/* eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта */}
          {a.cover && <img src={a.cover} alt="" loading="lazy" className={`${FILL} object-[50%_35%] transition-transform duration-500 group-hover:scale-[1.03]`} />}
        </span>
        <span className="flex flex-col gap-1.5">
          <span className="text-[0.875rem] text-neutral-700"><time dateTime={a.eventOn}><T>{newsDate(a.eventOn)}</T></time> · <T>{a.photos} фото</T></span>
          <span className={`${FACE} line-clamp-3 pb-0.5 text-[1.25rem] leading-[1.2] decoration-1 underline-offset-4 group-hover:underline md:text-[1.375rem]`} data-testid="album-card-title">{a.title}</span>
        </span>
      </Link>
    </li>
  );
}

const pageHref = (page: number) => '/gallery' + (page > 1 ? `?page=${page}` : '');

export function GalleryView(props: { view: 'photo'; albums: AlbumCard[]; page: number; pages: number } | { view: 'video'; videos: VideoCard[] }) {
  return (
    <SiteFrame testId="site-gallery">
      <PageHero title={props.view === 'photo' ? 'Фотогалерея' : 'Обзоры и видео'} />
      <div className={`${INNER} pt-8 md:pt-12`}>
        {props.view === 'photo' ? (
          props.albums.length ? (
            <>
              <ul className="m-0 grid list-none gap-x-4 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3" data-testid="gallery-albums">
                {props.albums.map((a) => (
                  <AlbumTile key={a.slug} a={a} />
                ))}
              </ul>
              {props.pages > 1 && (
                <nav aria-label="Страницы" className="mt-12 flex items-center justify-center gap-5 text-[1rem]" data-testid="gallery-pages">
                  {props.page > 1 ? (
                    <Link href={pageHref(props.page - 1)} className={LIGHT_BUTTON} data-testid="gallery-prev">
                      <T>Новее</T>
                    </Link>
                  ) : (
                    <span className="w-24" />
                  )}
                  <span className="tabular-nums">
                    <T>{props.page} из {props.pages}</T>
                  </span>
                  {props.page < props.pages ? (
                    <Link href={pageHref(props.page + 1)} className={LIGHT_BUTTON} data-testid="gallery-next">
                      <T>Старее</T>
                    </Link>
                  ) : (
                    <span className="w-24" />
                  )}
                </nav>
              )}
            </>
          ) : (
            <p className={EMPTY} data-testid="gallery-empty">
              <T>Альбомов пока нет</T>
            </p>
          )
        ) : props.videos.length ? (
          <ul className="m-0 grid list-none gap-x-4 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3" data-testid="gallery-videos">
            {props.videos.map((v) => (
              <VideoTile key={v.id} video={v} />
            ))}
          </ul>
        ) : (
          <p className={EMPTY} data-testid="gallery-empty">
            <T>Видео пока нет</T>
          </p>
        )}
      </div>
    </SiteFrame>
  );
}

export function AlbumView({ album }: { album: AlbumPage }) {
  const note = (
    <span className="flex flex-wrap gap-x-2">
      <time dateTime={album.eventOn} data-testid="album-date"><T>{newsDate(album.eventOn)}</T></time>
      <span aria-hidden>·</span>
      <span data-testid="album-count"><T>{album.items.length} фото</T></span>
      {album.tournament && (
        <>
          <span aria-hidden>·</span>
          <Link href={`/competitions/${album.tournament.id}`} className="underline decoration-1 underline-offset-4 hover:no-underline" data-testid="album-tournament">{album.tournament.name}</Link>
        </>
      )}
    </span>
  );
  return (
    <SiteFrame testId="site-album">
      <PageHero title={album.title} note={note} kicker={<BackLink href="/gallery"><T>Все альбомы</T></BackLink>} photo={album.items[0]?.url} long />
      {album.description && <p className={`${INNER} m-0 max-w-[54rem] pt-8 text-[1.125rem] leading-[1.6] whitespace-pre-line`}>{album.description}</p>}
      <div className="pt-4"><PhotoGrid photos={album.items} title={album.title} /></div>
    </SiteFrame>
  );
}
