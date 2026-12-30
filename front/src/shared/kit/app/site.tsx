/* Страницы без входа ✳ (10.09.2026): титульная карточка входа и шапка
   публичного сайта.

   Раньше обе жили только в макетах (`design/src/mockups/role00.tsx`) и сразу
   внутри рамки ноутбука, поэтому экран приложения рисовался заново и уже
   начинал отличаться от макета. Теперь здесь, без рамки: макет оборачивает их
   в `Laptop` / `Phone`, приложение показывает во весь экран (`FullScreen`).
   Вид один — отличается только корпус устройства. */

import type { ReactNode } from 'react';

import { Brand } from '../brand';

/** Название федерации на титульных страницах — одно на оба формата. */
export const AUTH_FOOT = (
  <>
    <span className="block">Федерация настольного тенниса Республики Казахстан</span>
  </>
);

/** Титульная страница: вход, регистрация, приглашение. ✳ 21.12.2026 (просьба владельца продукта: «пополам: слева знак, как
    раньше, справа форма; одной рамкой, с прежней шапкой»): одна скруглённая рамка на песочном, левая половина тёмно-синяя со
    знаком и названием федерации, правая белая с формой; над рамкой — шапка сайта (`header`: кит сайта не знает, её
    отдаёт экран). На телефоне с шапкой синей половины нет: знак уже в шапке; рамки и
    полей вокруг тоже нет ✳ 31.12.2026 (просьба владельца продукта) — форма на белой странице, она и прокручивается. Окраски формы судьи нет ✳ 21.12.2026. */
export function AuthScreen({
  wide,
  header,
  footer,
  children,
}: {
  wide?: boolean;
  header?: ReactNode;
  /** Второстепенное — «Регистрация», «Войти», политика: внизу половины с формой, отдельно от главной кнопки. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-(--bg,var(--color-qtt-sand)) text-sky-950 max-md:overflow-y-auto max-md:bg-white">
      {header}
      <div className="relative flex flex-1 flex-col bg-white max-md:shrink-0 md:m-3 md:min-h-0 md:flex-row md:overflow-hidden md:rounded-[1.75rem]">
        <div className={'relative isolate flex shrink-0 flex-col items-center justify-center gap-8 bg-sky-950 px-10 text-white md:w-1/2 md:py-10 ' + (header ? 'max-md:hidden' : 'max-md:py-7')} data-testid="auth-brand">
          {/* Прежний узор — осколки и казахские орнаменты ✳ 21.12.2026 (просьба владельца продукта: «узор, что был»). */}
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[url('/landing/pattern.svg')] bg-[length:140%_auto] bg-center bg-repeat opacity-[0.13] max-md:bg-[length:180%_auto]" />
          <Brand size="xl" inverse className="max-md:hidden" />
          {!header && <Brand size="lg" inverse className="md:hidden" />}
          <p className="m-0 max-w-[26rem] text-center text-[1.25rem] leading-[1.3] font-medium tracking-[-0.025em] text-balance max-md:hidden" data-testid="auth-caption">
            {AUTH_FOOT}
          </p>
        </div>
        <div
          className={'flex flex-1 flex-col items-center px-5 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))] max-md:shrink-0 md:min-h-0 md:overflow-auto md:px-10 md:py-10'}
          data-testid="auth-form"
        >
          <div className={'my-auto w-full [&_.text-2xl]:text-center [&_.text-2xl]:text-[1.875rem] [&_.text-2xl]:leading-[1.1] [&_.text-2xl]:font-medium [&_.text-2xl]:tracking-[-0.045em] md:[&_.text-2xl]:text-[2.5rem] ' + (wide ? 'max-w-[37.5rem]' : 'max-w-[27.5rem]')}>{children}</div>
          {footer && <div className="mt-8 flex shrink-0 flex-wrap items-center justify-center gap-x-6 gap-y-3 pt-2" data-testid="auth-footer">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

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
      <nav className="flex gap-1 overflow-x-auto px-3 pb-1.5 text-[0.8125rem] font-medium">
        {items.map((it) => (
          <SiteLink key={it.t} item={it} on={it.t === active} />
        ))}
      </nav>
    </div>
  ) : (
    <div className="flex h-14 shrink-0 items-center gap-6 border-b border-neutral-200 bg-white px-6">
      <Brand />
      <nav className="flex items-center gap-1 text-[0.8125rem] font-medium">
        {items.map((it) => (
          <SiteLink key={it.t} item={it} on={it.t === active} />
        ))}
      </nav>
      <div className="flex-1" />
      {right}
    </div>
  );
}
