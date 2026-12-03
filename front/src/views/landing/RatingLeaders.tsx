'use client';

import Link from 'next/link';

import { num2 } from '@/entities/rating/lib/format';
import type { LandingLeader } from '@/server/site/sportBlock';

import { SectionHead } from './SectionHead';

/* Лидеры рейтинга на главной. Строка ведёт в публичную карточку спортсмена.

   ✳ 04.12.2026 — по образцу владельца продукта (турнирная таблица рядом с ближайшим матчем): мужчины и женщины —
   двумя таблицами одна под другой, по пять (переключатель снят владельцем продукта): тёмная строка заголовков с названием таблицы, строки в одну линию со снимком (нет —
   инициалы), цвет края у первых трёх; длинное имя обрезается, таблица не шире колонки. Колонки — №, спортсмен, рейтинг; год рождения и регион — в листе (год снят владельцем продукта 04.12.2026). */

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

/** Край строки — цвет места у первых трёх, как отметка зон в турнирной таблице образца. */
const EDGE = ['border-l-qtt-lime', 'border-l-brand-500', 'border-l-qtt-lilac'];

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('');

function Board({ title, rows, id }: { title: string; rows: LandingLeader[]; id: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white" data-testid={id}>
      {!rows.length ? (
        <>
          <p className="m-0 bg-brand-600 px-4 py-3 text-xs font-medium text-white/80">{title}</p>
          <p className="m-0 px-6 py-8 text-center text-sm text-neutral-500">В рейтинге пока никого нет</p>
        </>
      ) : (
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr className="bg-brand-600 text-left text-xs text-white/80">
              <th className="w-10 py-3 pl-4 font-medium">№</th>
              <th className="py-3 font-medium">{title}</th>
              <th className="w-16 py-3 pr-4 text-right font-medium">Рейтинг</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} className="border-t border-neutral-100 hover:bg-brand-50" data-testid={i === 0 ? undefined : 'leader-row'}>
                <td className={`border-l-[3px] py-2.5 pl-3.5 text-xs text-neutral-500 tabular-nums ${EDGE[i] ?? 'border-l-transparent'}`}>{i + 1}</td>
                <td className="py-2.5 pr-2">
                  <Link href={`/rating/${r.id}`} className="flex min-w-0 items-center gap-2.5 font-medium text-brand-600 hover:text-brand-500" data-testid={i === 0 ? 'leader-first' : undefined}>
                    {r.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- снимок профиля из хранилища
                      <img src={r.photo} alt="" className="size-7 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-semibold text-brand-600" aria-hidden>{initials(r.name)}</span>
                    )}
                    <span className="truncate">{r.name}</span>
                  </Link>
                </td>
                <td className="py-2.5 pr-4 text-right font-semibold text-brand-600 tabular-nums" data-testid={i === 0 ? 'leader-value' : undefined}>
                  {num2(r.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
