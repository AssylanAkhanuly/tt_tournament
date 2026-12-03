/* Рамка страниц сайта ✳ (30.11.2026): один вид на весь публичный сайт (SITE.md). Шапку и подвал с 03.12.2026
   рисует макет маршрутов сайта `app/(site)/layout.tsx` (`SiteChrome`) — страница отдаёт только своё тело. */

import type { ReactNode } from 'react';

/* Гарнитура сайта — Inter, как в брендбуке QTT (стр. 6) ✳ 04.12.2026, решение владельца продукта: «цвета, шрифт и
   скругления — из брендбука». До того заголовки шли плакатной узкой гарнитурой прописными, числа — «табличной»;
   владелец продукта счёл это видом шаблона. Заголовки — полужирный Inter строчными, числа — тот же Inter. */
export const DISPLAY = 'font-semibold tracking-tight';
export const NUM = 'font-semibold tabular-nums leading-none tracking-tight';

export function SiteFrame({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <div className="bg-white text-neutral-900" data-testid={testId}>
      {children}
    </div>
  );
}

/** Тёмная полоса заголовка страницы — продолжение шапки, как баннер главной. */
export function SiteBand({ kicker, title, children }: { kicker?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative isolate overflow-hidden bg-brand-950 text-white">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_85%_20%,color-mix(in_srgb,var(--color-brand-500)_30%,transparent),transparent_60%),linear-gradient(160deg,var(--color-brand-950),var(--color-brand-600))]" />
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 pt-10 pb-10 md:px-8 md:pt-16 md:pb-14">
        {kicker && <div className="text-xs font-semibold tracking-[0.25em] text-brand-300 uppercase">{kicker}</div>}
        <h1 className={`${DISPLAY} max-w-5xl text-3xl leading-[1.05] font-bold break-words md:text-5xl`} data-testid="site-page-title">
          {title}
        </h1>
        {children}
      </div>
    </section>
  );
}

/** Подложка бренда: градиент тёмно-синий → голубой (брендбук, стр. 6). */
export const BRAND_GRADIENT = 'bg-[linear-gradient(125deg,var(--color-brand-950)_0%,var(--color-brand-600)_55%,color-mix(in_srgb,var(--color-brand-500)_75%,var(--color-brand-600))_100%)]';

/** Узор бренда — концентрические дуги (брендбук, стр. 6 и 10). Кладётся слоем поверх подложки, `aria-hidden`. */
export const ARCS =
  'pointer-events-none absolute inset-0 bg-[repeating-radial-gradient(circle_at_92%_70%,transparent_0_34px,color-mix(in_srgb,var(--color-brand-400)_45%,transparent)_34px_35.5px)] [mask-image:radial-gradient(circle_at_92%_70%,black_0,black_30%,transparent_62%)]';
