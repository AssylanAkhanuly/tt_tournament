import type { MediaBlock } from '@/server/site/mediaBlock';

import { AlbumTile } from './GalleryViews';
import { VideoTile } from './GalleryClient';
import { SectionHead } from './SectionHead';

/* Медиа на главной ✳ (03.12.2026, «ТЗ новый сайт» §4: «фото и медиа материалы», «видео трансляции с официального
   youtube канала»; SITE.md «Документы и галерея»). «Галерея» — как у ttfrk.kz: три последних альбома широкими
   плитками впритык (камера, дата, название), «Вся галерея ›». «Видео» — три последних ролика, плеер — по нажатию.
   Данные — `server/site/mediaBlock.ts`. Пусто — блока нет. */

export function MediaSections({ data }: { data: MediaBlock }) {
  return (
    <>
      {data.albums.length > 0 && (
        <section id="gallery" className="scroll-mt-16 bg-white" data-testid="site-gallery-block">
          <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
            <SectionHead title="Галерея" href="/gallery" link="Вся галерея" testId="gallery-all" />
            <ul className="m-0 mt-8 grid list-none gap-1.5 p-0 sm:grid-cols-3">
              {data.albums.map((a) => (
                <AlbumTile key={a.slug} a={a} />
              ))}
            </ul>
          </div>
        </section>
      )}
      {data.videos.length > 0 && (
        <section id="video" className="scroll-mt-16 bg-neutral-50" data-testid="site-video-block">
          <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
            <SectionHead title="Видео" href="/gallery?view=video" link="Все видео" testId="video-all" />
            <ul className="m-0 mt-8 grid list-none gap-x-4 gap-y-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {data.videos.map((v) => (
                <VideoTile key={v.id} video={v} />
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
