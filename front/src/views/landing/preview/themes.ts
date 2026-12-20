/* Цветовые схемы варианта 1 на выбор ✳ (20.12.2026, вопрос владельца продукта: «дай все варианты»): `/preview/1?c=1…8`.
   Все цвета — брендбука (стр. 9–11) через токены; схема — фон страницы, акцент (крупные карточки) и выделение (слова
   в тексте). Узора на фоне нет (просьба владельца продукта: «только палитра»). Выбранная станет единственной. */

import type { CSSProperties } from 'react';

type Theme = { page: string; accent: string; on: string; mark: string; onMark: string };

const NAVY = 'var(--color-sky-950)';
const WHITE = 'white';
const SAND = 'var(--color-qtt-sand)';
const CORAL = 'var(--color-qtt-coral)';
const PEACH = 'var(--color-qtt-peach)';
const TEAL = 'var(--color-qtt-teal)';
const PLUM = 'var(--color-qtt-plum)';
const VIOLET = 'var(--color-qtt-violet)';

export const THEMES: Theme[] = [
  { page: 'var(--color-neutral-100)', accent: CORAL, on: NAVY, mark: TEAL, onMark: WHITE },
  { page: SAND, accent: CORAL, on: NAVY, mark: NAVY, onMark: WHITE },
  { page: SAND, accent: TEAL, on: WHITE, mark: PEACH, onMark: NAVY },
  { page: SAND, accent: PLUM, on: WHITE, mark: PEACH, onMark: NAVY },
  { page: SAND, accent: VIOLET, on: WHITE, mark: PEACH, onMark: NAVY },
  { page: SAND, accent: NAVY, on: WHITE, mark: PEACH, onMark: NAVY },
  { page: 'color-mix(in srgb, var(--color-qtt-sky) 38%, white)', accent: PLUM, on: WHITE, mark: NAVY, onMark: WHITE },
  { page: 'var(--color-sky-50)', accent: 'var(--color-sky-400)', on: NAVY, mark: NAVY, onMark: WHITE },
];

export const themeStyle = (t: Theme) =>
  ({ '--pv-page': t.page, '--pv-accent': t.accent, '--pv-on': t.on, '--pv-mark': t.mark, '--pv-on-mark': t.onMark }) as CSSProperties;
