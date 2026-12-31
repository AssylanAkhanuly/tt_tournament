'use client';

/* Галерея ✳ 20.12.2026 (просьба владельца продукта: «переделай»; образец — «Explore Museum», Emon Hasan, Dribbble): обложки
   последних альбомов стоят дугой, как стена зала вокруг зрителя. Под стеной ничего нет (его же просьба): название альбома —
   в подсказке и для чтецов.

   Положение стены — дробное: она едет за пальцем или мышью, после отпускания докатывается по скорости жеста и встаёт на
   ближайшую обложку; поймать можно и на ходу. Ещё листают тачпадом вбок и стрелками клавиатуры. Щелчок по средней обложке
   открывает альбом, по соседней — ставит её в середину. */

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';

import { Head } from './courtKit';
import { FILL, HEAD_LINK, INNER, WIDE } from './courtStyles';
import type { DesignProps } from './parts';
import { T } from '@/shared/i18n/Site';

type Album = DesignProps['data']['media']['albums'][number];

/** Место обложки на дуге по удалению от середины: сдвиг и глубина в единицах `--u`, поворот в градусах. */
const ARC = [
  { x: 0, z: -40, turn: 0 },
  { x: 292, z: 0, turn: 15 },
  { x: 556, z: 84, turn: 31 },
  { x: 772, z: 210, turn: 47 },
  { x: 930, z: 340, turn: 60 },
];
/** Дальше этого обложка за краем окна: там она меняет сторону, поэтому гаснет. */
const SEEN = 3;
/** Сколько обложек нужно, чтобы дуга была полной; альбомов меньше — идут вторым кругом. */
const FULL = 9;

/** Путь, после которого нажатие — уже перетаскивание, px; на сколько вперёд смотрит скорость, мс; за раз — не дальше, обложек. */
const SLOP = 5;
const THROW_MS = 260;
const THROW_MAX = 3;
/** Плавность доезда, мс: за это время остаётся около трети пути. */
const EASE_MS = 120;

/** Место на дробном удалении — между соседними строками `ARC` поровну. */
function placeAt(distance: number) {
  const d = Math.min(Math.abs(distance), ARC.length - 1);
  const i = Math.min(Math.floor(d), ARC.length - 2);
  const mix = (k: 'x' | 'z' | 'turn') => ARC[i][k] + (ARC[i + 1][k] - ARC[i][k]) * (d - i);
  return { x: Math.sign(distance) * mix('x'), z: mix('z'), turn: -Math.sign(distance) * mix('turn') };
}

function useWall(count: number) {
  const [pos, setPos] = useState(0);
  const now = useRef(0);
  const goal = useRef(0);
  const frame = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; from: number; step: number; moved: boolean; lastX: number; lastT: number; v: number } | null>(null);
  /** Только что перетащили — щелчок, которым закончился жест, не считается. */
  const dragged = useRef(false);

  const put = useCallback((v: number) => {
    now.current = v;
    setPos(v);
  }, []);

  const glide = useCallback(
    (to: number) => {
      goal.current = to;
      cancelAnimationFrame(frame.current);
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return put(to);
      let last = performance.now();
      const tick = (t: number) => {
        const left = to - now.current;
        if (Math.abs(left) < 0.001) return put(to);
        put(now.current + left * (1 - Math.exp(-Math.min(t - last, 48) / EASE_MS)));
        last = t;
        frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [put],
  );
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  /** Сколько точек экрана в одном шаге — расстояние до соседа: обложка едет ровно за пальцем. */
  const stepOf = (el: HTMLElement) => (el.offsetHeight / 520) * ARC[1].x;

  // Тачпад: прокрутка вбок ведёт стену за собой, затихла — встаёт на обложку. Слушатель свой: у React он пассивный, и
  // браузер ушёл бы «назад».
  useEffect(() => {
    const el = box.current;
    if (!el || count < 2) return;
    let rest = 0;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      cancelAnimationFrame(frame.current);
      put(now.current + e.deltaX / stepOf(el));
      window.clearTimeout(rest);
      rest = window.setTimeout(() => glide(Math.round(now.current)), 90);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      window.clearTimeout(rest);
      el.removeEventListener('wheel', wheel);
    };
  }, [count, glide, put]);

  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      dragged.current = false;
      if (count < 2 || (e.pointerType === 'mouse' && e.button !== 0)) return;
      cancelAnimationFrame(frame.current);
      drag.current = { id: e.pointerId, x: e.clientX, from: now.current, step: stepOf(e.currentTarget), moved: false, lastX: e.clientX, lastT: e.timeStamp, v: 0 };
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      if (!d.moved) {
        if (Math.abs(e.clientX - d.x) < SLOP) return;
        d.moved = true;
        d.x = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const dt = e.timeStamp - d.lastT;
      if (dt > 0) d.v = 0.7 * ((e.clientX - d.lastX) / dt) + 0.3 * d.v;
      d.lastX = e.clientX;
      d.lastT = e.timeStamp;
      put(d.from - (e.clientX - d.x) / d.step);
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      dragged.current = d.moved;
      // Палец остановился перед тем, как отпустить, — скорости уже нет.
      const v = e.type === 'pointercancel' || e.timeStamp - d.lastT > 80 ? 0 : d.v;
      const thrown = Math.max(-THROW_MAX, Math.min(THROW_MAX, (-v * THROW_MS) / d.step));
      const flick = Math.abs(v) > 0.3 && Math.round(now.current + thrown) === Math.round(d.from) ? -Math.sign(v) : 0;
      glide(Math.round(now.current + thrown) + flick);
    },
    onKeyDown: (e: KeyboardEvent) => {
      const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (!by || count < 2) return;
      e.preventDefault();
      glide(Math.round(goal.current) + by);
    },
  };
  return { pos, box, glide, dragged, handlers: { ...handlers, onPointerCancel: handlers.onPointerUp } };
}

export function Gallery({ data }: DesignProps) {
  const albums = data.media.albums.filter((a): a is Album & { cover: string } => !!a.cover);
  const wall = albums.length > 1 ? Array.from({ length: Math.ceil(FULL / albums.length) }, () => albums).flat() : albums;
  const n = wall.length;
  const { pos, box, glide, dragged, handlers } = useWall(n);
  if (!n) return null;
  const at = ((Math.round(pos) % n) + n) % n;
  const offset = (i: number) => {
    const d = (((i - pos) % n) + n) % n;
    return d > n / 2 ? d - n : d;
  };
  return (
    <section className="pt-16 md:pt-28" data-testid="preview-gallery">
      <div className={INNER}><Head title="Галерея"><Link href="/gallery" className={HEAD_LINK}><T>Все альбомы</T></Link></Head></div>
      <div
        ref={box}
        {...handlers}
        tabIndex={n > 1 ? 0 : undefined}
        role="group"
        aria-roledescription="карусель"
        aria-label="Альбомы"
        className={`${WIDE} relative -mt-4 h-[calc(var(--u)*520)] touch-pan-y overflow-hidden outline-none select-none [--u:clamp(.8px,100vw/1440,1.35px)] [perspective:calc(var(--u)*1150)] focus-visible:ring-2 focus-visible:ring-sky-950 focus-visible:ring-inset ${n > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
        data-testid="preview-albums"
      >
        {wall.map((a, i) => {
          const d = offset(i);
          const p = placeAt(d);
          const on = i === at;
          const opacity = Math.max(0, Math.min(1, (SEEN + 0.6 - Math.abs(d)) / 0.5));
          return (
            <Link
              key={i}
              href={`/gallery/${a.slug}`}
              draggable={false}
              tabIndex={on ? undefined : -1}
              aria-hidden={on ? undefined : true}
              aria-label={a.title}
              title={a.title}
              onClick={(e) => {
                if (on && !dragged.current) return;
                e.preventDefault();
                if (!dragged.current) glide(Math.round(pos + d));
              }}
              style={{ transform: `translate(-50%, -50%) translateX(calc(var(--u) * ${p.x.toFixed(2)})) translateZ(calc(var(--u) * ${p.z.toFixed(2)})) rotateY(${p.turn.toFixed(2)}deg)`, opacity: opacity.toFixed(3), pointerEvents: opacity > 0.05 ? undefined : 'none' } as CSSProperties}
              className="absolute top-1/2 left-1/2 block h-[calc(var(--u)*430)] w-[calc(var(--u)*286)] cursor-[inherit] overflow-hidden rounded-[1.25rem] bg-sky-950 outline-offset-4 outline-(--pv-accent) will-change-transform focus-visible:outline-2"
              data-testid="preview-album"
              data-offset={Math.round(d)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта */}
              <img src={a.cover} alt="" draggable={false} className={`${FILL} object-[50%_35%]`} />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
