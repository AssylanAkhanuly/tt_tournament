'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

/* Первый экран главной ✳ (16.12.2026, просьбы владельца продукта; образец — «Athletic Website Design for Sports Clubs»,
   dribbble.com/shots/27602704). Снимок игрока сборной на весь экран, поверх — огромное «КАЗАХСТАН» (Oswald) и
   рукописное «настольный теннис» оранжевым (Caveat), а над словом снова игрок — «выход из кадра», как голова
   волейболистки над «VOLLEYBALL» у образца. Третий слой — тот же снимок с прозрачным фоном того же размера и с тем же
   кадрированием, поэтому он ложится пиксель в пиксель, и край выреза виден только там, где игрок заходит на слово.
   Текста — только имя игрока (просьба владельца продукта: «много текста — убрать»); цифр, ближайшего турнира и
   переключателя игроков нет, игроки сменяются сами раз в 7 с (значение наше). Шапка над снимком — `SiteHeader`.

   Цвета — не брендбук QTT (решение владельца продукта 16.12.2026): оранжевый мяча, белый, почти чёрный (`zinc`).
   Снимки — WTT Contender Almaty 2026, 1024 px с Flickr WTT (`wttglobal`), без обработки; вырез — `rembg`
   (isnet-general-use), файлы — `public/landing/hero/<игрок>.webp` и `<игрок>-cut.webp`; права — SITE.md. */

type HeroPlayer = { key: string; name: string; focus: string };

/** Кто на первом экране; `focus` — какая часть снимка остаётся в кадре. Новый игрок — строка здесь и два файла. */
const PLAYERS: HeroPlayer[] = [
  { key: 'gerassimenko', name: 'Кирилл Герасименко', focus: '44% 28%' },
  { key: 'torshayeva', name: 'Гузель Торшаева', focus: '60% 24%' },
  { key: 'kenzhigulov', name: 'Айдос Кенжигулов', focus: '58% 28%' },
  { key: 'akasheva', name: 'Зауреш Акашева', focus: '42% 28%' },
];

const SECONDS = 7;

const photo = (key: string, cut = false) => `/landing/hero/${key}${cut ? '-cut' : ''}.webp`;

/** Слой снимков: все игроки друг на друге, виден текущий. `cut` — слой выреза поверх слова. */
function Layer({ index, cut = false }: { index: number; cut?: boolean }) {
  return PLAYERS.map((p, i) => (
    <img
      key={p.key}
      src={photo(p.key, cut)}
      alt={!cut && i === index ? p.name : ''}
      aria-hidden={cut || i !== index}
      fetchPriority={i === 0 ? 'high' : 'low'}
      style={{ objectPosition: p.focus }}
      className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 ${i === index ? 'opacity-100' : 'opacity-0'}`}
      data-testid={!cut && i === index ? 'hero-photo' : undefined}
    />
  ));
}

/** Заголовок первого экрана. Рисуется дважды: под вырезом — большое слово, над вырезом — рукописное (раскладка одна,
 *  поэтому слои совпадают). */
function Title({ accentOnly = false }: { accentOnly?: boolean }) {
  const Tag = accentOnly ? 'div' : 'h1';
  return (
    <Tag className="absolute inset-x-0 top-[20%] m-0 px-3 text-center md:top-[15%]" aria-hidden={accentOnly || undefined}>
      <span className="relative inline-block">
        <span className={`block font-[family-name:var(--font-poster)] text-[clamp(52px,19vw,320px)] leading-[0.8] font-bold tracking-[-0.01em] uppercase ${accentOnly ? 'invisible' : ''}`}>
          Казахстан
        </span>
        <span className={`absolute -bottom-[0.32em] left-[2%] -rotate-6 font-[family-name:var(--font-script)] text-[clamp(28px,6.4vw,108px)] leading-none text-orange-500 [paint-order:stroke_fill] [-webkit-text-stroke:0.12em_var(--color-white)] ${accentOnly ? '' : 'invisible'}`}>
          настольный теннис
        </span>
      </span>
    </Tag>
  );
}

export function PlayerHero() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % PLAYERS.length), SECONDS * 1000);
    return () => window.clearTimeout(id);
  }, [index]);
  const player = PLAYERS[index];
  return (
    <section className="relative isolate h-[100svh] min-h-[560px] overflow-hidden bg-zinc-950 text-white" data-testid="player-hero">
      <Layer index={index} />
      {/* Притемнение сверху (под шапку) и снизу (под имя). */}
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--color-zinc-950)_45%,transparent),transparent_30%,transparent_65%,color-mix(in_srgb,var(--color-zinc-950)_70%,transparent))]" aria-hidden />

      {/* Слово за игроком. */}
      <Title />

      {/* Игрок поверх слова — тот же снимок без фона. */}
      <Layer index={index} cut />

      {/* Рукописное слово — поверх игрока, как «Beach» у образца: та же раскладка, большое слово невидимо. */}
      <Title accentOnly />

      <Link
        key={player.key}
        href="/teams"
        className="absolute bottom-8 left-5 font-[family-name:var(--font-poster)] text-3xl leading-none font-bold uppercase transition-colors hover:text-orange-400 md:bottom-12 md:left-12 md:text-5xl"
        data-testid="hero-name"
      >
        {player.name}
      </Link>
      <span className="absolute right-5 bottom-3 text-[11px] text-white/50 md:right-12 md:bottom-12">Фото: WTT</span>
    </section>
  );
}
