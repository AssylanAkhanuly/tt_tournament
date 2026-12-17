/* Детали главной сайта — общие для сайта и кабинетов ✳ 16.12.2026 (просьба владельца продукта: «формы, красный, жёлтый —
   одинаково по всей платформе»). Раньше жили в `views/landing` (кабинеты брать их оттуда не могут — слой выше);
   главная берёт их отсюда же. Без 'use client': строки и разметка без состояния годятся и серверным компонентам. */

import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';

/** Узкая плакатная гарнитура прописными — заголовки, подписи, кнопки главной. */
export const CONDENSED = 'font-[family-name:var(--font-poster)] font-extrabold uppercase tracking-tight';

/** Карточка-снимок главной: высокая, скругление 24 px, шторка снизу. */
export const PHOTO_CARD = 'group relative isolate flex flex-col justify-end overflow-hidden rounded-3xl bg-sky-900 p-4';
/** Шторка снизу карточки-снимка: текст читается на любом снимке. */
export const PHOTO_SHADE = 'absolute inset-0 -z-10 bg-[linear-gradient(to_top,var(--color-sky-950)_8%,color-mix(in_srgb,var(--color-sky-950)_55%,transparent)_45%,transparent_75%)]';

/** Плашка-метка: золотая (матч, вид) или красная (новость, дата). */
export function Tag({ children, tone = 'gold' }: { children: ReactNode; tone?: 'gold' | 'red' }) {
  return (
    <span className={`${CONDENSED} inline-flex w-fit items-center rounded px-1.5 py-0.5 text-[11px] ${tone === 'gold' ? 'bg-yellow-400 text-sky-950' : 'bg-rose-600 text-white'}`}>
      {children}
    </span>
  );
}

/** Низ карточки: золотая черта и «Читать →». */
export function CardFoot({ label }: { label: string }) {
  return (
    <span className={`${CONDENSED} mt-3 flex items-center justify-between border-t border-yellow-400/70 pt-2 text-sm text-yellow-400`}>
      {label} <ArrowRight className="size-4" aria-hidden />
    </span>
  );
}

/** Класс золотой кнопки главной («Все новости →») — для ссылок и кнопок. */
export const GOLD_BUTTON = `${CONDENSED} inline-flex h-11 items-center gap-3 rounded-xl bg-yellow-400 px-5 text-sm text-sky-950 transition hover:bg-yellow-300`;
