/* Общие детали кабинетов ✳ 16.12.2026 (просьба владельца продукта: «формы — одинаково по всей платформе»; ✳ 21.12.2026 — в
   новом виде сайта, SITE.md «Сайт в новом виде»). Без 'use client': строки и разметка без состояния годятся и серверным
   компонентам. */

import type { ReactNode } from 'react';

/** Начертание заголовков, имён и чисел — Inter среднего веса с тесной разрядкой. */
export const CONDENSED = 'font-medium tracking-[-0.035em]';

/** Карточка-снимок: скругление 24 px, шторка снизу. */
export const PHOTO_CARD = 'group relative isolate flex flex-col justify-end overflow-hidden rounded-[1.5rem] bg-sky-950 p-5 text-white';
/** Шторка снизу карточки-снимка: текст читается на любом снимке. */
export const PHOTO_SHADE = 'absolute inset-0 -z-10 bg-[linear-gradient(to_top,var(--color-sky-950)_4%,color-mix(in_srgb,var(--color-sky-950)_50%,transparent)_45%,transparent_78%)]';

/** Метка: персиковая (итог, вид) или белая (дата на снимке). */
export function Tag({ children, tone = 'gold' }: { children: ReactNode; tone?: 'gold' | 'red' }) {
  return <span className={`inline-flex w-fit items-center rounded-full px-3 py-1.5 text-[0.8125rem] leading-none font-semibold ${tone === 'gold' ? 'bg-qtt-peach text-sky-950' : 'bg-white text-sky-950 ring-1 ring-sky-950/15 ring-inset'}`}>{children}</span>;
}

/** Низ карточки: черта и подпись действия, цветом текста карточки. */
export function CardFoot({ label }: { label: string }) {
  return <span className="mt-3 flex items-center justify-between border-t border-current/25 pt-3 text-[0.9375rem] font-medium">{label}</span>;
}

/** Главная кнопка на тёмном снимке или карточке — белая таблетка, как на первом экране сайта. */
export const GOLD_BUTTON = 'inline-flex h-12 items-center gap-3 rounded-full bg-white px-6 text-[0.9375rem] font-medium text-sky-950 transition-colors hover:bg-neutral-100';
