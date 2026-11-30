'use client';

/* Рамка страниц сайта ✳ (30.11.2026): шапка и подвал главной вокруг новостей и страницы соревнования — один
   вид на весь публичный сайт (SITE.md). */

import type { ReactNode } from 'react';

import { LandingFooter } from './LandingFooter';
import { LandingHeader } from './LandingHeader';

export const DISPLAY = 'font-[family-name:var(--font-poster)] uppercase';
export const NUM = 'font-[family-name:var(--font-jersey)] tabular-nums leading-none';

export function SiteFrame({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-neutral-900" data-testid={testId}>
      <LandingHeader />
      <main className="flex-1">{children}</main>
      <LandingFooter />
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
