'use client';

import { useState, type ReactNode } from 'react';

/* Обложка новости ✳ (12.12.2026, просьба владельца продукта: «снимок во всю ширину, текст — поверх; назад — в углу»).
   Снимок во всю ширину окна, снизу темнеет под заголовок. Афиши и расписания (выше, чем шире) в такой полосе обрезаны, а
   в них сам текст — поэтому целиком они ещё раз стоят в начале статьи (`WholeCover`). */

export function NewsCover({ src, back, children }: { src: string; back: ReactNode; children: ReactNode }) {
  return (
    // ✳ 16.12.2026 тёмная страница: обложка — скруглённой карточкой в колонке сайта (как у главной), шторка тёмно-синяя.
    <section className="relative isolate mx-2 flex min-h-[26rem] flex-col justify-between overflow-hidden rounded-[28px] bg-sky-900 text-white md:mx-6 md:min-h-[36rem] md:rounded-[40px]" data-testid="news-hero">
      {/* eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта */}
      <img src={src} alt="" className="absolute inset-0 -z-20 size-full object-cover" data-testid="news-article-cover" />
      <span
        className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-sky-950)_94%,transparent)_0%,color-mix(in_srgb,var(--color-sky-950)_72%,transparent)_38%,color-mix(in_srgb,var(--color-sky-950)_25%,transparent)_75%,color-mix(in_srgb,var(--color-sky-950)_45%,transparent)_100%)]"
        aria-hidden
      />
      <div className="mx-auto w-full max-w-[1448px] px-5 pt-5 md:px-8 md:pt-7 xl:px-16">{back}</div>
      <div className="mx-auto flex w-full max-w-[1448px] flex-col gap-4 px-5 pt-16 pb-8 md:px-8 md:pb-12 xl:px-16">{children}</div>
    </section>
  );
}

/** Афиша целиком: показывается, только если снимок заметно выше обычного кадра. */
export function WholeCover({ src }: { src: string }) {
  const [tall, setTall] = useState(false);
  const measure = (el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth) setTall(el.naturalHeight > el.naturalWidth * 0.9);
  };
  return (
    // eslint-disable-next-line @next/next/no-img-element -- та же обложка, уже в кеше браузера
    <img ref={measure} onLoad={(e) => measure(e.currentTarget)} src={src} alt="" className={tall ? 'mb-8 block h-auto w-full rounded-2xl' : 'hidden'} data-testid="news-article-poster" />
  );
}
