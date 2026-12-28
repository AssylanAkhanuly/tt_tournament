'use client';

/* Логотип партнёра ✳ 28.12.2026 (просьба владельца продукта: «сделать одного размера»). Файлы партнёров разные: у одного поля
   в полкартинки, другой обрезан вплотную, один квадратный, другой — длинной строкой; в одинаковой рамке они выходят разной
   величины. Поэтому пустые поля (прозрачные и белые) отрезаются, а сам знак рисуется так, чтобы площадь у всех была одна:
   ширина — корень из пропорции. Сплошная плашка (ADD, Qazsport) при той же площади кажется крупнее тонкого знака (ERG,
   министерство), поэтому плотные чуть меньше, редкие чуть больше — до 15 % (значение наше). Считается в браузере по самой картинке — работает и для загруженных завтра. Рамку задаёт
   родитель; пока картинка не измерена, она скрыта, а если прочитать точки нельзя (чужой адрес) — стоит как есть. */

import { useState } from 'react';

/** Знак внутри файла: доли ширины и высоты, пропорция знака и поправка на плотность. */
type Ink = { x: number; y: number; w: number; h: number; ratio: number; scale: number };
const WHOLE = { x: 0, y: 0, w: 1, h: 1 };

function measure(img: HTMLImageElement): Ink {
  const { naturalWidth: nw, naturalHeight: nh } = img;
  const whole = { ...WHOLE, ratio: nw && nh ? nw / nh : 1, scale: 1 };
  const k = Math.min(1, 300 / Math.max(nw, nh, 1));
  const canvas = document.createElement('canvas');
  const w = (canvas.width = Math.max(1, Math.round(nw * k)));
  const h = (canvas.height = Math.max(1, Math.round(nh * k)));
  let px: Uint8ClampedArray;
  try {
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, w, h);
    px = g.getImageData(0, 0, w, h).data;
  } catch {
    return whole;
  }
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  let dots = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (px[i + 3] < 30 || Math.min(px[i], px[i + 1], px[i + 2]) > 235) continue;
      dots++;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) return whole;
  const fill = dots / ((x1 - x0 + 1) * (y1 - y0 + 1));
  // Точка запаса, чтобы не срезать сглаженный край.
  [x0, y0, x1, y1] = [Math.max(0, x0 - 1), Math.max(0, y0 - 1), Math.min(w, x1 + 2), Math.min(h, y1 + 2)];
  const ink = { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h };
  return { ...ink, ratio: (ink.w * nw) / (ink.h * nh), scale: Math.min(1.15, Math.max(0.85, (0.4 / fill) ** 0.25)) };
}

/** `className` — рамка: её размер один у всех логотипов ряда. */
export function PartnerLogo({ src, alt, className }: { src: string; alt: string; className: string }) {
  const [ink, setInk] = useState<Ink | null>(null);
  const read = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth && !ink) setInk(measure(img));
  };
  const at = ink ?? { ...WHOLE, ratio: 1, scale: 1 };
  return (
    <span className={`flex items-center justify-center [container-type:size] ${className}`} data-testid="partner-logo" data-ready={!!ink}>
      <span
        className={`relative block overflow-hidden transition-opacity duration-300 ${ink ? '' : 'opacity-0'}`}
        style={{ aspectRatio: at.ratio, width: `min(100cqw, ${100 * at.ratio}cqh, ${105 * at.scale * Math.sqrt(at.ratio)}cqh)` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- логотип из хранилища или со старого сайта */}
        <img
          ref={read}
          src={src}
          alt={alt}
          onLoad={(e) => read(e.currentTarget)}
          className="absolute max-w-none"
          style={{ width: `${100 / at.w}%`, height: `${100 / at.h}%`, left: `${(-100 * at.x) / at.w}%`, top: `${(-100 * at.y) / at.h}%` }}
        />
      </span>
    </span>
  );
}
