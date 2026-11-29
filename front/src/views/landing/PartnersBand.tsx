import { SPONSORS } from '@/widgets/scoreboard/sponsors';

/* Партнёры — тот же список и порядок, что в эфирной полосе (`widgets/scoreboard/sponsors.ts`): новый
   партнёр — строка там и файл в `public/sponsors/`; высота знака — его оптическая высота оттуда же. Знаки белые,
   поэтому полоса тёмная. Категорий партнёров
   из ТЗ (генеральный, официальные, спонсоры…) у списка пока нет — SITE.md «Чего ещё нет». */

const DISPLAY = 'font-[family-name:var(--font-poster)] uppercase';

export function PartnersBand() {
  return (
    <section id="partners" className="scroll-mt-16 bg-brand-600 text-white" data-testid="site-partners">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-20">
        <h2 className={`${DISPLAY} text-3xl font-bold md:text-5xl`}>Партнёры</h2>
        <ul className="list-none p-0 mt-10 flex flex-wrap justify-center gap-4">
          {SPONSORS.map((s) => (
            <li key={s.id} className="flex h-28 w-[calc(50%-0.5rem)] items-center justify-center border border-white/10 px-6 sm:w-52" data-testid={`partner-${s.id}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/sponsors/${s.id}.png`} alt={s.name} title={s.name} className="w-auto max-w-full object-contain opacity-85 transition-opacity hover:opacity-100" style={{ height: Math.round(s.height * 0.8) }} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
