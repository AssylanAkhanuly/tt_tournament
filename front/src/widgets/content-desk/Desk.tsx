'use client';

/* «Рабочий стол» материалов сайта ✳ (12.12.2026, образец владельца продукта — экран «Documents» из Inkwise,
   dribbble.com/shots/27222028): новости и документы администратора. На серой подложке — поиск, плитки быстрых действий
   (`QuickTile`) и доска с карточками или таблицей (`DeskBoard`, `DeskCard`). Сайдбар кабинета — обычный: полосу
   значков и вторую панель образца не берём (решение владельца продукта: «сайдбар не трогать»). Данных здесь нет —
   только вид. */

import { MessageSquareText, Search } from 'lucide-react';
import Link from 'next/link';
import { useState, type DragEvent, type ReactNode } from 'react';

import type { DragBits } from '@/shared/ui/DragOrder';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

/** Страница: прокручиваемая область на серой подложке (`canvas` у оболочки). */
export function Desk({ children, testId, fill, onDropFile }: { children: ReactNode; testId: string; /** Колонки во всю высоту, каждая со своей прокруткой (редактор); на телефоне — одна под другой. */ fill?: boolean; /** Файл бросили в любое место страницы. */ onDropFile?: (f: File) => void }) {
  const [over, setOver] = useState(false);
  const files = (e: DragEvent) => e.dataTransfer.types.includes('Files');
  return (
    <div className="flex min-h-0 flex-1" data-testid={testId}>
      <div
        className={`relative min-w-0 flex-1 p-5 max-md:overflow-y-auto max-md:px-3 max-md:pb-6 ${fill ? 'flex gap-4 overflow-hidden max-md:flex-col' : 'overflow-y-auto'} ${over ? 'bg-brand-50' : ''}`}
        onDragOver={onDropFile && ((e) => {
          if (!files(e)) return;
          e.preventDefault();
          setOver(true);
        })}
        onDragLeave={onDropFile && ((e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
        })}
        onDrop={onDropFile && ((e) => {
          if (!files(e)) return;
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f) onDropFile(f);
        })}
      >
        {children}
      </div>
    </div>
  );
}

export function DeskSearch({ value, onChange, placeholder, testId }: { value: string; onChange: (v: string) => void; placeholder: string; testId: string }) {
  return (
    <label className="flex h-11 w-full max-w-sm items-center gap-3 rounded-2xl bg-white px-4 focus-within:ring-2 focus-within:ring-brand-300 max-md:max-w-none">
      <Search size={17} className="shrink-0 text-neutral-400" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-w-0 flex-1 border-0 bg-transparent p-0 font-[inherit] text-[14px] text-neutral-900 outline-none placeholder:text-neutral-400 max-md:text-[16px]"
        data-testid={testId}
      />
    </label>
  );
}

const TILE = {
  // ✳ 16.12.2026 — полупрозрачные квадраты на стекле вместо пастельных (светлые пятна на тёмном).
  blue: 'bg-qtt-peach text-sky-950',
  sky: 'bg-[color-mix(in_srgb,var(--color-sky-400)_22%,transparent)] text-sky-200',
  green: 'bg-[color-mix(in_srgb,var(--color-emerald-400)_22%,transparent)] text-emerald-300',
  peach: 'bg-[color-mix(in_srgb,var(--color-rose-500)_24%,transparent)] text-rose-300',
} as const;

/** Плитка сверху: действие или отбор. `on` — отбор включён. */
export function QuickTile({ icon, tone, title, sub, on, onPress, testId, data }: { icon: ReactNode; tone: keyof typeof TILE; title: string; sub?: string; on?: boolean; onPress: () => void; testId: string; data?: Record<string, string> }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPress}
      className={`flex min-w-0 cursor-pointer items-center gap-3.5 rounded-2xl p-3 text-left font-[inherit] transition-shadow glass ${on ? 'ring-2 ring-qtt-teal ring-inset' : ''}`}
      data-testid={testId}
      {...data}
    >
      <span className={`flex size-12 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[19px] max-md:size-10 ${TILE[tone]}`} aria-hidden>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold text-neutral-900 max-md:text-[13px]">{title}</span>
        {sub && <span className="mt-0.5 block truncate text-[12.5px] text-neutral-500 tabular-nums">{sub}</span>}
      </span>
    </button>
  );
}

/** Доска: заголовок с числом и инструменты — над подложкой ✳ (12.12.2026, просьба владельца продукта), на ней — карточки. */
export function DeskBoard({ title, count, tools, children, testId }: { title: string; count?: number; tools?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <section data-testid={testId}>
      <header className="mt-2 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 px-1">
        <h2 className="m-0 text-[16px] font-semibold text-neutral-900">{title}</h2>
        {count !== undefined && <span className="rounded-full bg-white px-2.5 py-0.5 text-[12px] font-semibold text-neutral-500 tabular-nums" data-testid="desk-count">{count.toLocaleString('ru-RU')}</span>}
        <div className="ml-auto flex items-center gap-2">{tools}</div>
      </header>
      {/* Без общей обёртки ✳ 16.12.2026 (просьба владельца продукта): карточки сами контейнеры. */}
      <div>{children}</div>
    </section>
  );
}

export const deskGrid = 'm-0 grid list-none grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3 p-0 max-md:grid-cols-2 max-md:gap-2';

/** Лист-превью внутри серой части карточки. `cover` — снимок сверху во всю ширину листа, без полей и скруглений. */
export function MiniPage({ cover, children }: { cover?: ReactNode; children: ReactNode }) {
  return (
    <span className="absolute inset-x-[19%] top-[18%] bottom-0 flex flex-col overflow-hidden rounded-t-lg bg-white shadow-[0_2px_12px_color-mix(in_srgb,var(--color-brand-950)_8%,transparent)]" aria-hidden>
      {cover}
      <span className="flex min-h-0 flex-col gap-1.5 p-2">{children}</span>
    </span>
  );
}

// Плашки — как метки главной (`Tag` в `shared/ui/SiteKit`) ✳ 16.12.2026: узкая прописными, 4 px, насыщенный цвет — золотая,
// красная или белая полупрозрачная, а не пастельные «таблетки».
const CHIP = {
  green: 'bg-qtt-peach text-sky-950',
  peach: 'bg-qtt-plum text-white',
  blue: 'bg-sky-950 text-white',
} as const;
export type ChipTone = keyof typeof CHIP;

export const DeskChip = ({ tone, children, testId }: { tone: ChipTone; children: ReactNode; testId?: string }) => (
  <span className={`inline-flex max-w-full items-center truncate rounded-full px-2.5 py-1.5 text-[12px] leading-none font-semibold ${CHIP[tone]}`} data-testid={testId}>
    {children}
  </span>
);

/** Место, куда встанет карточка или строка, пока её несут: пустая пунктирная рамка. */
export const DROP_SLOT = 'bg-[color-mix(in_srgb,var(--color-qtt-teal)_10%,transparent)]! shadow-none! outline-2 -outline-offset-2 outline-dashed outline-qtt-teal [&>*]:opacity-0';

/** Карточка материала: превью, чип, название, автор и когда, комментарии, меню «⋯». Открывает вся карточка. */
export function DeskCard({ preview, chips, title, author, icon, when, comments, menu, open, data, titleTestId, drag }: {
  preview: ReactNode;
  chips: ReactNode;
  title: string;
  author: string;
  /** Вместо аватара автора — например, значок файла. */
  icon?: ReactNode;
  when: string;
  comments: number;
  menu: ReactNode;
  open: { href: string } | { onPress: () => void };
  data: Record<string, string>;
  titleTestId: string;
  /** Порядок перетаскиванием (`shared/ui/DragOrder`): берётся вся карточка, ручка — в углу превью. */
  drag?: DragBits;
}) {
  const titleClass = 'line-clamp-1 w-full cursor-pointer border-0 bg-transparent p-0 text-left font-[inherit] text-[14.5px] leading-snug font-semibold text-neutral-900 after:absolute after:inset-0 after:rounded-2xl group-hover:text-brand-700';
  return (
    <li ref={drag?.hold} {...drag?.grab} className={`group relative flex min-w-0 flex-col overflow-hidden rounded-2xl glass transition-shadow ${drag ? '[-webkit-touch-callout:none] select-none' : ''} ${drag?.dragging ? DROP_SLOT : ''}`} {...data}>
      <span className="relative block aspect-[16/10] overflow-hidden bg-neutral-100">
        {preview}
        <span className={`absolute top-3 left-3 flex flex-wrap gap-1 ${drag ? 'max-w-[calc(100%-4rem)]' : 'max-w-[calc(100%-1.5rem)]'}`}>{chips}</span>
        {drag && <span className="absolute top-2.5 right-2.5 z-10">{drag.handle}</span>}
      </span>
      <span className="flex min-w-0 flex-col gap-2 p-3">
        {'href' in open ? (
          <Link href={open.href} title={title} className={titleClass} data-testid={titleTestId}>
            {title}
          </Link>
        ) : (
          <button type="button" title={title} onClick={open.onPress} className={titleClass} data-testid={titleTestId}>
            {title}
          </button>
        )}
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 [&_[data-testid=person-avatar]]:size-6">{icon ?? <PersonAvatar name={author} />}</span>
          <span className="truncate text-[12.5px] font-medium">{author}</span>
          <span className="shrink-0 truncate text-[12px] text-neutral-700 max-md:hidden">{when}</span>
          {comments > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[12px] text-neutral-500 tabular-nums" data-testid="card-comments">
              <MessageSquareText size={13} aria-hidden /> {comments}
            </span>
          )}
          <span className="relative z-10 ml-auto shrink-0 [&_button]:size-7 [&_button]:min-w-7">{menu}</span>
        </span>
      </span>
    </li>
  );
}
