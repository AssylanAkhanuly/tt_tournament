'use client';

import { buttonVariants } from '@heroui/react';
import Link from 'next/link';

import { DISPLAY, NUM } from './SiteFrame';

/* Тело страницы 404 ✳ (03.12.2026). */

export function NotFoundView() {
  return (
    <section className="relative isolate overflow-hidden bg-brand-950 text-white" data-testid="site-not-found">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_20%,color-mix(in_srgb,var(--color-brand-500)_30%,transparent),transparent_60%),linear-gradient(160deg,var(--color-brand-950),var(--color-brand-600))]" />
      <div className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 py-24 md:px-8 md:py-36">
        <div className={`${NUM} text-[9rem] text-brand-400 md:text-[14rem]`} aria-hidden>404</div>
        <h1 className={`${DISPLAY} m-0 text-3xl font-bold md:text-5xl`}>Страница не найдена</h1>
        <div className="flex flex-wrap gap-3">
          <Link href="/" className={buttonVariants({ variant: 'primary' })} data-testid="not-found-home">На главную</Link>
          <Link href="/calendar" className={buttonVariants({ variant: 'secondary' })}>Календарь</Link>
        </div>
      </div>
    </section>
  );
}
