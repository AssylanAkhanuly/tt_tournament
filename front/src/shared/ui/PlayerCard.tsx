'use client';

/* Карточка спортсмена — одна на приложение ✳ (24.11.2026, решение владельца
   продукта: «карточки одинаковые по всему приложению, компонентом»). Ею рисуют
   рейтинг-лист карточками (`RatingPlayerCard`), состав турнира, «Лучших по
   рейтингу» обзора и состав сборной (`RosterBoard`).

   Устройство: слева фигура (снимок или заглушка своего пола), справа место в
   листе огромной контурной цифрой фоном, фамилия, имя, регион и строка
   показателей. Подложка — один градиент на всю карточку, фигура стоит на нём же
   (прежняя персиковая колонка снята): серо-белый, у выбранной — лёгкий голубой
   бренда с голубой рамкой; текст тёмный в
   обоих состояниях. Что показывать в строке показателей и в углу (значок
   допуска) — решает вызывающий. */

import type { ReactNode } from 'react';

export type PlayerCardFact = { label: string; value: ReactNode; testId?: string };

const BASE = 'group relative flex h-36 min-w-0 overflow-hidden rounded-2xl border text-left transition-[box-shadow,border-color,background] ';
// Лёгкий голубой градиент бренда — и в покое ✳ (27.11.2026, решение владельца
// продукта: «голубой градиент по умолчанию, как раньше»); наведение — рамка и тень.
const IDLE = 'border-brand-100 bg-[linear-gradient(120deg,var(--color-brand-100),var(--card)_75%)] hover:border-brand-200 hover:shadow-md';
const ON = 'border-brand-300 bg-[linear-gradient(120deg,var(--color-brand-200),var(--card)_75%)] shadow-md shadow-brand-500/10';
/** Карточка страниц сайта ✳ 20.12.2026 (новый вид сайта): белая, фигура — на синем, как у сборной; рейтинг крупно. */
const SITE = 'h-44 cursor-pointer rounded-[1.5rem] border-transparent bg-white p-2 text-sky-950 outline-offset-2 outline-sky-950 focus-visible:outline-2 hover:shadow-[0_18px_40px_-22px_color-mix(in_srgb,var(--color-sky-950)_60%,transparent)]';

export function PlayerCard({
  figure,
  place,
  surname,
  rest,
  region,
  facts,
  selected,
  corner,
  onPress,
  onDoubleClick,
  testId,
  data,
  placeTestId,
  site = false,
}: {
  /** Фигура — `<img>` или своя разметка; кладётся в левую колонку целиком. */
  figure: ReactNode;
  /** Место в листе — контурной цифрой фоном; нет — без цифры. */
  place?: number | null;
  surname: string;
  rest: string;
  region: string;
  facts: PlayerCardFact[];
  /** Выбрана (панель справа показывает её) — `aria-pressed` и голубой градиент. */
  selected?: boolean;
  /** Значок в левом верхнем углу (допуск сборной). */
  corner?: ReactNode;
  /** Нет — карточка только показывает (рейтинг судей на сайте). */
  onPress?: () => void;
  onDoubleClick?: () => void;
  testId: string;
  /** `data-*` для проверок: `{ player: 'Иванов Иван' }` → `data-player`. */
  data?: Record<string, string>;
  placeTestId?: string;
  /** Страница сайта — своя карточка. */
  site?: boolean;
}) {
  const dataAttrs = Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => ['data-' + k, v]));
  const Tag = onPress ? 'button' : 'div';
  return (
    <Tag
      {...(onPress ? { type: 'button' as const } : {})}
      onClick={onPress}
      onDoubleClick={onDoubleClick}
      aria-pressed={selected}
      className={BASE + (site ? SITE : selected ? ON : IDLE)}
      data-testid={testId}
      {...dataAttrs}
    >
      <span className={`relative shrink-0 overflow-hidden ${site ? 'w-32 rounded-[1.125rem] bg-linear-to-b from-sky-600 to-sky-950 [&_img[src*=outline-]]:opacity-60 [&_img[src*=outline-]]:brightness-0 [&_img[src*=outline-]]:invert' : 'w-28'}`}>{figure}</span>
      {corner && <span className="absolute top-2.5 left-2.5">{corner}</span>}
      {place ? (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 left-28 flex items-center justify-end overflow-hidden pr-3">
          <span
            className={
              'font-[family-name:var(--font-jersey)] font-extrabold tracking-tighter text-[11.25rem] leading-[0.72] tracking-tight text-transparent tabular-nums select-none ' +
              (site
                ? '[-webkit-text-stroke:1.5px_color-mix(in_srgb,var(--color-sky-950)_14%,transparent)]'
                : selected
                ? '[-webkit-text-stroke:1.5px_color-mix(in_srgb,var(--color-brand-300)_60%,transparent)]'
                : '[-webkit-text-stroke:1.5px_color-mix(in_srgb,var(--color-neutral-200)_80%,transparent)]')
            }
            data-testid={placeTestId}
          >
            {place}
          </span>
        </span>
      ) : null}
      <span className="relative flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
        <span className={site ? 'truncate text-[1.3125rem] leading-[1.15] font-medium tracking-[-0.035em]' : 'truncate text-[1rem] leading-tight font-bold'}>{surname}</span>
        <span className={site ? 'truncate text-[1rem] leading-[1.25]' : 'truncate text-[0.8125rem] text-neutral-500'}>{rest}</span>
        <span className={site ? 'mt-0.5 truncate text-[0.875rem] text-neutral-700' : 'truncate text-[0.75rem] text-neutral-400'}>{region || 'Регион не указан'}</span>
        <span className={site ? 'mt-auto flex gap-x-6' : 'mt-2.5 flex gap-x-4'}>
          {facts.map((f) => (
            <span key={f.label} className="flex min-w-0 flex-col">
              <span className={site ? 'text-[0.8125rem] text-neutral-700' : 'text-[0.625rem] font-semibold tracking-wide text-neutral-400 uppercase'}>{f.label}</span>
              <span className={site ? 'truncate text-[1.375rem] leading-[1.1] font-medium tracking-[-0.04em] tabular-nums' : 'truncate text-[0.78125rem] font-medium tabular-nums'} data-testid={f.testId}>
                {f.value}
              </span>
            </span>
          ))}
        </span>
      </span>
    </Tag>
  );
}

/** Заглушка-фигура или снимок по пояс в левой колонке карточки. */
export function PlayerFigure({ src, photo = false, testId }: { src: string; photo?: boolean; testId?: string }) {
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="absolute inset-0 size-full object-cover object-top" data-testid={testId} data-photo="yes" />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      aria-hidden
      loading="lazy"
      className="absolute bottom-0 left-1/2 h-[94%] w-auto max-w-none origin-bottom -translate-x-1/2 transition-transform duration-300 group-hover:scale-[1.04]"
      data-testid={testId}
      data-photo="no"
    />
  );
}
