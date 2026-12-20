'use client';

import { gsap } from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { useEffect, useId, useRef } from 'react';

import { ARC, BALL, FLIGHT, LETTERS, LOGO_VIEWBOX } from './qttLogoParts';

/* Знак QTT в шапке сайта — с заставкой ✳ (16.12.2026, просьбы владельца продукта: «анимировать сам
   знак, по ходу рисуется путь, без лишних отскоков, 5 с, нормальными средствами»). GSAP: буквы проявляются (0–0,4 с),
   мяч одним движением идёт по пути — вдоль дуги, вниз в «галочку» и вверх по её правому штриху на своё место над «T»
   (`MotionPathPlugin`), а дуга дорисовывается за ним следом (`DrawSVGPlugin` на штрихе маски по тому же пути,
   0,4–2,1 с). ✳ 20.12.2026 играет на своём месте в шапке на всех страницах: крупного знака по центру экрана на затемнении
   больше нет (просьба владельца продукта: «убрать центральный»). При каждой загрузке и обновлении страницы (переходы внутри сайта знак не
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
/** Секунды — значения наши: буквы, путь мяча, хвост. */
const T = { letters: 0.4, path: 1.7, tail: 0.3 };

/** `light` — знак на светлом, как на стр. 1 брендбука: дуга тёмно-синяя, мяч голубой (на тёмном — наоборот: голубая дуга,
 *  белый мяч). Под мышью заставка играет ещё раз ✳ 20.12.2026. */
export function QttLogoAnimated({ className = '', light = false }: { className?: string; light?: boolean }) {
  const CYAN = 'var(--color-sky-400)';
  const [arcFill, ballFill] = light ? ['currentColor', CYAN] : [CYAN, 'currentColor'];
  const play = useRef<gsap.core.Timeline | null>(null);
  const id = 'ql' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const letters = useRef<SVGGElement>(null);
  const stroke = useRef<SVGPathElement>(null);
  const ball = useRef<SVGCircleElement>(null);
  const tail = useRef<SVGPathElement>(null);

  useEffect(() => {
    // Каждая загрузка страницы (и обновление) ✳ 16.12.2026, просьба владельца продукта; переходы по сайту знак не
    // перезапускают — рамка с ним остаётся на месте.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      play.current = tl;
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
    });
    return () => ctx.revert();
  }, []);

  return (
    <svg viewBox={LOGO_VIEWBOX} role="img" aria-label="QAZ TABLE TENNIS" onMouseEnter={() => !play.current?.isActive() && play.current?.restart()} className={`overflow-visible ${className}`} data-testid="landing-topbar-logo">
      <defs>
        {/* Дуга проявляется по штриху маски вдоль того же пути, что у мяча. */}
        <mask id={`${id}-arc`} maskUnits="userSpaceOnUse">
          {/* Конец штриха — прямой: круглый выступал бы на полширины штриха вперёд, и дуга обгоняла бы мяч. */}
          <path ref={stroke} d={PATH} fill="none" stroke="white" strokeWidth={22} strokeLinecap="butt" strokeLinejoin="round" />
        </mask>
      </defs>
      <g ref={letters}>
        {LETTERS.map((p, i) => <path key={i} transform={p.transform} d={p.d} fill="currentColor" />)}
      </g>
      {/* Маска — на группе: у дуги своё преобразование, и маска ушла бы вместе с ним. */}
      <g mask={`url(#${id}-arc)`}>
        <path transform={ARC.transform} d={ARC.d} fill={arcFill} />
        <path ref={tail} d={TAIL} fill="none" stroke={arcFill} strokeWidth={TIP.width} strokeLinecap="butt" opacity={0} />
      </g>
      {/* Мяч стоит на своём месте; во время заставки GSAP ведёт его по пути. */}
      <circle ref={ball} r={BALL.r} cx={BALL.cx} cy={BALL.cy} fill={ballFill} />
    </svg>
  );
}
