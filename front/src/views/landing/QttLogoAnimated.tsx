'use client';

import { gsap } from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { useEffect, useId, useRef } from 'react';

import { ARC, BALL, FLIGHT, LANDING, LETTERS, LOGO_VIEWBOX } from './qttLogoParts';

/* Знак QTT в закреплённой полосе главной — с заставкой ✳ (16.12.2026, просьбы владельца продукта: «анимировать сам
   знак, по ходу рисуется путь, без лишних отскоков, 5 с, нормальными средствами»). GSAP: буквы проявляются (0–0,6 с),
   мяч одним движением идёт по пути — вдоль дуги, вниз в «галочку» и вверх по её правому штриху на своё место над «T»
   (`MotionPathPlugin`), а дуга дорисовывается за ним следом (`DrawSVGPlugin` на штрихе маски по тому же пути,
   0,6–4,4 с), до 5 с знак стоит. Раз за сессию вкладки; при «уменьшить движение» и на повторных заходах — знак сразу
   целиком. Части знака — `qttLogoParts.ts` (буквы, дуга, мяч, средняя линия дуги). */

gsap.registerPlugin(DrawSVGPlugin, MotionPathPlugin);

const SEEN = 'qtt-logo-intro-seen';
/** Путь мяча: средняя линия дуги, затем по правому штриху «галочки» на место мяча. */
const PATH = `${FLIGHT} L ${LANDING.x} ${LANDING.y} L ${BALL.cx} ${BALL.cy}`;
/** Секунды — значения наши, в сумме 5. */
const T = { letters: 0.6, path: 3.8, total: 5 };

export function QttLogoAnimated({ className = '' }: { className?: string }) {
  const id = 'ql' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const letters = useRef<SVGGElement>(null);
  const stroke = useRef<SVGPathElement>(null);
  const ball = useRef<SVGCircleElement>(null);

  useEffect(() => {
    if (sessionStorage.getItem(SEEN) === '1' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    sessionStorage.setItem(SEEN, '1');
    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      tl.set(stroke.current, { drawSVG: '0%' })
        // Мяч — в начало координат: MotionPath ведёт от текущего места, а путь записан в координатах знака.
        .set(ball.current, { opacity: 0, attr: { cx: 0, cy: 0 }, x: 0, y: 0 })
        .from(letters.current, { opacity: 0, scale: 0.94, transformOrigin: '50% 50%', duration: T.letters, ease: 'power2.out' })
        .set(ball.current, { opacity: 1 })
        .to(ball.current, { duration: T.path, ease: 'power1.inOut', motionPath: { path: PATH, start: 0, end: 1 } }, T.letters)
        .to(stroke.current, { drawSVG: '100%', duration: T.path, ease: 'power1.inOut' }, T.letters)
        .to({}, { duration: T.total - T.letters - T.path });
    });
    return () => ctx.revert();
  }, []);

  return (
    <svg viewBox={LOGO_VIEWBOX} role="img" aria-label="QAZ TABLE TENNIS" className={`overflow-visible ${className}`} data-testid="landing-topbar-logo">
      <defs>
        {/* Дуга проявляется по штриху маски вдоль того же пути, что у мяча. */}
        <mask id={`${id}-arc`} maskUnits="userSpaceOnUse">
          <path ref={stroke} d={PATH} fill="none" stroke="white" strokeWidth={22} strokeLinecap="round" />
        </mask>
      </defs>
      <g ref={letters}>
        {LETTERS.map((p, i) => <path key={i} transform={p.transform} d={p.d} fill="white" />)}
      </g>
      {/* Маска — на группе: у дуги своё преобразование, и маска ушла бы вместе с ним. */}
      <g mask={`url(#${id}-arc)`}>
        <path transform={ARC.transform} d={ARC.d} fill="var(--color-sky-400)" />
      </g>
      {/* Мяч стоит на своём месте; во время заставки GSAP ведёт его по пути. */}
      <circle ref={ball} r={BALL.r} cx={BALL.cx} cy={BALL.cy} fill="white" />
    </svg>
  );
}
