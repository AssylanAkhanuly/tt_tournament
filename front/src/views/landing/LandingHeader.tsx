import { buttonVariants } from '@heroui/react';
import Link from 'next/link';

import { Brand } from '@/shared/kit/brand';

/* Шапка сайта: знак, переходы к разделам главной и вход в платформу. Переключателя языков пока нет —
   переводов главной нет, пустой переключатель обещал бы то, чего нет (SITE.md «Чего ещё нет»). */

/** Разделы сайта. Адреса — от корня (`/#…`): шапка та же на страницах новостей и соревнования ✳ 30.11.2026. */
export const SECTIONS = [
  { href: '/news', label: 'Новости' },
  { href: '/#competitions', label: 'Соревнования' },
  { href: '/#rating', label: 'Рейтинг' },
  { href: '/#partners', label: 'Партнёры' },
] as const;

export function LandingHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-brand-950/90 backdrop-blur" data-testid="site-header">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-4 md:px-8">
        <Link href="/" aria-label="На главную" className="shrink-0">
          <Brand inverse size="sm" />
        </Link>
        <nav aria-label="Разделы" className="hidden flex-1 items-center gap-6 md:flex">
          {SECTIONS.map((s) => (
            <a key={s.href} href={s.href} className="text-sm font-medium text-white/70 transition-colors hover:text-white">
              {s.label}
            </a>
          ))}
        </nav>
        <Link href="/login" className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'ml-auto md:ml-0' })} data-testid="site-login">
          Войти
        </Link>
      </div>
    </header>
  );
}
