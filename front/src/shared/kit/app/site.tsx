/* Страницы без входа ✳ (10.09.2026): титульная карточка входа и шапка
   публичного сайта.

   Раньше обе жили только в макетах (`design/src/mockups/role00.tsx`) и сразу
   внутри рамки ноутбука, поэтому экран приложения рисовался заново и уже
   начинал отличаться от макета. Теперь здесь, без рамки: макет оборачивает их
   в `Laptop` / `Phone`, приложение показывает во весь экран (`FullScreen`).
   Вид один — отличается только корпус устройства. */

import type { ReactNode } from 'react';

import { Brand } from '../brand';

/* Фон титульных страниц ✳ (19.11.2026): был только фирменный синий; ✳ 16.12.2026 — узор и сборная главной сайта. */

/** Подпись в подвале титульных страниц — одна на оба формата; две строки
    друг под другом, а не одна через точку ✳ (22.11.2026, решение владельца
    продукта). */
export const AUTH_FOOT = (
  <>
    <span className="block">Федерация настольного тенниса Республики Казахстан</span>
    <span className="block">цифровая платформа турниров</span>
  </>
);

/** Титульная страница: до входа ни сайдбара, ни профиля. Экран поделён
    надвое ✳ (19.11.2026, решение владельца продукта): слева — фирменный синий
    со знаком QTT и подписью федерации под ним; справа — белая половина с формой, без карточки вокруг. На
    телефоне половины встают друг под другом, синяя — низкой полосой только со
    знаком, подпись федерации — мелко в самом низу экрана ✳ (19.11.2026).
    `judge` — своя окраска формы судьи: формы похожи как две капли, и
    заголовок читают уже после того, как начали заполнять; сам вход не
    окрашивается — он один на всех. */
export function AuthScreen({
  wide,
  judge,
  children,
}: {
  wide?: boolean;
  judge?: boolean;
  children: ReactNode;
}) {
  return (
    // ✳ 16.12.2026 (просьба владельца продукта: «поправить страницу входа» — в языке главной): тёмный фон с узором главной,
    // слева знак QTT и сборная студийной серией главной по низу, справа — форма плавающим контейнером.
    <div className="relative isolate flex min-h-0 flex-1 flex-col overflow-hidden bg-sky-950 text-white md:flex-row">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[url('/landing/pattern.svg')] bg-[length:70%_auto] bg-center bg-repeat opacity-[0.13] max-md:bg-[length:180%_auto]" />
      <div className="relative flex shrink-0 flex-col overflow-hidden md:w-1/2" data-testid="auth-brand">
        <div className="relative z-10 flex flex-col items-center justify-center gap-5 px-10 pt-10 pb-4 max-md:gap-1.5 max-md:px-6 max-md:pt-8 md:pt-[12vh]">
          <Brand size="xl" inverse className="max-md:hidden" />
          <Brand size="lg" inverse className="md:hidden" />
          <p className="m-0 max-w-[30rem] text-center font-[family-name:var(--font-poster)] text-[15px] leading-snug font-bold tracking-wide text-yellow-400 uppercase max-md:hidden" data-testid="auth-caption">
            {AUTH_FOOT}
          </p>
        </div>
        {/* Сборная по низу половины — те же студийные снимки, что на первом экране главной. */}
        <div aria-hidden className="pointer-events-none relative flex flex-1 items-end justify-center max-md:hidden">
          {AUTH_TEAM.map((src, k) => (
            // eslint-disable-next-line @next/next/no-img-element -- снимок из public
            <img key={src} src={`/landing/hero/${src}-studio.webp`} alt="" className={'w-auto max-w-none object-contain object-bottom ' + (k === 1 ? 'relative z-10 -mx-10 h-[52vh]' : 'h-[44vh]')} />
          ))}
        </div>
      </div>
      <div
        className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-auto px-8 py-8 max-md:justify-start max-md:px-4 max-md:pt-6 max-md:pb-[max(16px,env(safe-area-inset-bottom))]"
        data-testid="auth-form"
      >
        <div
          className={
            'w-full rounded-[28px] border border-white/10 bg-[color-mix(in_srgb,var(--color-sky-700)_55%,transparent)] p-8 shadow-[0_24px_60px_-20px_color-mix(in_srgb,black_60%,transparent)] backdrop-blur-md max-md:p-5 ' +
            (wide ? 'max-w-[600px]' : 'max-w-[460px]') +
            (judge ? ' ring-2 ring-amber-400' : '')
          }
        >
          {children}
        </div>
        <p className="m-0 mt-6 shrink-0 text-center text-[11px] leading-snug text-white/50 max-md:mt-auto max-md:pt-6 md:hidden" data-testid="auth-caption-bottom">
          {AUTH_FOOT}
        </p>
      </div>
    </div>
  );
}

/** Сборная на титульной странице — трое из студийной серии главной, средний ближе. */
const AUTH_TEAM = ['kenzhigulov', 'gerassimenko', 'kharki'];

/** Раздел публичного сайта. `onPick` — переход в приложении; в макетах его
    нет, переходы там ловит карта флоу. */
export type SiteItem = { t: string; onPick?: () => void };

const SiteLink = ({ item, on }: { item: SiteItem; on: boolean }) => (
  <button
    type="button"
    aria-current={on || undefined}
    onClick={item.onPick}
    className={
      'shrink-0 rounded-lg px-2.5 py-1.5 ' +
      (on ? 'bg-brand-50 text-brand-700' : 'text-neutral-600 hover:bg-neutral-50')
    }
  >
    {item.t}
  </button>
);

/** Шапка сайта: одна на все публичные страницы — разделы, язык и «Войти».
    Общая нарочно: публичная часть — один сайт, и шапка не должна разъезжаться
    между страницами.

    `right` — правый край: язык и «Войти». Наполнение у макета и приложения
    своё (в макете кнопка ведёт по карте флоу, в приложении — на вход), а
    место и вид одни.

    `one` — телефон ✳ (30.08.2026): знак, язык и «Войти» первой строкой,
    разделы — второй, с прокруткой вбок. Нижней панели вкладок у публичной
    части нет и не будет: это сайт, а не приложение, и человек в него не
    входил. */
export function SiteHeader({
  items,
  active,
  one,
  right,
}: {
  items: SiteItem[];
  active: string;
  one?: boolean;
  right?: ReactNode;
}) {
  return one ? (
    <div className="shrink-0 border-b border-neutral-200 bg-white">
      <div className="flex items-center gap-2 px-4 py-2">
        <Brand size="sm" />
        <div className="flex-1" />
        {right}
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-1.5 text-[13px] font-medium">
        {items.map((it) => (
          <SiteLink key={it.t} item={it} on={it.t === active} />
        ))}
      </nav>
    </div>
  ) : (
    <div className="flex h-14 shrink-0 items-center gap-6 border-b border-neutral-200 bg-white px-6">
      <Brand />
      <nav className="flex items-center gap-1 text-[13px] font-medium">
        {items.map((it) => (
          <SiteLink key={it.t} item={it} on={it.t === active} />
        ))}
      </nav>
      <div className="flex-1" />
      {right}
    </div>
  );
}
