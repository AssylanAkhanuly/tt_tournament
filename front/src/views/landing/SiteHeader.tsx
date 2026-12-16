'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { Brand } from '@/shared/kit/brand';

import { CONTAINER } from './shot';
import { isActive, SITE_NAV, type SiteNavItem } from './siteNav';

/* Шапка сайта ✳ (03.12.2026, «ТЗ новый сайт» §4; меню — как у нынешнего ttfrk.kz, вид — QTT): знак, разделы
   (у групп — выпадающий список по наведению и фокусу), «Войти». Поиска по сайту в шапке нет ✳ (12.12.2026, просьба владельца
   продукта), страница `/search` — по адресу. На телефоне ✳ (10.12.2026) «Войти» в шапке нет: «Войти» и «Регистрация» — внизу меню; кнопка меню и разделы
   списком во весь экран. Переключателя языков нет: переводов сайта нет, пустой переключатель обещал бы то,
   чего нет (SITE.md «Чего ещё нет»).

   ✳ 10.12.2026 — по образцу «Sport88» (решение владельца продукта; до того в тот же день — тёмная полоса «Shot
   News»): белая полоса, знак слева, разделы по центру — «Главная» первой, серым, без стрелок у групп (подменю — по
   наведению), выбранный — тёмным с коралловой чертой прямо под словом; справа
   «Регистрация» рамкой (у образца — «Subscribe») и «Войти»; колонка — та же, что у главной (`CONTAINER`).

   ✳ 16.12.2026 (просьба владельца продукта: «шапку — под новый первый экран»): на главной шапка — белая плашка со
   скруглением поверх снимка во весь экран, как у образца «Athletic Website Design for Sports Clubs»: знак, разделы,
   тёмная кнопка «Войти»; плашка висит над страницей и при прокрутке. Цвета — палитра главной (оранжевый, `zinc`), не
   брендбук. На остальных страницах — прежняя белая полоса. */

/** «Главная» первым пунктом — как «Home» у образца «Sport88» ✳ 10.12.2026; только в шапке (подвал и меню телефона —
 *  из `SITE_NAV`). */
const HOME = { href: '/', label: 'Главная' } as SiteNavItem;

export function SiteHeader() {
  const path = usePathname() ?? '/';
  const [open, setOpen] = useState(false);
  // Главная — плашка поверх первого экрана; её цвета — палитра главной (`landing-palette`).
  const landing = path === '/';
  return (
    <header
      className={landing ? 'landing-palette fixed inset-x-0 top-0 z-40 px-3 pt-3 text-neutral-900 md:px-6 md:pt-5' : 'sticky top-0 z-40 border-b border-neutral-100 bg-white text-neutral-900'}
      data-testid="site-header"
      data-variant={landing ? 'float' : 'bar'}
    >
      <div className={landing ? 'mx-auto flex h-14 max-w-[1180px] items-center gap-4 rounded-2xl bg-white/95 pr-2 pl-4 shadow-[0_10px_40px_-12px_color-mix(in_srgb,var(--color-neutral-950)_45%,transparent)] backdrop-blur md:h-16 md:pl-5' : `${CONTAINER} flex h-16 items-center gap-6 lg:h-[76px]`}>
        <Link href="/" aria-label="На главную" className="shrink-0" onClick={() => setOpen(false)}>
          <Brand size="md" />
        </Link>
        <nav aria-label="Разделы" className="hidden flex-1 items-stretch justify-center gap-2 self-stretch lg:flex">
          {[HOME, ...SITE_NAV].map((item) => {
            const active = item.href === '/' ? path === '/' : isActive(item, path);
            const label = (
              <span
                className={`relative py-1 text-[15px] ${active ? 'text-neutral-900 after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:rounded-full after:bg-qtt-coral' : 'text-neutral-400 group-hover:text-neutral-900'}`}
              >
                {item.label}
              </span>
            );
            return (
              <div key={item.href} className="group relative flex">
                <Link href={item.href} className="flex items-center px-3" aria-current={active ? 'page' : undefined} aria-haspopup={item.items ? 'true' : undefined} data-testid="site-nav-item">
                  {label}
                </Link>
                {item.items && (
                  <ul className="invisible absolute top-full left-0 m-0 min-w-56 list-none rounded-xl border border-neutral-200 bg-white p-1.5 text-neutral-900 opacity-0 shadow-lg transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100" data-testid="site-nav-menu">
                    {item.items.map((i) => (
                      <li key={i.href}>
                        <Link href={i.href} className="block rounded-lg px-3.5 py-2.5 text-sm hover:bg-brand-50 hover:text-brand-600" data-testid="site-nav-subitem">
                          {i.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-4 lg:ml-0">
          {!landing && (
            <Link href="/register" className="hidden h-10 items-center rounded-lg border border-neutral-200 px-4 text-xs font-bold tracking-wider text-qtt-coral uppercase shadow-sm hover:border-qtt-coral sm:inline-flex" data-testid="site-register">
              Регистрация
            </Link>
          )}
          <Link
            href="/login"
            className={landing ? 'hidden h-10 items-center rounded-xl bg-neutral-950 px-5 text-sm font-medium text-white hover:bg-neutral-800 lg:inline-flex' : 'hidden text-sm font-medium text-neutral-900 hover:text-brand-600 lg:inline'}
            data-testid="site-login"
          >
            Войти
          </Link>
          <button
            type="button"
            className="flex size-9 items-center justify-center text-neutral-900 lg:hidden"
            aria-label={open ? 'Закрыть меню' : 'Меню'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            data-testid="site-menu-toggle"
          >
            {open ? <X className="size-6" aria-hidden /> : <Menu className="size-6" aria-hidden />}
          </button>
        </div>
      </div>
      {open && (
        <nav aria-label="Разделы сайта" className={`max-h-[calc(100dvh-5rem)] overflow-y-auto bg-white lg:hidden ${landing ? 'mx-auto mt-2 max-w-[1180px] rounded-2xl shadow-lg' : 'border-t border-neutral-100'}`} data-testid="site-menu">
          <ul className="m-0 list-none px-4 py-2">
            {SITE_NAV.map((item) => (
              <li key={item.href} className="border-b border-neutral-100 py-2 last:border-0">
                {item.items ? (
                  <>
                    <div className="py-2 text-xs font-semibold tracking-widest text-neutral-400 uppercase">{item.label}</div>
                    <ul className="m-0 list-none p-0">
                      {item.items.map((i) => (
                        <li key={i.href}>
                          <Link href={i.href} className="block py-2 text-base text-neutral-700" onClick={() => setOpen(false)}>
                            {i.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <Link href={item.href} className="block py-2 text-base font-semibold text-neutral-900" onClick={() => setOpen(false)}>
                    {item.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
          {/* Вход и регистрация — внутри меню ✳ (10.12.2026, просьба владельца продукта): на узком экране в шапке
              только знак и кнопка меню. */}
          <div className="flex flex-col gap-2 border-t border-neutral-100 px-4 py-4">
            <Link href="/login" className="flex h-11 items-center justify-center rounded-xl bg-brand-600 text-base font-semibold text-white" onClick={() => setOpen(false)} data-testid="site-menu-login">
              Войти
            </Link>
            <Link href="/register" className="flex h-11 items-center justify-center rounded-xl border border-neutral-200 text-sm font-bold tracking-wider text-qtt-coral uppercase" onClick={() => setOpen(false)}>
              Регистрация
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
