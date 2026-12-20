/* Цветовые схемы варианта 1 на выбор ✳ (20.12.2026, вопрос владельца продукта: «все ли варианты брендбука взяты?»):
   `/preview/1?c=1…7` — ровно семь сочетаний брендбука, 1–4 со стр. 10, 5–7 со стр. 12. Сочетание — тёмно-синий с голубым
   (у шестого — с серым), два цвета и «кружок». Что чему на странице — наше: `accent` — крупные карточки, `second` —
   плитки рядом, `mark` — слова в тексте, `pair` — кольцо рейтинга. Фон — песочный или светло-голубой, когда они в
   сочетании есть; у 5–7 светлого цвета нет — фон светло-серый, наш. Узора нет (просьба владельца продукта). */

import type { CSSProperties } from 'react';

type Paint = readonly [fill: string, text: string];
type Theme = { page: string; accent: Paint; second: Paint; mark: Paint; pair: string };

const NAVY = 'var(--color-sky-950)';
/* Имена переменных — целиком: собранное из частей Tailwind не видит и выбрасывает цвет из сборки. */
const LIGHT = 'var(--color-neutral-100)';
const CYAN = 'var(--color-sky-400)';
const GREY = 'var(--color-neutral-600)';

const SAND: Paint = ['var(--color-qtt-sand)', NAVY];
const PEACH: Paint = ['var(--color-qtt-peach)', NAVY];
const LIME: Paint = ['var(--color-qtt-lime)', NAVY];
const STEEL: Paint = ['var(--color-qtt-steel)', NAVY];
const CORAL: Paint = ['var(--color-qtt-coral)', NAVY];
const TEAL: Paint = ['var(--color-qtt-teal)', 'white'];
const PLUM: Paint = ['var(--color-qtt-plum)', 'white'];
const VIOLET: Paint = ['var(--color-qtt-violet)', 'white'];
const LILAC: Paint = ['var(--color-qtt-lilac)', 'white'];
const BLUE: Paint = ['var(--color-qtt-blue)', 'white'];

export const THEMES: Theme[] = [
  { page: SAND[0], accent: TEAL, second: PEACH, mark: PEACH, pair: CYAN },
  { page: SAND[0], accent: PLUM, second: PEACH, mark: PEACH, pair: CYAN },
  { page: 'var(--color-qtt-sky)', accent: PLUM, second: SAND, mark: SAND, pair: CYAN },
  { page: SAND[0], accent: VIOLET, second: PEACH, mark: PEACH, pair: CYAN },
  { page: LIGHT, accent: LILAC, second: LIME, mark: BLUE, pair: CYAN },
  { page: LIGHT, accent: BLUE, second: LILAC, mark: LIME, pair: GREY },
  { page: LIGHT, accent: LIME, second: STEEL, mark: CORAL, pair: CYAN },
];

export const themeStyle = (t: Theme) =>
  ({
    '--pv-page': t.page,
    '--pv-pair': t.pair,
    '--pv-accent': t.accent[0],
    // Подсказка под мышью на белом: светлым акцентом текст не читается — тогда тёмно-синий.
    '--pv-hover': t.accent[1] === 'white' ? t.accent[0] : NAVY,
    '--pv-on': t.accent[1],
    '--pv-second': t.second[0],
    '--pv-on-second': t.second[1],
    '--pv-mark': t.mark[0],
    '--pv-on-mark': t.mark[1],
  }) as CSSProperties;
