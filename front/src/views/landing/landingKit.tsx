'use client';

import { ArrowLeft, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/* Общие части главной по образцу toulousefc.com ✳ (16.12.2026, решение владельца продукта: «скопировать образец», вся
   главная): узкая плакатная гарнитура прописными, огромные заголовки блоков по центру, жёлтые кнопки со стрелкой,
   карусель карточек со стрелками, обратный отсчёт до начала. Цвета — голубой и золотой флага (палитра Tailwind). */

import { CONDENSED } from './landingStyles';

export { COLUMN, CONDENSED, TUCK } from './landingStyles';

/** Сдвиг заголовка при прокрутке — доля его расстояния до середины экрана и пределы, px (значения наши). ✳ 16.12.2026
 *  ослаблено (просьба владельца продукта: «чуть-чуть»): вниз, под карточки, — не больше 12 px, вверх — 24 px. */
const PARALLAX = 0.08;
const PARALLAX_UP = 24;
const PARALLAX_DOWN = 12;

/** Огромный заголовок блока по центру — белый или золотой, как у образца. С параллаксом ✳ (16.12.2026, просьба
 *  владельца продукта): заголовок движется медленнее страницы — внизу экрана он глубже под карточками, к середине
 *  выходит на своё место, выше — поднимается из-за них. При «уменьшить движение» стоит. */
export function BigTitle({ children, gold = false, className = '' }: { children: ReactNode; gold?: boolean; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const place = () => {
      frame = 0;
      const r = el.parentElement!.getBoundingClientRect();
      const off = (r.top + r.height / 2 - window.innerHeight / 2) * PARALLAX;
      el.style.transform = `translate3d(0, ${Math.max(-PARALLAX_UP, Math.min(PARALLAX_DOWN, off)).toFixed(1)}px, 0)`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    place();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);
  return (
    <h2 ref={ref} className={`${CONDENSED} relative z-0 m-0 text-center text-[clamp(44px,8vw,120px)] leading-[0.9] will-change-transform ${gold ? 'text-yellow-400' : 'text-white'} ${className}`}>
      {children}
    </h2>
  );
}

/** Подзаголовок внутри панели — золотой, слева, со ссылкой «Все» рамкой справа (как «Nos joueurs · Tout voir»). */
export function PanelHead({ title, href, testId }: { title: string; href?: string; testId?: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h3 className={`${CONDENSED} m-0 text-2xl text-yellow-400 md:text-3xl`}>{title}</h3>
      {href && (
        <Link href={href} className={`${CONDENSED} rounded-md border border-white/30 px-3 py-1.5 text-xs tracking-wide text-white/80 transition hover:border-yellow-400 hover:text-yellow-400`} data-testid={testId}>
          Все
        </Link>
      )}
    </div>
  );
}

/** Жёлтая кнопка со стрелкой — «Je veux en savoir plus →». */
export function GoldButton({ href, children, testId, external = false }: { href: string; children: ReactNode; testId?: string; external?: boolean }) {
  const cls = `${CONDENSED} inline-flex h-11 items-center gap-3 rounded-xl bg-yellow-400 px-5 text-sm text-sky-950 transition hover:bg-yellow-300`;
  const body = (
    <>
      {children} <ArrowRight className="size-4" aria-hidden />
    </>
  );
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls} data-testid={testId}>
      {body}
    </a>
  ) : (
    <Link href={href} className={cls} data-testid={testId}>
      {body}
    </Link>
  );
}

/** Метка над карточкой — «Article», «Saison 1». */
export function Tag({ children, tone = 'gold' }: { children: ReactNode; tone?: 'gold' | 'red' }) {
  return (
    <span className={`${CONDENSED} inline-flex w-fit items-center rounded px-1.5 py-0.5 text-[11px] ${tone === 'gold' ? 'bg-yellow-400 text-sky-950' : 'bg-rose-600 text-white'}`}>
      {children}
    </span>
  );
}

/** Насколько панель шириной 1220 px с полями 2rem отстоит от края экрана — на столько лента выносится наружу. */
const BLEED = 'max(0px, calc((100vw - 1220px) / 2 + 2rem))';

/** Карусель карточек: лента с прокруткой и привязкой, стрелки справа снизу листают на ширину ленты. `bleed` — лента
 *  уходит за правый край панели до края экрана, как «Nos joueurs» у образца. */
export function Carousel({ children, testId, bleed = false }: { children: ReactNode; testId?: string; bleed?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const update = () => {
    const el = ref.current;
    if (el) setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  };
  useEffect(update, []);
  const go = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <div className="flex flex-col gap-4">
      <div
        ref={ref}
        onScroll={update}
        className="flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:scroll-px-8 md:gap-4 md:px-8 [&::-webkit-scrollbar]:hidden"
        // Лента в панели уходит за оба её края до краёв экрана ✳ 16.12.2026: прокрученные карточки не обрезаются по
        // краю панели; первая карточка в покое стоит там же, где стояла (отступ = вынос + поле панели).
        style={bleed ? { marginInline: `calc(-1 * ${BLEED})`, paddingInline: `calc(${BLEED} + 2rem)`, scrollPaddingInline: `calc(${BLEED} + 2rem)` } : undefined}
        data-testid={testId}
      >
        {children}
      </div>
      <div className="flex justify-end gap-3 px-4 md:px-8">
        <button type="button" aria-label="Назад" disabled={edge.start} onClick={() => go(-1)} className="text-yellow-400 transition disabled:opacity-30">
          <ArrowLeft className="size-6" aria-hidden />
        </button>
        <button type="button" aria-label="Вперёд" disabled={edge.end} onClick={() => go(1)} className="text-yellow-400 transition disabled:opacity-30">
          <ArrowRight className="size-6" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** Обратный отсчёт «Начнётся через 2Д:6Ч:4МИН» — как «Débute dans» у образца; началось — «Идёт». */
export function Countdown({ at, className = '' }: { at: string | null; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  // Время — только в браузере (на сервере отсчёта нет, иначе разметка разойдётся); первый тик — сразу после монтирования.
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 30_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);
  if (!at || now === null) return null;
  const left = new Date(at).getTime() - now;
  if (left <= 0) return <span className={`${CONDENSED} text-yellow-400 ${className}`}>Идёт</span>;
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  return (
    <span className={`flex flex-col items-center ${className}`}>
      <span className={`${CONDENSED} text-xs text-white/80`}>Начнётся через</span>
      <span className={`${CONDENSED} text-xl text-yellow-400 tabular-nums`}>{`${d}Д:${h}Ч:${m}МИН`}</span>
    </span>
  );
}
