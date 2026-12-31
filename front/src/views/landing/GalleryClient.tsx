'use client';

/* Живые части галереи сайта ✳ (03.12.2026, SITE.md «Документы и галерея»): сетка фото альбома с просмотром на весь
   экран и плитка ролика YouTube.

   - Просмотр — окно HeroUI на весь экран: снимок, подпись, «3 / 20», стрелки и клавиши ← →, Esc закрывает.
     «Скачать» — только у снимка с разрешением (`downloadable`, ТЗ: «скачивание официальных фотографий при наличии
     разрешения»).
   - Ролик сначала — кадр с серверов картинок YouTube и кнопка; плеер (`youtube-nocookie.com`) встаёт только по
     нажатию: страница с десятком роликов не грузит десяток плееров и не ставит куки YouTube до просмотра. */

import { Button, Modal } from '@heroui/react';
import { ChevronLeft, ChevronRight, Download, Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { PhotoItem, VideoCard } from '@/server/site/gallery';
import { hallPhoto } from '@/shared/lib/hallPhoto';
import { youtubeEmbedUrl, youtubeThumbUrl } from '@/shared/lib/siteMedia';
import { T } from '@/shared/i18n/Site';

import { newsDate } from './format';

/** Снимки альбома — сеткой «как в Pinterest» ✳ (04.12.2026, решение владельца продукта): колонки во всю ширину окна,
 *  у каждого снимка свои пропорции, без обрезки; порядок — сверху вниз по колонкам. По нажатию — просмотр на весь экран. */
export function PhotoGrid({ photos, title }: { photos: PhotoItem[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const go = (by: number) => setOpen((i) => (i === null ? i : (i + by + photos.length) % photos.length));

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open === null]);

  const photo = open === null ? null : photos[open];
  return (
    <>
      <ul className="m-0 list-none columns-2 gap-2 p-0 sm:columns-3 md:gap-3 lg:columns-4" data-testid="album-grid">
        {photos.map((p, i) => (
          <li key={p.id} className="relative mb-2 break-inside-avoid md:mb-3">
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="group block w-full cursor-pointer overflow-hidden rounded-[1.125rem] border-0 bg-sky-950/10 p-0 outline-offset-2 outline-(--pv-accent) focus-visible:outline-2"
              aria-label={p.caption || `${title}, фото ${i + 1}`}
              data-testid="album-photo-open"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или со старого сайта */}
              <img src={p.url} alt={p.caption} loading="lazy" className="block h-auto w-full transition-transform duration-300 group-hover:scale-[1.03]" />
            </button>
          </li>
        ))}
      </ul>
      <Modal.Backdrop isOpen={photo !== null} onOpenChange={(v) => !v && setOpen(null)} className="bg-black/90">
        <Modal.Container size="full">
          <Modal.Dialog className="flex h-full flex-col bg-black/95 p-0 text-white shadow-none" aria-label={title} data-testid="lightbox">
            {photo && (
              <>
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className="text-sm text-white/70 tabular-nums" data-testid="lightbox-counter">
                    {open! + 1} / {photos.length}
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    {photo.downloadable && (
                      <a
                        href={photo.url}
                        download
                        className="inline-flex h-10 items-center gap-2 rounded-full border border-white/40 px-4 text-sm font-medium text-white hover:bg-white/10"
                        data-testid="lightbox-download"
                      >
                        <Download className="size-4" aria-hidden /> <T>Скачать</T>
                      </a>
                    )}
                    <Button isIconOnly variant="ghost" aria-label="Закрыть" className="rounded-full text-white" onPress={() => setOpen(null)} data-testid="lightbox-close">
                      <X size="1.25rem" />
                    </Button>
                  </span>
                </div>
                <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 md:px-16">
                  {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или со старого сайта */}
                  <img src={photo.url} alt={photo.caption} className="size-full object-contain" data-testid="lightbox-image" />
                  {photos.length > 1 && (
                    <>
                      <Button isIconOnly variant="ghost" aria-label="Предыдущее фото" className="absolute top-1/2 left-1 -translate-y-1/2 rounded-full bg-black/40 text-white md:left-3" onPress={() => go(-1)} data-testid="lightbox-prev">
                        <ChevronLeft size="1.5rem" />
                      </Button>
                      <Button isIconOnly variant="ghost" aria-label="Следующее фото" className="absolute top-1/2 right-1 -translate-y-1/2 rounded-full bg-black/40 text-white md:right-3" onPress={() => go(1)} data-testid="lightbox-next">
                        <ChevronRight size="1.5rem" />
                      </Button>
                    </>
                  )}
                </div>
                <p className="m-0 min-h-12 px-4 py-3 text-center text-sm text-white/80" data-testid="lightbox-caption">
                  {photo.caption}
                </p>
              </>
            )}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </>
  );
}

export function VideoTile({ video }: { video: VideoCard }) {
  const [playing, setPlaying] = useState(false);
  // Нет кадра у ролика — YouTube отдаёт серую заглушку 120 px; вместо неё снимок зала, как на главной ✳ 16.12.2026.
  const [broken, setBroken] = useState(false);
  return (
    <li className="flex flex-col" data-testid="video-card" data-youtube-id={video.youtubeId}>
      <div className="relative aspect-video overflow-hidden rounded-[1.375rem] bg-sky-950">
        {playing ? (
          <iframe
            src={youtubeEmbedUrl(video.youtubeId, true)}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="absolute inset-0 size-full border-0"
            data-testid="video-iframe"
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 block size-full cursor-pointer border-0 bg-transparent p-0" aria-label={`Смотреть: ${video.title}`} data-testid="video-play">
            {/* eslint-disable-next-line @next/next/no-img-element -- кадр ролика с серверов YouTube */}
            <img
              src={broken ? hallPhoto(String(video.id)) : youtubeThumbUrl(video.youtubeId)}
              alt=""
              loading="lazy"
              className="size-full object-cover"
              onLoad={(e) => !broken && e.currentTarget.naturalWidth <= 120 && setBroken(true)}
              onError={() => setBroken(true)}
            />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-16 items-center justify-center rounded-full bg-white text-sky-950 transition group-hover:scale-110">
                <Play className="ml-1 size-7 fill-current" aria-hidden />
              </span>
            </span>
            {video.isLive && (
              <span className="absolute top-3 left-3 rounded-full bg-(--pv-second) px-3.5 py-2 text-[0.875rem] leading-none font-semibold text-(--pv-on-second)" data-testid="video-live">
                <T>Трансляция</T>
              </span>
            )}
          </button>
        )}
      </div>
      <div className="flex flex-col gap-1.5 pt-4">
        <time dateTime={video.publishedOn} className="text-[0.875rem] text-neutral-700">
          <T>{newsDate(video.publishedOn)}</T>
        </time>
        <p className="m-0 text-[1.25rem] leading-[1.2] font-medium tracking-[-0.035em] text-sky-950 md:text-[1.375rem]" data-testid="video-card-title">
          {video.title}
        </p>
      </div>
    </li>
  );
}
