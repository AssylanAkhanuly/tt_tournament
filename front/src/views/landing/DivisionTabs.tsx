/* Вкладки «Настольный теннис · Пара · Сурдо» ✳ 29.12.2026 (замечание федерации: «3 уровень убрать с хедера и оставить как табы»;
   docs/refs/zamechaniya-sayt-2026-12-29.md) — на «Документах» и «Календаре». Вкладка — ссылка: открытая видна в адресе. Все три
   помещаются и на телефоне: названия — в две строки. */

import Link from 'next/link';

import { DIVISION_SPORT, DIVISIONS, type Division } from '@/shared/lib/divisions';
import { T } from '@/shared/i18n/Site';

import { INNER } from './court/courtStyles';

export function DivisionTabs({ current, href }: { current: Division; href: (d: Division) => string }) {
  return (
    <div className={`${INNER} pt-4 md:pt-5`}>
      <nav aria-label="Вид" className="grid grid-cols-3 gap-1 rounded-[1.125rem] bg-white p-1.5 md:inline-grid" data-testid="division-tabs">
        {DIVISIONS.map((d) => (
          <Link
            key={d}
            href={href(d)}
            scroll={false}
            aria-current={d === current ? 'page' : undefined}
            className="flex min-h-12 items-center justify-center rounded-[0.75rem] px-1.5 text-center text-[0.8125rem] leading-tight font-medium text-balance text-sky-950 outline-offset-2 outline-sky-950 transition-colors hover:bg-neutral-100 focus-visible:outline-2 aria-[current=page]:bg-sky-950 aria-[current=page]:text-white md:px-6 md:text-[1rem]"
            data-testid="division-tab"
            data-division={d}
          >
            <T>{DIVISION_SPORT[d]}</T>
          </Link>
        ))}
      </nav>
    </div>
  );
}
