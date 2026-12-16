'use client';

import { gsap } from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { ARC, BALL, FLIGHT, LETTERS, LOGO_VIEWBOX } from './qttLogoParts';

/* Знак QTT в закреплённой полосе главной — с заставкой ✳ (16.12.2026, просьбы владельца продукта: «анимировать сам
   знак, по ходу рисуется путь, без лишних отскоков, 5 с, нормальными средствами»). GSAP: буквы проявляются (0–0,4 с),
   мяч одним движением идёт по пути — вдоль дуги, вниз в «галочку» и вверх по её правому штриху на своё место над «T»
   (`MotionPathPlugin`), а дуга дорисовывается за ним следом (`DrawSVGPlugin` на штрихе маски по тому же пути,
   0,4–2,1 с); всего 3 с ✳ 16.12.2026 (было 5). На главной — в фокусе: знак крупно по центру экрана на затемнении и к
   3 с улетает на своё место в полосе, затемнение гаснет; на других страницах — на месте. При каждой загрузке и обновлении страницы (переходы внутри сайта знак не
   перезапускают); при «уменьшить движение» — знак сразу целиком. Части знака — `qttLogoParts.ts` (буквы, дуга, мяч, средняя линия дуги). */

gsap.registerPlugin(DrawSVGPlugin, MotionPathPlugin);

/** Середина торца правого штриха «галочки» и его толщина — из контура `ARC` (точки торца (196,46; 20,71) и
 *  (201,07; 26,25) в координатах знака). */
const TIP = { x: 198.77, y: 23.48, width: 7.2 };
/** Путь мяча: средняя линия дуги, к торцу «галочки», затем по прямой штриха на место мяча. */
const PATH = `${FLIGHT} L ${TIP.x} ${TIP.y} L ${BALL.cx} ${BALL.cy}`;
/** Хвост через просвет между «галочкой» и мячом ✳ 16.12.2026 («без зазора между мячом и путём»): в знаке мяч стоит
 *  отдельно, и в полёте он отрывался бы от дуги. Хвост тянется за мячом и после посадки втягивается в него. */
const TAIL = `M ${TIP.x} ${TIP.y} L ${BALL.cx} ${BALL.cy}`;
/** Секунды — значения наши, в сумме 3 ✳ 16.12.2026 (было 5): буквы, путь мяча, пауза, перелёт знака на место. */
const T = { letters: 0.4, path: 1.7, hold: 0.1, fly: 0.8, tail: 0.3 };
/** Насколько крупно знак стоит в фокусе на главной: доля ширины экрана, но не больше этого увеличения. */
const FOCUS_WIDTH = 0.55;
const FOCUS_MAX_SCALE = 5;

export function QttLogoAnimated({ className = '' }: { className?: string }) {
  const id = 'ql' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const svg = useRef<SVGSVGElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  // На главной заставка — в фокусе: знак крупно по центру экрана на затемнении, потом улетает на своё место.
  const home = usePathname() === '/';
  // Затемнение — порталом в корень рамки сайта (под закреплённой полосой со знаком, z-40): знак стоит внутри
  // сдвинутого (`translate`) блока, и `fixed` внутри него считался бы от этого блока, а не от экрана; а в body оно
  // легло бы поверх всей рамки (у неё свой слой, `isolate`) — и поверх знака.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(t);
  }, []);
  const letters = useRef<SVGGElement>(null);
  const stroke = useRef<SVGPathElement>(null);
  const ball = useRef<SVGCircleElement>(null);
  const tail = useRef<SVGPathElement>(null);

  useEffect(() => {
    // Каждая загрузка страницы (и обновление) ✳ 16.12.2026, просьба владельца продукта; переходы по сайту знак не
    // перезапускают — рамка с ним остаётся на месте.
    if (!mounted || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      if (home) tl.set(backdrop.current, { opacity: 1 });
      if (home && svg.current) {
        const r = svg.current.getBoundingClientRect();
        const scale = Math.min(FOCUS_MAX_SCALE, (window.innerWidth * FOCUS_WIDTH) / r.width);
        tl.set(svg.current, { x: window.innerWidth / 2 - (r.left + r.width / 2), y: window.innerHeight / 2 - (r.top + r.height / 2), scale, transformOrigin: '50% 50%' });
      }
      tl.set(stroke.current, { drawSVG: '0%' })
        .set(tail.current, { drawSVG: '0% 100%', opacity: 1 })
        // Мяч — в начало координат: MotionPath ведёт от текущего места, а путь записан в координатах знака.
        .set(ball.current, { opacity: 0, attr: { cx: 0, cy: 0 }, x: 0, y: 0 })
        .from(letters.current, { opacity: 0, scale: 0.94, transformOrigin: '50% 50%', duration: T.letters, ease: 'power2.out' })
        .set(ball.current, { opacity: 1 })
        .to(ball.current, { duration: T.path, ease: 'power1.inOut', motionPath: { path: PATH, start: 0, end: 1 } }, T.letters)
        .to(stroke.current, { drawSVG: '100%', duration: T.path, ease: 'power1.inOut' }, T.letters)
        .to(tail.current, { drawSVG: '100% 100%', duration: T.tail, ease: 'power2.in' }, T.letters + T.path)
        .set(tail.current, { opacity: 0 });
      const at = T.letters + T.path + T.hold;
      if (home) tl.to(svg.current, { x: 0, y: 0, scale: 1, duration: T.fly, ease: 'power3.inOut' }, at).to(backdrop.current, { opacity: 0, duration: T.fly, ease: 'power2.in' }, at);
      else tl.to({}, { duration: T.fly }, at);
    });
    return () => ctx.revert();
  }, [home, mounted]);

  return (
    <>
      {/* Затемнение под знаком в фокусе: всегда в разметке главной, видно только во время заставки. */}
      {home && mounted && createPortal(<div ref={backdrop} className="pointer-events-none fixed inset-0 z-30 bg-[color-mix(in_srgb,var(--color-sky-950)_82%,transparent)] opacity-0" aria-hidden data-testid="logo-focus-backdrop" />, document.querySelector('[data-testid="site-chrome"]') ?? document.body)}
    <svg ref={svg} viewBox={LOGO_VIEWBOX} role="img" aria-label="QAZ TABLE TENNIS" className={`overflow-visible ${className}`} data-testid="landing-topbar-logo">
      <defs>
        {/* Дуга проявляется по штриху маски вдоль того же пути, что у мяча. */}
        <mask id={`${id}-arc`} maskUnits="userSpaceOnUse">
          {/* Конец штриха — прямой: круглый выступал бы на полширины штриха вперёд, и дуга обгоняла бы мяч. */}
          <path ref={stroke} d={PATH} fill="none" stroke="white" strokeWidth={22} strokeLinecap="butt" strokeLinejoin="round" />
        </mask>
      </defs>
      <g ref={letters}>
        {LETTERS.map((p, i) => <path key={i} transform={p.transform} d={p.d} fill="white" />)}
      </g>
      {/* Маска — на группе: у дуги своё преобразование, и маска ушла бы вместе с ним. */}
      <g mask={`url(#${id}-arc)`}>
        <path transform={ARC.transform} d={ARC.d} fill="var(--color-sky-400)" />
        <path ref={tail} d={TAIL} fill="none" stroke="var(--color-sky-400)" strokeWidth={TIP.width} strokeLinecap="butt" opacity={0} />
      </g>
      {/* Мяч стоит на своём месте; во время заставки GSAP ведёт его по пути. */}
      <circle ref={ball} r={BALL.r} cx={BALL.cx} cy={BALL.cy} fill="white" />
    </svg>
    </>
  );
}
