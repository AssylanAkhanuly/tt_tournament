import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { num2 } from '@/entities/rating/lib/format';
import type { LandingLeader } from '@/server/site/sportBlock';

/* Лидеры рейтинга: мужчины и женщины рядом. Колонки — те же, что у рейтинг-листа (ТЗ §3.2: №, рейтинг,
   ФИО, год рождения, регион); на телефоне год и регион уходят под фамилию, как в листе. Строка ведёт в
   публичную карточку спортсмена. */

const DISPLAY = 'font-[family-name:var(--font-poster)] uppercase';
const NUM = 'font-[family-name:var(--font-jersey)] tabular-nums leading-none';

export function RatingLeaders({ men, women }: { men: LandingLeader[]; women: LandingLeader[] }) {
  return (
    <section id="rating" className="scroll-mt-16 bg-white" data-testid="site-rating">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className={`${DISPLAY} text-3xl font-bold text-brand-600 md:text-5xl`}>Рейтинг игроков</h2>
          <Link href="/rating" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-500" data-testid="rating-all">
            Весь рейтинг <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <div className="mt-10 grid gap-10 lg:grid-cols-2">
          <Board title="Мужчины" rows={men} testId="leaders-men" />
          <Board title="Женщины" rows={women} testId="leaders-women" />
        </div>
      </div>
    </section>
  );
}

function Board({ title, rows, testId }: { title: string; rows: LandingLeader[]; testId: string }) {
  const [first, ...rest] = rows;
  return (
    <div data-testid={testId}>
      <h3 className="text-sm font-semibold tracking-widest text-neutral-500 uppercase">{title}</h3>
      {!first ? (
        <p className="mt-4 border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500">В рейтинге пока никого нет</p>
      ) : (
        <>
          <Link href={`/rating/${first.id}`} className="group relative mt-4 flex items-end justify-between gap-4 overflow-hidden bg-brand-600 p-6 text-white" data-testid="leader-first">
            <span className={`${NUM} pointer-events-none absolute -top-4 -left-1 text-[140px] text-white/10 select-none`} aria-hidden>1</span>
            <span className="relative flex flex-col gap-1">
              <span className="font-[family-name:var(--font-poster)] text-2xl font-bold leading-tight group-hover:text-brand-300 md:text-3xl">{first.name}</span>
              <span className="text-sm text-white/70">{[first.birthYear, first.region].filter(Boolean).join(' · ')}</span>
            </span>
            <span className={`${NUM} relative text-5xl text-brand-400`} data-testid="leader-value">{num2(first.value)}</span>
          </Link>
          <table className="mt-2 w-full border-collapse text-sm">
            <thead className="sr-only md:not-sr-only">
              <tr className="text-left text-xs text-neutral-500">
                <th className="w-10 py-2 font-medium">№</th>
                <th className="w-20 py-2 font-medium">Рейтинг</th>
                <th className="py-2 font-medium">Фамилия Имя Отчество</th>
                <th className="hidden w-20 py-2 font-medium md:table-cell">Год рождения</th>
                <th className="hidden py-2 font-medium md:table-cell">Регион</th>
              </tr>
            </thead>
            <tbody>
              {rest.map((r, i) => (
                <tr key={r.id} className="border-t border-neutral-100 hover:bg-brand-50" data-testid="leader-row">
                  <td className="py-3 pr-3 text-neutral-400 tabular-nums">{i + 2}</td>
                  <td className="py-3 pr-3 font-semibold text-brand-600 tabular-nums">{num2(r.value)}</td>
                  <td className="py-3">
                    <Link href={`/rating/${r.id}`} className="font-medium text-neutral-900 hover:text-brand-600">{r.name}</Link>
                    <span className="block text-xs text-neutral-500 md:hidden">{[r.birthYear, r.region].filter(Boolean).join(' · ')}</span>
                  </td>
                  <td className="hidden py-3 text-neutral-600 tabular-nums md:table-cell">{r.birthYear ?? '—'}</td>
                  <td className="hidden py-3 text-neutral-600 md:table-cell">{r.region || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
