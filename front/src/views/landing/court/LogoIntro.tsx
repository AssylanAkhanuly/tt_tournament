'use client';

/* Заставка знака при загрузке сайта ✳ 25.12.2026 (просьба владельца продукта: «при загрузке — анимация знака на весь экран, потом
   переезжает в шапку»). Песочный экран во всё окно, посередине крупный знак QTT рисуется своей заставкой (`QttLogoAnimated`: буквы,
   мяч по дуге, 2,4 с); затем знак уменьшается и летит на место знака в «язычке» шапки (`data-logo-target` у `Tongue`), а экран
   гаснет, открывая страницу. Один раз на загрузку: переходы по сайту и смена рамки (сайт → рейтинг) её не повторяют. Щелчок —
   пропустить. При «уменьшить движение» заставки нет; не запустился скрипт — она сама гаснет через 6 с (`animate-intro-failsafe`).
   Длительности — наши. */

import { gsap } from 'gsap';
import { useEffect, useRef, useState } from 'react';

import { QttLogoAnimated } from '../QttLogoAnimated';

/** Заставка уже была в этой загрузке страницы (переживает переходы внутри сайта, сбрасывается обновлением). */
let played = false;
/** Секунды: знак рисуется, перелёт в шапку, угасание экрана. */
const T = { draw: 2.5, fly: 0.9, fade: 0.55 };

export function LogoIntro() {
  // (после первой заставки рамка, смонтированная заново при переходе, сразу без неё)
  const [on, setOn] = useState(() => !played);
  const ground = useRef<HTMLDivElement>(null);
  const logo = useRef<HTMLDivElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    const target = document.querySelector<HTMLElement>('[data-logo-target]');
    const show = () => { if (target) target.style.opacity = ''; };
    if (played || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      played = true; show();
      const f = requestAnimationFrame(() => setOn(false));
      return () => cancelAnimationFrame(f);
    }
    played = true;
    if (target) target.style.opacity = '0';
    const end = () => { show(); setOn(false); };
    const ctx = gsap.context(() => {
      const t = gsap.timeline({ delay: T.draw, onComplete: end });
      tl.current = t;
      const b = logo.current!.getBoundingClientRect();
      const r = target?.getBoundingClientRect();
      if (r && r.width) {
        t.to(logo.current, { x: r.left + r.width / 2 - (b.left + b.width / 2), y: r.top + r.height / 2 - (b.top + b.height / 2), scale: r.width / b.width, duration: T.fly, ease: 'power3.inOut' })
          .to(ground.current, { opacity: 0, duration: T.fade, ease: 'power1.out' }, T.fly - T.fade);
      } else {
        t.to([logo.current, ground.current], { opacity: 0, duration: T.fade });
      }
    });
    return () => { ctx.revert(); show(); };
  }, []);

  if (!on) return null;
  const skip = () => tl.current?.progress(1);
  return (
    <div className="fixed inset-0 z-[70] animate-intro-failsafe motion-reduce:hidden" onClick={skip} data-testid="logo-intro" aria-hidden>
      <div ref={ground} className="absolute inset-0 bg-(--pv-page)" />
      <div className="absolute inset-0 flex items-center justify-center">
        <div ref={logo} className="origin-center will-change-transform">
          <QttLogoAnimated light className="h-auto w-[min(72vw,520px)] text-sky-950" />
        </div>
      </div>
    </div>
  );
}
