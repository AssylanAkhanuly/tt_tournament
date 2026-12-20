'use client';

import { useEffect, useRef, useState } from 'react';

import { FILL } from './courtStyles';

/* eslint-disable @next/next/no-img-element -- обложка из хранилища или со старого сайта */

/** Уже этого снимок — афиша: в кадре он целиком, на своей же размытой подложке. Шире — фото, заполняет кадр. */
const POSTER = 0.85;

/** Обложка новости любой формы: у федерации это и квадратные, и высокие афиши, и фото. */
export function Cover({ src, className, eager = false }: { src: string; className: string; eager?: boolean }) {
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
