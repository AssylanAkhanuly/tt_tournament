import { ArrowRight, Newspaper } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { BRAND_GRADIENT, HEADING } from './SiteFrame';

/* Общие части главной по образцу «Shot News — Sport News Web Design» ✳ (10.12.2026, решение владельца продукта:
   «шаблон — на 100 %, даже если часть содержимого уйдёт»; dribbble.com/shots/24020923, разбор — SITE.md «Главная по
   образцу Shot News»). Размеры сняты с макета 1448 px: поля по 64 px, колонка 1320 px, заголовок блока 32 px, переход
   «See more →» оранжевым справа. Цвета — брендбук QTT: чёрный образца — тёмно-синий, оранжевый — коралловый
   `qtt-coral` (дополнительные цвета, стр. 11). */

/** Колонка образца: поля 64 px на широком экране, 1320 px содержимого. Шапка и подвал сайта — в той же колонке. */
export const CONTAINER = 'mx-auto w-full max-w-[1448px] px-5 md:px-8 xl:px-16';

/** Отступ между блоками главной — как в образце (~90 px). */
export const BLOCK = 'pt-16 md:pt-[88px]';

export function BlockHead({ title, href, link, testId, children }: { title: string; href?: string; link?: string; testId?: string; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 md:mb-10">
      <h2 className={`${HEADING} m-0 text-neutral-900`}>{title}</h2>
      {children}
      {href && link && (
        // Подпись — одним словом ✳ (10.12.2026, просьба владельца продукта): «Все» или «Подробнее»; полное — для чтецов.
        <Link href={href} aria-label={link} className="inline-flex shrink-0 items-center gap-2 text-base text-qtt-coral hover:opacity-80" data-testid={testId}>
          {link === 'Подробнее' ? link : 'Все'} <ArrowRight className="size-5" aria-hidden />
        </Link>
      )}
    </div>
  );
}

/** Нижняя строка карточки образца («NBA Global Games • 8 min read»): раздел коралловым и подпись серым. */
export function Kicker({ label, note, small }: { label: string; note?: string; small?: boolean }) {
  return (
    <span className={`flex items-center gap-2 ${small ? 'text-sm' : 'text-[15px]'}`}>
      <span className="text-qtt-coral">{label}</span>
      {note && (
        <>
          <span className="size-1 shrink-0 rounded-full bg-neutral-300" aria-hidden />
          <span className={`text-neutral-500 ${small ? 'text-xs' : 'text-sm'}`}>{note}</span>
        </>
      )}
    </span>
  );
}

/** Картинка карточки; нет — подложка бренда со значком. */
export function Pic({ src, className, icon = 'size-10' }: { src: string | null; className: string; icon?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
    <img src={src} alt="" loading="lazy" className={`${className} object-cover`} />
  ) : (
    <span className={`${className} flex items-center justify-center text-white/25 ${BRAND_GRADIENT}`} aria-hidden>
      <Newspaper className={icon} />
    </span>
  );
}

/** Фото турнира без своего альбома — снимки залов из `public/tournament`, по кругу. */
export const HALLS = ['/tournament/hall.webp', '/tournament/arena.webp', '/tournament/court.webp', '/tournament/club.webp'];
