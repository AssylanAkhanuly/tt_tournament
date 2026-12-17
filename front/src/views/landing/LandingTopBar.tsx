'use client';

import { UserRound } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { QttLogoAnimated } from './QttLogoAnimated';

/* Закреплённая полоса главной ✳ (16.12.2026, образец — toulousefc.com): знак по центру, вход справа; плиток партнёров
   слева нет ✳ 17.12.2026 (замечание федерации: «спонсоры внизу уже есть»; название федерации — в заголовке первого
   экрана, docs/refs/zamechaniya-sayt-2026-12-17.md). Висит над всей главной; пока страница вверху — стоит внутри карточки первого экрана (под тонкой
   полосой), при прокрутке поднимается к краю экрана. Знак — QTT (белый), не прежний знак ФНТ (просьба владельца
   продукта 16.12.2026); при открытии он сам проигрывает заставку (`QttLogoAnimated`). */

export function LandingTopBar() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <div className={`pointer-events-none fixed inset-x-0 z-40 flex items-start justify-between px-6 transition-[top] duration-300 md:px-[7.5rem] ${scrolled ? 'top-3' : 'top-14 md:top-[4.75rem]'}`} data-testid="landing-topbar">
      <Link href="/" aria-label="На главную" className="pointer-events-auto absolute left-1/2 -translate-x-1/2">
        <QttLogoAnimated className={`w-auto transition-[height] duration-300 ${scrolled ? 'h-10' : 'h-12 md:h-16'}`} />
      </Link>
      <div className="pointer-events-auto ml-auto flex gap-1.5">
        <Link href="/login" aria-label="Войти" className="flex size-10 items-center justify-center rounded-xl bg-white text-sky-950 transition hover:bg-yellow-400" data-testid="landing-login">
          <UserRound className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
