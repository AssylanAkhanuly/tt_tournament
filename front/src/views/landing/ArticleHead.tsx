'use client';

/* Верх страницы новости ✳ 28.12.2026 (владелец продукта выбрал образец из пяти: новости федерации бадминтона Англии,
   badmintonengland.co.uk/news): обложка от края до края сразу под шапкой, заголовок и дата — на ней внизу, по левому краю колонки
   текста; ниже — «поделиться» справа и текст прямо на фоне страницы, без листа. Цвета и гарнитура — сайта. */

import { Check, Link2, MessageCircle, Send } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { FILL, WIDE } from './court/courtStyles';
import { useSiteText } from '@/shared/i18n/Site';

/* eslint-disable @next/next/no-img-element -- обложка из хранилища или со старого сайта */

/** Колонка новости: заголовок на обложке и текст под ней — по одному левому краю. */
export const COLUMN = 'mx-auto w-full max-w-[50rem] px-5 md:px-8';

/** Уже этого (ширина к высоте) обложка — афиша, расписание, квадрат: целиком на своей размытой подложке — в кадре её текст обрезался бы.
 *  Шире — фото: заполняет кадр. Порог наш. */
const POSTER = 1.2;

export function ArticleHero({ cover, title, children }: { cover: string | null; title: string; children: ReactNode }) {
  const img = useRef<HTMLImageElement>(null);
  const [shape, setShape] = useState<'photo' | 'poster' | null>(null);
  const measure = () => {
    const i = img.current;
    if (i?.naturalWidth) setShape(i.naturalWidth / i.naturalHeight < POSTER ? 'poster' : 'photo');
  };
  // Снимок мог загрузиться раньше, чем страница ожила, — тогда `onLoad` уже не придёт.
  useEffect(() => {
    const id = window.setTimeout(measure, 0);
    return () => window.clearTimeout(id);
  }, []);
  const poster = shape === 'poster';
  return (
    <div className={`relative isolate flex flex-col justify-end overflow-hidden bg-sky-950 text-white -mt-2 md:-mt-3 ${WIDE} ${cover ? 'min-h-[26rem] md:min-h-[min(46rem,calc(100svh-9rem))]' : 'min-h-[15rem] md:min-h-[22rem]'}`} data-testid="news-article-hero">
      {!cover && <span className="absolute inset-0 -z-10 bg-[url('/landing/pattern.svg')] bg-[length:140%_auto] bg-center opacity-[0.13]" aria-hidden />}
      {cover && poster && <img src={cover} alt="" className={`${FILL} -z-20 scale-125 blur-2xl`} />}
      {cover && (
        <img
          ref={img}
          src={cover}
          alt=""
          fetchPriority="high"
          onLoad={measure}
          className={
            poster
              ? 'mx-auto mt-5 block max-h-[28rem] w-auto max-w-[calc(100%-2.5rem)] md:absolute md:top-8 md:right-8 md:mt-0 md:h-[calc(100%-4rem)] md:max-h-none md:max-w-[42%] md:object-contain md:object-right xl:right-16'
              : `${FILL} -z-20 object-[50%_25%]`
          }
          data-testid="news-article-cover"
          data-shape={shape}
        />
      )}
      {cover && <span className="absolute inset-0 -z-10 bg-linear-to-t from-sky-950 from-5% via-sky-950/45 via-40% to-transparent to-75%" aria-hidden />}
      <div className="px-2 pt-8 pb-7 md:px-3 md:pb-12"><div className={COLUMN}>
        <div className={poster ? 'md:max-w-[min(100%,calc(58vw-max(2rem,(100vw-46rem)/2)-4rem))] xl:max-w-[calc(58vw-(100vw-46rem)/2-6rem)]' : ''}>
          <h1 className="m-0 text-[1.75rem] leading-[1.12] font-semibold tracking-[-0.035em] text-balance break-words md:text-[2.75rem]" data-testid="site-page-title">{title}</h1>
          <p className="m-0 mt-3 text-[0.875rem] text-white/85 md:mt-4 md:text-[0.9375rem]">{children}</p>
        </div>
      </div></div>
    </div>
  );
}

const SHARE = 'flex size-10 cursor-pointer items-center justify-center rounded-full bg-sky-950 text-white outline-offset-2 outline-sky-950 transition-colors hover:bg-(--pv-accent) hover:text-(--pv-on) focus-visible:outline-2 [&>svg]:size-4.5';

/** «Поделиться»: Telegram, WhatsApp, скопировать ссылку. */
export function ArticleShare({ title }: { title: string }) {
  const tr = useSiteText();
  const [copied, setCopied] = useState(false);
  const open = (to: (url: string) => string) => window.open(to(window.location.origin + window.location.pathname), '_blank', 'noopener,noreferrer');
  const copy = async () => {
    await navigator.clipboard.writeText(window.location.origin + window.location.pathname);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="flex gap-2" data-testid="news-share">
      <button type="button" title="Telegram" aria-label={tr('Поделиться в Telegram')} className={SHARE} onClick={() => open((u) => `https://t.me/share/url?url=${encodeURIComponent(u)}&text=${encodeURIComponent(title)}`)}><Send aria-hidden /></button>
      <button type="button" title="WhatsApp" aria-label={tr('Поделиться в WhatsApp')} className={SHARE} onClick={() => open((u) => `https://wa.me/?text=${encodeURIComponent(title + ' ' + u)}`)}><MessageCircle aria-hidden /></button>
      <button type="button" title={tr(copied ? 'Скопировано' : 'Скопировать ссылку')} aria-label={tr(copied ? 'Скопировано' : 'Скопировать ссылку')} className={SHARE} onClick={() => void copy()} data-testid="news-share-copy">{copied ? <Check aria-hidden /> : <Link2 aria-hidden />}</button>
    </div>
  );
}
