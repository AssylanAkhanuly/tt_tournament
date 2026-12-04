'use client';

import { Camera, Images, Play } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import type { AlbumCard, VideoCard } from '@/server/site/gallery';
import { youtubeEmbedUrl, youtubeThumbUrl } from '@/shared/lib/siteMedia';

import { newsDate } from './format';
import { SectionHead } from './SectionHead';
import { DISPLAY } from './SiteFrame';

/* Медиа на главной ✳ (03.12.2026, «ТЗ новый сайт» §4: «фото и медиа материалы», «видео трансляции с официального
   youtube канала»; SITE.md «Документы и галерея»). Данные — `server/site/mediaBlock.ts`. Пусто — блока нет.

   ✳ 04.12.2026 — по образцам владельца продукта. «Галерея» — как «последние материалы» на странице клуба: два
   альбома крупно с названием поверх обложки, под ними четыре мельче с подписью снизу. «Видео» — как «популярные
   видео» новостной главной: первый ролик в большом окне, следующие списком справа; строка списка ставит свой ролик
   в окно, плеер YouTube загружается по нажатию. */

const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('.');

/** «Галерея» — шесть последних альбомов: два крупно, четыре мельче с подписью. */
export function GallerySection({ albums }: { albums: AlbumCard[] }) {
  if (!albums.length) return null;
  return (
    <section id="gallery" className="scroll-mt-16" data-testid="site-gallery-block">
      <div className="px-5 py-10 md:px-8">
        <SectionHead title="Галерея" href="/gallery" link="Вся галерея" testId="gallery-all" />
        <ul className="m-0 mt-6 grid list-none grid-cols-2 gap-3 p-0 lg:grid-cols-4">
          {albums.map((a, i) => (
            <AlbumCardView key={a.slug} a={a} big={i < 2} />
          ))}
        </ul>
      </div>
    </section>
  );
}

/** «Видео» — ролик в окне шире белой колонки, последние — плитками справа. */
export function VideosSection({ videos }: { videos: VideoCard[] }) {
  return videos.length ? <Videos videos={videos} /> : null;
}

function Cover({ a, icon }: { a: AlbumCard; icon: string }) {
  return a.cover ? (
    // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
    <img src={a.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
  ) : (
    <span className="absolute inset-0 flex items-center justify-center text-brand-300" aria-hidden>
      <Images className={icon} />
    </span>
  );
}

function AlbumCardView({ a, big }: { a: AlbumCard; big: boolean }) {
  if (big) {
    return (
      <li className="col-span-2 flex" data-testid="album-card">
        <Link href={`/gallery/${a.slug}`} className="group relative isolate block aspect-[16/10] w-full overflow-hidden rounded-2xl bg-brand-950 text-white">
          <Cover a={a} icon="size-12" />
          <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-brand-950)_92%,transparent),transparent)] px-5 pt-16 pr-16 pb-5">
            <time dateTime={a.eventOn} className="text-sm text-white/70">{ddmmyyyy(a.eventOn)}</time>
            <span className="line-clamp-2 text-lg leading-snug font-semibold tracking-tight md:text-xl" data-testid="album-card-title">{a.title}</span>
          </span>
          <span className="absolute right-4 bottom-5 flex size-10 items-center justify-center rounded-lg bg-brand-500 text-brand-950" aria-hidden>
            <Camera className="size-5" />
          </span>
        </Link>
      </li>
    );
  }
  return (
    <li className="flex" data-testid="album-card">
      <Link href={`/gallery/${a.slug}`} className="group flex w-full flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <span className="relative block aspect-[4/3] overflow-hidden bg-brand-950">
          <Cover a={a} icon="size-10" />
        </span>
        <span className="flex flex-col gap-1 p-3 md:p-4">
          <time dateTime={a.eventOn} className="text-xs text-neutral-500">{ddmmyyyy(a.eventOn)}</time>
          <span className="line-clamp-2 text-sm leading-snug font-semibold text-brand-600 group-hover:text-brand-500" data-testid="album-card-title">
            {a.title}
          </span>
        </span>
      </Link>
    </li>
  );
}

function Videos({ videos }: { videos: VideoCard[] }) {
  const [current, setCurrent] = useState(videos[0]);
  const [playing, setPlaying] = useState(false);
  const rest = videos.filter((v) => v.id !== current.id);
  const choose = (v: VideoCard) => {
    setCurrent(v);
    setPlaying(true);
  };
  return (
    <section id="video" className="scroll-mt-16" data-testid="site-video-block">
      <div className={`grid grid-cols-1 gap-8 px-5 py-10 md:px-8 ${rest.length ? 'lg:grid-cols-[minmax(0,1fr)_17rem]' : ''}`}>
        <div className="flex min-w-0 flex-col gap-5">
          <SectionHead title="Видео" href="/gallery?view=video" link="Все видео" testId="video-all" />
          {/* Окно плеера выходит за левый край белой колонки, как в образце. */}
          <div className="relative aspect-video overflow-hidden bg-brand-950 shadow-xl shadow-brand-950/20 lg:-ml-14 lg:rounded-r-xl" data-testid="video-card" data-youtube-id={current.youtubeId}>
            {playing ? (
              <iframe
                key={current.id}
                src={youtubeEmbedUrl(current.youtubeId, true)}
                title={current.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className="absolute inset-0 size-full border-0"
                data-testid="video-iframe"
              />
            ) : (
              <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 block size-full text-left" aria-label={`Смотреть: ${current.title}`} data-testid="video-play">
                {/* eslint-disable-next-line @next/next/no-img-element -- кадр ролика с серверов YouTube */}
                <img src={youtubeThumbUrl(current.youtubeId)} alt="" className="absolute inset-0 size-full object-cover" />
                <span className="absolute inset-0 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-brand-950)_85%,transparent),transparent_55%)]" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex size-16 items-center justify-center rounded-full bg-white text-brand-950 transition-colors group-hover:bg-brand-400">
                    <Play className="ml-1 size-7 fill-current" aria-hidden />
                  </span>
                </span>
                {current.isLive && (
                  <span className="absolute top-4 left-4 rounded bg-qtt-coral px-2 py-0.5 text-xs font-medium text-white lg:left-16" data-testid="video-live">
                    Трансляция
                  </span>
                )}
                <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-5 text-white lg:pl-16">
                  <span className="text-lg leading-snug font-semibold tracking-tight md:text-2xl" data-testid="video-card-title">{current.title}</span>
                  <time dateTime={current.publishedOn} className="text-xs text-white/70">{newsDate(current.publishedOn)}</time>
                </span>
              </button>
            )}
          </div>
        </div>
        {rest.length > 0 && (
          <aside className="flex flex-col gap-5">
            <h3 className={`${DISPLAY} m-0 text-xl text-brand-600`}>Последние видео</h3>
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {rest.map((v) => (
                <li key={v.id} data-testid="video-list-item">
                  <button type="button" onClick={() => choose(v)} className="group relative block aspect-video w-full overflow-hidden rounded-lg bg-brand-950 text-left" aria-label={`Смотреть: ${v.title}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- кадр ролика с серверов YouTube */}
                    <img src={youtubeThumbUrl(v.youtubeId)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                    <span className="absolute inset-0 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-brand-950)_88%,transparent),transparent_65%)]" />
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded bg-black/55 px-1.5 py-0.5 text-[11px] text-white">
                      <Play className="size-3 fill-current" aria-hidden />
                      {v.isLive ? 'Эфир' : newsDate(v.publishedOn)}
                    </span>
                    <span className="absolute inset-x-0 bottom-0 line-clamp-2 p-3 text-sm leading-snug font-semibold text-white" data-testid="video-card-title">{v.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </section>
  );
}
