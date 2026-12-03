'use client';

import { Camera, Images, Play } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import type { AlbumCard, VideoCard } from '@/server/site/gallery';
import type { MediaBlock } from '@/server/site/mediaBlock';
import { youtubeEmbedUrl, youtubeThumbUrl } from '@/shared/lib/siteMedia';

import { newsDate } from './format';
import { SectionHead } from './SectionHead';

/* Медиа на главной ✳ (03.12.2026, «ТЗ новый сайт» §4: «фото и медиа материалы», «видео трансляции с официального
   youtube канала»; SITE.md «Документы и галерея»). Данные — `server/site/mediaBlock.ts`. Пусто — блока нет.

   ✳ 04.12.2026 — по образцам владельца продукта. «Галерея» — как «последние материалы» на странице клуба: два
   альбома крупно с названием поверх обложки, под ними четыре мельче с подписью снизу. «Видео» — как «популярные
   видео» новостной главной: первый ролик в большом окне, следующие списком справа; строка списка ставит свой ролик
   в окно, плеер YouTube загружается по нажатию. */

const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('.');

export function MediaSections({ data }: { data: MediaBlock }) {
  return (
    <>
      {data.albums.length > 0 && (
        <section id="gallery" className="scroll-mt-16 bg-neutral-50" data-testid="site-gallery-block">
          <div className="mx-auto max-w-7xl px-4 py-12 md:px-8 md:py-16">
            <SectionHead title="Галерея" href="/gallery" link="Вся галерея" testId="gallery-all" />
            <ul className="m-0 mt-6 grid list-none grid-cols-2 gap-3 p-0 lg:grid-cols-4">
              {data.albums.map((a, i) => (
                <AlbumCardView key={a.slug} a={a} big={i < 2} />
              ))}
            </ul>
          </div>
        </section>
      )}
      {data.videos.length > 0 && <Videos videos={data.videos} />}
    </>
  );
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
    <section id="video" className="scroll-mt-16 bg-white" data-testid="site-video-block">
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8 md:py-16">
        <SectionHead title="Видео" href="/gallery?view=video" link="Все видео" testId="video-all" />
        <div className={`mt-6 grid gap-6 ${rest.length ? 'lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]' : 'lg:max-w-4xl'}`}>
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-brand-950" data-testid="video-card" data-youtube-id={current.youtubeId}>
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
                  <span className="absolute top-4 left-4 rounded-md bg-qtt-coral px-2 py-0.5 text-sm font-medium text-white" data-testid="video-live">
                    Трансляция
                  </span>
                )}
                <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-5 text-white">
                  <span className="text-lg leading-snug font-semibold tracking-tight md:text-xl" data-testid="video-card-title">{current.title}</span>
                  <time dateTime={current.publishedOn} className="text-xs text-white/70">{newsDate(current.publishedOn)}</time>
                </span>
              </button>
            )}
          </div>
          {rest.length > 0 && (
            <ul className="m-0 flex list-none flex-col divide-y divide-neutral-100 p-0">
              {rest.map((v) => (
                <li key={v.id} className="py-3 first:pt-0" data-testid="video-list-item">
                  <button type="button" onClick={() => choose(v)} className="group flex w-full items-center gap-4 text-left" aria-label={`Смотреть: ${v.title}`}>
                    <span className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-lg bg-brand-950">
                      {/* eslint-disable-next-line @next/next/no-img-element -- кадр ролика с серверов YouTube */}
                      <img src={youtubeThumbUrl(v.youtubeId)} alt="" loading="lazy" className="size-full object-cover" />
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="flex size-8 items-center justify-center rounded-full bg-black/55 text-white group-hover:bg-brand-500 group-hover:text-brand-950">
                          <Play className="ml-0.5 size-4 fill-current" aria-hidden />
                        </span>
                      </span>
                      {v.isLive && <span className="absolute top-1.5 left-1.5 rounded bg-qtt-coral px-1.5 py-0.5 text-[11px] font-medium text-white">Эфир</span>}
                    </span>
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="line-clamp-2 text-sm leading-snug font-semibold text-neutral-900 group-hover:text-brand-600" data-testid="video-card-title">{v.title}</span>
                      <time dateTime={v.publishedOn} className="text-xs text-neutral-500">{newsDate(v.publishedOn)}</time>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
