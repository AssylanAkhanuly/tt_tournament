'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';

/* Первый экран главной ✳ (16.12.2026, просьбы владельца продукта; образец — «Athletic Website Design for Sports Clubs»,
   dribbble.com/shots/27602704). Снимок игрока сборной на весь экран, поверх — огромное «КАЗАХСТАН» (Oswald), над
   словом снова игрок — «выход из кадра», как голова волейболистки над «VOLLEYBALL» у образца, и рукописное
   «настольный теннис» оранжевым (Caveat) поверх всего. Третий слой — тот же снимок с прозрачным фоном того же размера и
   с тем же кадрированием: он ложится пиксель в пиксель, край выреза виден только там, где игрок заходит на слово.

   Движение ✳ (16.12.2026, «не цепляет»): при каждом игроке буквы слова поднимаются по одной, рукописное слово
   выкатывается, имя выезжает снизу; снимок с вырезом медленно наезжает вместе («камера»); слово уходит от курсора, а
   игрок стоит — глубина без двоения (снимок и вырез двигаются только вместе); при прокрутке слово уходит вверх и
   гаснет, снимок наезжает сильнее; тонкая оранжевая полоска внизу заполняется до смены игрока. При «уменьшить
   движение» всё стоит. Текста — только имя игрока и «Фото: WTT»; игроки сменяются сами раз в 7 с (значение наше).

   Цвета — не брендбук QTT (решение владельца продукта 16.12.2026). Снимки — WTT Contender Almaty 2026, 1024 px с Flickr
   WTT (`wttglobal`), вырез — `rembg` (isnet-general-use), файлы — `public/landing/hero/<игрок>.webp` и
   `<игрок>-cut.webp`; права — SITE.md. */

type HeroPlayer = { key: string; name: string; focus: string };

/** Кто на первом экране; `focus` — какая часть снимка остаётся в кадре. Новый игрок — строка здесь и два файла. */
const PLAYERS: HeroPlayer[] = [
  { key: 'gerassimenko', name: 'Кирилл Герасименко', focus: '44% 28%' },
  { key: 'torshayeva', name: 'Гузель Торшаева', focus: '60% 24%' },
  { key: 'kenzhigulov', name: 'Айдос Кенжигулов', focus: '58% 28%' },
  { key: 'akasheva', name: 'Зауреш Акашева', focus: '42% 28%' },
];

/** Секунд на игрока; то же число — `hero-clock` во входе Tailwind (наезд снимка и полоска). */
const SECONDS = 7;
const WORD = 'Казахстан';

const photo = (key: string, cut = false) => `/landing/hero/${key}${cut ? '-cut' : ''}.webp`;

/** Слой снимков: виден текущий игрок, остальные — под ним для плавной смены. `cut` — вырез поверх слова. Наезд
 *  «камеры» — у обоих слоёв одной анимацией с одного кадра (ключ — игрок), поэтому вырез не съезжает со снимка. */
function Layer({ index, cut = false }: { index: number; cut?: boolean }) {
  return (
    <div className="absolute inset-0 origin-center scale-[calc(1+var(--sy)*0.12)] motion-reduce:scale-100">
      {PLAYERS.map((p, i) => (
        <img
          key={i === index ? `${p.key}-on` : p.key}
          src={photo(p.key, cut)}
          alt={!cut && i === index ? p.name : ''}
          aria-hidden={cut || i !== index}
          fetchPriority={i === 0 ? 'high' : 'low'}
          style={{ objectPosition: p.focus }}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 ${i === index ? 'animate-hero-push opacity-100 motion-reduce:animate-none' : 'scale-[1.07] opacity-0 motion-reduce:scale-100'}`}
          data-testid={!cut && i === index ? 'hero-photo' : undefined}
        />
      ))}
    </div>
  );
}

/** Заголовок первого экрана. Рисуется дважды: под вырезом — большое слово, над вырезом — рукописное (раскладка одна,
 *  поэтому слои совпадают). Слово уходит от курсора и вверх при прокрутке; рукописное — сильнее, оно «ближе». */
function Title({ index, accentOnly = false }: { index: number; accentOnly?: boolean }) {
  const Tag = accentOnly ? 'div' : 'h1';
  const depth = accentOnly ? 40 : 22;
  return (
    <Tag
      className="absolute inset-x-0 top-[20%] m-0 px-3 text-center opacity-[calc(1-var(--sy)*1.4)] md:top-[15%] motion-reduce:transform-none"
      style={{ transform: `translate3d(calc(var(--mx) * ${-depth}px), calc(var(--my) * ${-depth * 0.6}px - var(--sy) * 180px), 0)` }}
      aria-hidden={accentOnly || undefined}
    >
      <span className="relative inline-block">
        <span
          key={`word-${index}`}
          className={`flex font-[family-name:var(--font-poster)] text-[clamp(52px,19vw,320px)] leading-[0.8] font-bold tracking-[-0.01em] uppercase ${accentOnly ? 'invisible' : ''}`}
          aria-label={accentOnly ? undefined : WORD}
        >
          {[...WORD].map((ch, i) => (
            <span key={i} className="inline-block animate-hero-letter motion-reduce:animate-none" style={{ animationDelay: `${i * 55}ms` }} aria-hidden>
              {ch}
            </span>
          ))}
        </span>
        <span
          key={`accent-${index}`}
          className={`absolute -bottom-[0.32em] left-[2%] origin-left -rotate-6 animate-hero-accent font-[family-name:var(--font-script)] text-[clamp(28px,6.4vw,108px)] leading-none text-orange-500 [animation-delay:520ms] [paint-order:stroke_fill] [-webkit-text-stroke:0.12em_var(--color-white)] motion-reduce:animate-none ${accentOnly ? '' : 'invisible'}`}
        >
          настольный теннис
        </span>
      </span>
    </Tag>
  );
}

export function PlayerHero() {
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % PLAYERS.length), SECONDS * 1000);
    return () => window.clearTimeout(id);
  }, [index]);
  // Курсор и прокрутка — в переменные `--mx`, `--my` (−1…1) и `--sy` (0…1) на секции; кадр — не чаще отрисовки.
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const set = (k: string, v: number) => el.style.setProperty(k, v.toFixed(3));
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        set('--mx', (e.clientX / window.innerWidth) * 2 - 1);
        set('--my', (e.clientY / window.innerHeight) * 2 - 1);
      });
    };
    const onScroll = () => set('--sy', Math.min(1, Math.max(0, window.scrollY / el.offsetHeight)));
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  const player = PLAYERS[index];
  return (
    <section
      ref={ref}
      className="hero-clock relative isolate h-[100svh] min-h-[560px] overflow-hidden bg-zinc-950 text-white"
      style={{ '--mx': 0, '--my': 0, '--sy': 0 } as CSSProperties}
      data-testid="player-hero"
    >
      <Layer index={index} />
      {/* Притемнение сверху (под шапку) и снизу (под имя). */}
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--color-zinc-950)_45%,transparent),transparent_30%,transparent_65%,color-mix(in_srgb,var(--color-zinc-950)_70%,transparent))]" aria-hidden />

      {/* Слово за игроком. */}
      <Title index={index} />
      {/* Игрок поверх слова — тот же снимок без фона. */}
      <Layer index={index} cut />
      {/* Рукописное слово — поверх игрока, как «Beach» у образца. */}
      <Title index={index} accentOnly />

      <div className="absolute bottom-8 left-5 overflow-hidden md:bottom-12 md:left-12">
        <Link
          key={player.key}
          href="/teams"
          className="block animate-hero-name font-[family-name:var(--font-poster)] text-3xl leading-none font-bold uppercase transition-colors [animation-delay:350ms] hover:text-orange-400 md:text-5xl motion-reduce:animate-none"
          data-testid="hero-name"
        >
          {player.name}
        </Link>
      </div>
      <span className="absolute right-5 bottom-3 text-[11px] text-white/50 md:right-12 md:bottom-12">Фото: WTT</span>
      {/* Сколько осталось до следующего игрока. */}
      <span key={`progress-${index}`} className="absolute inset-x-0 bottom-0 h-1 origin-left animate-hero-progress bg-orange-500 motion-reduce:hidden" aria-hidden />
    </section>
  );
}
