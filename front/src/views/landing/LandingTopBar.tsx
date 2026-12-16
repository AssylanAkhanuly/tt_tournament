'use client';

import { Search, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import type { PartnerGroup } from '@/server/site/partners';
import logoInverse from '@/shared/kit/brand/qtt-logo-inverse.svg';
import { assetUrl } from '@/shared/kit/asset';

/* Закреплённая полоса главной ✳ (16.12.2026, образец — toulousefc.com): плитки партнёров слева, знак по центру, поиск и
   вход справа. Висит над всей главной; пока страница вверху — стоит внутри карточки первого экрана (под тонкой
   полосой), при прокрутке поднимается к краю экрана. Знак — QTT (белый), не прежний знак ФНТ (просьба владельца
   продукта 16.12.2026). */

const LOGO = assetUrl(logoInverse);
const PARTNER_TILES = 3;

export function LandingTopBar({ partners }: { partners: PartnerGroup[] }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const tiles = partners.flatMap((g) => g.partners).filter((p) => p.logo).slice(0, PARTNER_TILES);
  return (
    <div className={`pointer-events-none fixed inset-x-0 z-40 flex items-start justify-between px-6 transition-[top] duration-300 md:px-[7.5rem] ${scrolled ? 'top-3' : 'top-14 md:top-[4.75rem]'}`} data-testid="landing-topbar">
      <div className="pointer-events-auto flex gap-1.5 max-md:hidden">
        {tiles.map((p) => (
          <a key={p.id} href={p.url || '/partners'} target={p.url ? '_blank' : undefined} rel="noopener noreferrer" title={p.name} className="flex h-12 w-[60px] items-center justify-center rounded-xl bg-white p-2 transition hover:scale-105">
            <img src={p.logo!} alt={p.name} className="max-h-full max-w-full object-contain" />
          </a>
        ))}
      </div>
      <Link href="/" aria-label="На главную" className="pointer-events-auto absolute left-1/2 -translate-x-1/2">
        <img src={LOGO} alt="QAZ TABLE TENNIS" className={`w-auto transition-[height] duration-300 ${scrolled ? 'h-10' : 'h-12 md:h-16'}`} />
      </Link>
      <div className="pointer-events-auto ml-auto flex gap-1.5">
        <Link href="/search" aria-label="Поиск" className="flex size-10 items-center justify-center rounded-xl bg-white text-sky-950 transition hover:bg-yellow-400">
          <Search className="size-4" aria-hidden />
        </Link>
        <Link href="/login" aria-label="Войти" className="flex size-10 items-center justify-center rounded-xl bg-white text-sky-950 transition hover:bg-yellow-400" data-testid="landing-login">
          <UserRound className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
