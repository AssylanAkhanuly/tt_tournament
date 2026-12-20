'use client';

/* Галерея ✳ 20.12.2026 (просьба владельца продукта: «переделай»; образец — «Explore Museum», Emon Hasan, Dribbble): обложки
   последних альбомов стоят дугой, как стена зала вокруг зрителя. Середина — выбранный альбом: его название ниже, щелчок
   открывает. Сосед по щелчку встаёт в середину; листают и стрелками, и пальцем. Обложки — в середине кадра, без текста. */

import Link from 'next/link';
import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';

import { newsDate } from '../format';
import { Arrows, FILL, H2, H2_SIZE, WIDE } from './courtKit';
import type { DesignProps } from './parts';

type Album = DesignProps['data']['media']['albums'][number];

/** Место обложки на дуге по удалению от середины: сдвиг и глубина в единицах `--u`, поворот в градусах. */
const ARC = [
  { x: 0, z: -40, turn: 0 },
  { x: 292, z: 0, turn: 15 },
  { x: 556, z: 84, turn: 31 },
  { x: 772, z: 210, turn: 47 },
  { x: 930, z: 340, turn: 60 },
];
/** Дальше этого обложки за краем окна: там они меняют сторону, поэтому погашены. */
const SEEN = 3;
/** Сколько обложек нужно, чтобы дуга была полной; альбомов меньше — идут вторым кругом. */
const FULL = 9;
const SWIPE = 40;

const unit = (v: number) => `calc(var(--u) * ${v})`;

export function Gallery({ data }: DesignProps) {
  const albums = data.media.albums.filter((a): a is Album & { cover: string } => !!a.cover);
  const wall = albums.length > 1 ? Array.from({ length: Math.ceil(FULL / albums.length) }, () => albums).flat() : albums;
  const [pos, setPos] = useState(0);
  const from = useRef<number | null>(null);
  const swiped = useRef(false);
  if (!albums.length) return null;
  const n = wall.length;
  const current = wall[((pos % n) + n) % n];
  const offset = (i: number) => {
    const d = (((i - pos) % n) + n) % n;
    return d > n / 2 ? d - n : d;
  };
  const up = (e: PointerEvent) => {
    const dx = from.current === null ? 0 : e.clientX - from.current;
    from.current = null;
    if (Math.abs(dx) < SWIPE || n < 2) return;
    swiped.current = true;
    setPos((p) => p - Math.sign(dx));
  };
  return (
    <section className={`${WIDE} overflow-hidden pt-16 md:pt-28`} data-testid="preview-gallery">
      <h2 className={`${H2} ${H2_SIZE} text-center`}>Галерея</h2>
      <div
        className="relative mt-6 h-[calc(var(--u)*520)] touch-pan-y select-none [--u:clamp(.8px,100vw/1440,1.35px)] [perspective:calc(var(--u)*1150)] md:mt-8"
        role="group"
        aria-label="Альбомы"
        onPointerDown={(e) => {
          from.current = e.clientX;
          swiped.current = false;
        }}
        onPointerUp={up}
        onPointerCancel={() => {
          from.current = null;
        }}
        data-testid="preview-albums"
      >
        {wall.map((a, i) => {
          const d = offset(i);
          const far = Math.abs(d);
          const at = ARC[Math.min(far, ARC.length - 1)];
          const side = Math.sign(d);
          const seen = far <= SEEN;
          const style: CSSProperties = { transform: `translate(-50%, -50%) translateX(${unit(side * at.x)}) translateZ(${unit(at.z)}) rotateY(${-side * at.turn}deg)`, opacity: seen ? 1 : 0, pointerEvents: seen ? undefined : 'none' };
          return (
            <Link
              key={i}
              href={`/gallery/${a.slug}`}
              draggable={false}
              tabIndex={d ? -1 : undefined}
              aria-hidden={d ? true : undefined}
              aria-label={a.title}
              onClick={(e) => {
                if (!d && !swiped.current) return;
                e.preventDefault();
                if (!swiped.current) setPos((p) => p + d);
              }}
              style={style}
              className="absolute top-1/2 left-1/2 block h-[calc(var(--u)*430)] w-[calc(var(--u)*286)] overflow-hidden rounded-[20px] bg-sky-950 outline-offset-4 outline-(--pv-accent) transition-[transform,opacity] duration-600 ease-out focus-visible:outline-2 motion-reduce:transition-none"
              data-testid="preview-album"
              data-offset={d}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта */}
              <img src={a.cover} alt="" draggable={false} className={`${FILL} object-[50%_35%]`} />
            </Link>
          );
        })}
      </div>
      <div className="mx-auto mt-6 flex max-w-[46rem] flex-col items-center gap-6 px-5 text-center md:mt-8">
        <div className="flex min-h-[6.5rem] flex-col items-center gap-2 md:min-h-[6.25rem]" aria-live="polite" data-testid="preview-album-current">
          <Link href={`/gallery/${current.slug}`} className="line-clamp-2 pb-0.5 text-[22px] leading-[1.18] font-medium tracking-[-0.035em] text-balance text-sky-950 decoration-1 underline-offset-4 hover:underline md:text-[28px]">{current.title}</Link>
          <span className="text-[15px] text-neutral-700">{newsDate(current.eventOn)} · {current.photos} фото</span>
        </div>
        <div className="flex items-center gap-3">
          {n > 1 && <Arrows onStep={(d) => setPos((p) => p + d)} testId="preview-albums-arrows"><AllAlbums /></Arrows>}
          {n < 2 && <AllAlbums />}
        </div>
      </div>
    </section>
  );
}

const AllAlbums = () => <Link href="/gallery" className="inline-flex h-11 items-center rounded-full bg-sky-950 px-6 text-[15px] font-medium text-white outline-offset-2 outline-sky-950 transition-colors hover:bg-sky-900 focus-visible:outline-2">Все альбомы</Link>;
