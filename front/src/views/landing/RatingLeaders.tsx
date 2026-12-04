'use client';

import Link from 'next/link';

import { num2 } from '@/entities/rating/lib/format';
import type { LandingLeader } from '@/server/site/sportBlock';

import { SectionHead } from './SectionHead';

/* Лидеры рейтинга на главной. Строка ведёт в публичную карточку спортсмена.

   ✳ 04.12.2026 — по образцу владельца продукта (турнирная таблица рядом с ближайшим матчем): мужчины и женщины —
   двумя таблицами одна под другой, по пять (переключатель снят владельцем продукта): тёмная строка заголовков с названием таблицы, строки в одну линию со снимком (нет —
   инициалы), цвет края у первых трёх; длинное имя обрезается, таблица не шире колонки. Год рождения — в листе (снят с главной владельцем продукта 04.12.2026). */

export function RatingLeaders({ men, women }: { men: LandingLeader[]; women: LandingLeader[] }) {
  return (
    <section id="rating" className="flex scroll-mt-16 flex-col gap-4" data-testid="site-rating">
      <SectionHead title="Рейтинг" href="/rating" link="Весь рейтинг" testId="rating-all" />
      <div className="flex flex-col gap-4">
        <Board title="Мужчины" rows={men} id="leaders-men" />
        <Board title="Женщины" rows={women} id="leaders-women" />
      </div>
    </section>
  );
}

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('');

/** Таблица лидеров ✳ (04.12.2026, по образцу владельца продукта — «Top scorers»): подпись таблицы, строки — круглый
 *  снимок (нет — инициалы), фамилия и регион под ней, рейтинг справа; у первого рейтинг — на светлой плашке. */
function Board({ title, rows, id }: { title: string; rows: LandingLeader[]; id: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white" data-testid={id}>
      <p className="m-0 border-b border-neutral-100 px-4 py-3 text-xs font-semibold tracking-wide text-neutral-500 uppercase">{title}</p>
      {!rows.length ? (
        <p className="m-0 px-6 py-8 text-center text-sm text-neutral-500">В рейтинге пока никого нет</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map((r, i) => (
            <li key={r.id} className="border-t border-neutral-100 first:border-t-0" data-testid={i === 0 ? undefined : 'leader-row'}>
              <Link href={`/rating/${r.id}`} className="group flex items-center gap-3 px-4 py-2.5 hover:bg-brand-50" data-testid={i === 0 ? 'leader-first' : undefined}>
                {r.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- снимок профиля из хранилища
                  <img src={r.photo} alt="" className="size-9 shrink-0 rounded-full object-cover" />
                ) : (
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-[11px] font-semibold text-neutral-500" aria-hidden>{initials(r.name)}</span>
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-neutral-900 group-hover:text-brand-600">{r.name}</span>
                  {r.region && <span className="truncate text-xs text-neutral-500">{r.region}</span>}
                </span>
                <span
                  className={`shrink-0 text-sm tabular-nums ${i === 0 ? 'rounded-md bg-brand-100 px-2 py-1 font-semibold text-brand-600' : 'font-medium text-neutral-700'}`}
                  data-testid={i === 0 ? 'leader-value' : undefined}
                >
                  {num2(r.value)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
