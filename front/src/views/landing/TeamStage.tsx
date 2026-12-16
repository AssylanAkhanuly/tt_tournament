'use client';

/* Карусель сборной на тёмной «сцене» ✳ (12.12.2026, образец владельца продукта — «Chelsea FC. UI redesign &
   animation concept», pinterest.com/pin/377528381269716743; SITE.md «Сборные»). Один раздел — одна сцена: тренеры,
   мужчины, женщины (вкладок нет, его же решение). Щиты: выбранный крупно по центру, соседи меньше и тусклее. На щите —
   человек без фона, за ним крупно место в рейтинге, сбоку вертикально — состав, внизу имя и фамилия; под щитом — должность
   тренера или призовые места. Возраста, региона и рейтинга здесь нет (его же решение) — они в карточке рейтинга, её
   открывает щелчок по выбранному. Выбирают щелчком по соседу, стрелками (и с клавиатуры), перетаскиванием пальцем или
   мышью, горизонтальной прокруткой тачпада.

   Движение ✳ (12.12.2026): положение — дробное (`pos`), место, размер и яркость щитов считаются от него, поэтому ряд идёт
   за пальцем, а после — доезжает до ближайшего; быстрый взмах перелистывает и без длинного пути. CSS-переходов нет: при
   круге щит перелетал бы через всю сцену, а так он гаснет у края и появляется с другой стороны.

   Снимок «в рост» без фона (`figure`) выступает за верх щита, как у образца; обычное фото заполняет щит; нет ни того, ни
   другого — силуэт без лица (`silhouette-*`, fal.ai): живое лицо читалось бы как снимок самого спортсмена. */

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';


import { CONDENSED } from './landingStyles';
import { DISPLAY, NUM } from './SiteFrame';
import type { Person } from './teamPeople';

/** Место щита на сцене: сдвиг от центра в долях её ширины (`--step`), масштаб и яркость — по удалённости. */
const PLACE = [
  { x: 0, scale: 1, opacity: 1 },
  { x: 1, scale: 0.74, opacity: 0.62 },
  { x: 1.8, scale: 0.58, opacity: 0.4 },
  { x: 2.5, scale: 0.46, opacity: 0 },
];

/** Место щита на дробном удалении: между соседними строками `PLACE` — поровну. */
function placeAt(distance: number) {
  const d = Math.min(Math.abs(distance), PLACE.length - 1);
  const i = Math.min(Math.floor(d), PLACE.length - 2);
  const k = d - i;
  const mix = (key: 'x' | 'scale' | 'opacity') => PLACE[i][key] + (PLACE[i + 1][key] - PLACE[i][key]) * k;
  return { x: Math.sign(distance) * mix('x'), scale: mix('scale'), opacity: mix('opacity') };
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Силуэт своего пола, один и тот же у человека; пол неизвестен — один из двух. */
function silhouette(id: string, sex: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const kind = sex === 'm' || sex === 'f' ? sex : h % 2 ? 'f' : 'm';
  return `/national/players/silhouette-${kind}${1 + ((h >>> 1) % 2)}.webp`;
}

const SHIELD = '[mask:url(/site/shield.svg)_center/100%_100%_no-repeat]';
/** Тот же щит без верхней кромки: снимок без фона выступает над ним на пятую часть высоты. */
const SHIELD_OPEN = 'absolute inset-x-0 bottom-0 h-[120%] [mask:url(/site/shield-open.svg)_center/100%_100%_no-repeat]';

/** Фамилия крупно, имя над ней; запись не «Фамилия Имя Отчество» (со скобками, длиннее) — целиком и мельче. */
function nameOf(name: string): { first: string; last: string; whole: boolean } {
  const w = name.split(/\s+/);
  return w.length > 3 || /[([]/.test(name) ? { first: '', last: name, whole: true } : { first: w[1] ?? '', last: w[0], whole: false };
}

function Picture({ a }: { a: Person }) {
  if (!a.figure && a.photo) {
    // eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища
    return <img src={a.photo} alt="" draggable={false} className={`absolute inset-0 size-full object-cover object-top ${SHIELD}`} data-testid="team-athlete-photo" data-photo="photo" />;
  }
  return (
    <span className={SHIELD_OPEN}>
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур */}
      <img
        src={a.figure ?? silhouette(a.id, a.sex)}
        alt=""
        draggable={false}
        className="absolute bottom-0 left-1/2 h-[92%] w-auto max-w-none -translate-x-1/2"
        data-testid="team-athlete-photo"
        data-photo={a.figure ? 'figure' : 'none'}
      />
    </span>
  );
}

/** Под щитом: должность тренера или призовые места спортсмена. */
function Under({ a }: { a: Person }) {
  if (a.role) return <p className="m-0 text-base font-medium text-white/80" data-testid="team-role">{a.role}</p>;
  if (!a.achievements.length) return null;
  return (
    <ul className="m-0 flex list-none flex-wrap justify-center gap-2 p-0" data-testid="team-achievements">
      {a.achievements.slice(0, 3).map((x) => (
        <li key={x.tournamentId} className="inline-flex max-w-full items-center gap-2 rounded-full bg-white/10 py-1 pr-3.5 pl-1 text-[13px] text-white/85" data-testid="team-achievement" data-place={x.place}>
          <span className={`${NUM} flex size-6 shrink-0 items-center justify-center rounded-full bg-white text-[13px] text-(--deep)`}>{x.place}</span>
          <span className="truncate">{x.tournament}</span>
          {x.year && <span className="shrink-0 text-white/50">{x.year}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Цвет раздела ✳ (12.12.2026, просьба владельца продукта: «у разделов — разные»). ✳ 16.12.2026 — синие тона палитры
    главной (рамка сайта по образцу toulousefc.com, брендбуку не следуем): тренеры — глубокий синий, мужчины — голубой,
    женщины — с красным отсветом, как вкладки образца. */
const TONE = {
  navy: '[--base:var(--color-sky-800)] [--deep:var(--color-sky-950)] [--glow:var(--color-sky-500)]',
  teal: '[--base:var(--color-sky-600)] [--deep:var(--color-sky-950)] [--glow:var(--color-sky-300)]',
  violet: '[--base:var(--color-sky-700)] [--deep:var(--color-sky-950)] [--glow:color-mix(in_srgb,var(--color-rose-500)_60%,var(--color-sky-500))]',
};

/** Путь, после которого нажатие — уже перетаскивание, а не щелчок. */
const SLOP = 6;
/** Взмах: насколько вперёд смотрит скорость, мс. */
const FLING_MS = 160;

export function TeamStage({ title, people: list, tone, testId, itemTestId }: { title: string; people: Person[]; tone: keyof typeof TONE; testId: string; itemTestId: string }) {
  const n = list.length;
  const loop = n >= 3;
  const [pos, setPos] = useState(0);
  const at = ((Math.round(pos) % n) + n) % n;
  const current = list[at];
  const now = useRef(0);
  const goal = useRef(0);
  const frame = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; from: number; step: number; moved: boolean; lastX: number; lastT: number; v: number } | null>(null);
  /** Только что перетащили — щелчок, которым закончился жест, не считается. */
  const dragged = useRef(false);

  const put = useCallback((v: number) => {
    now.current = v;
    setPos(v);
  }, []);

  /** Доехать до щита: каждый кадр — доля оставшегося пути, так новый толчок подхватывает движение без рывка. */
  const glide = useCallback(
    (to: number) => {
      const target = loop ? to : Math.max(0, Math.min(n - 1, to));
      goal.current = target;
      cancelAnimationFrame(frame.current);
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return put(target);
      let last = performance.now();
      const tick = (t: number) => {
        const left = target - now.current;
        if (Math.abs(left) < 0.002) return put(target);
        put(now.current + left * (1 - Math.exp(-Math.min(t - last, 48) / 95)));
        last = t;
        frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [loop, n, put],
  );
  const go = useCallback((by: number) => glide(Math.round(goal.current) + by), [glide]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Тачпад: горизонтальная прокрутка над сценой листает. Слушатель свой — у React он пассивный, и браузер ушёл бы «назад».
  useEffect(() => {
    const el = stage.current;
    if (!el || n < 2) return;
    let sum = 0;
    let quiet = 0;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (e.timeStamp < quiet) return;
      sum += e.deltaX;
      if (Math.abs(sum) < 50) return;
      go(Math.sign(sum));
      sum = 0;
      quiet = e.timeStamp + 380;
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [go, n]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    dragged.current = false;
    if (n < 2 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    // Шаг сцены в точках — расстояние до соседа: щит едет ровно за пальцем.
    const card = e.currentTarget.querySelector('li');
    const step = (card ? parseFloat(getComputedStyle(card).getPropertyValue('--step')) / 100 : 0.25) * e.currentTarget.clientWidth;
    drag.current = { id: e.pointerId, x: e.clientX, from: now.current, step: step || 300, moved: false, lastX: e.clientX, lastT: e.timeStamp, v: 0 };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(dx) < SLOP) return;
      d.moved = true;
      // Начало — отсюда, иначе ряд прыгнул бы на порог; поймали на ходу — с того места, где застали.
      d.x = e.clientX;
      d.from = now.current;
      cancelAnimationFrame(frame.current);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const dt = e.timeStamp - d.lastT;
    if (dt > 0) d.v = 0.6 * ((e.clientX - d.lastX) / dt) + 0.4 * d.v;
    d.lastX = e.clientX;
    d.lastT = e.timeStamp;
    const to = d.from - dx / d.step;
    // За краем списка без круга — тянется втрое туже.
    const over = loop ? 0 : to < 0 ? to : to > n - 1 ? to - (n - 1) : 0;
    put(to - over * 0.66);
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) return;
    dragged.current = true;
    // Палец остановился перед тем, как отпустить, — скорости уже нет.
    const v = e.type === 'pointercancel' || e.timeStamp - d.lastT > 80 ? 0 : d.v;
    const ahead = now.current - (v * FLING_MS) / d.step;
    const start = Math.round(d.from);
    // Короткий быстрый взмах — хотя бы на одного; за раз — не больше двух.
    const flick = Math.abs(v) > 0.35 && Math.round(ahead) === start ? start - Math.sign(v) : Math.round(ahead);
    glide(Math.max(start - 2, Math.min(start + 2, flick)));
  };

  /** Насколько щит правее центра; с троих — по кругу: соседи есть с обеих сторон. */
  const offset = (i: number) => {
    if (!loop) return i - pos;
    const d = (((i - pos) % n) + n) % n;
    return d > n / 2 ? d - n : d;
  };
  const arrow = 'flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-white/15 p-0 text-white transition-colors hover:bg-yellow-400 hover:text-sky-950';
  return (
    <section
      className={`relative isolate mx-2 overflow-hidden rounded-[28px] bg-[radial-gradient(ellipse_70%_75%_at_50%_45%,color-mix(in_srgb,var(--glow)_45%,var(--base)),transparent_75%),linear-gradient(180deg,var(--deep),var(--base))] text-white md:mx-6 md:rounded-[40px] ${TONE[tone]}`}
      aria-label={title}
      data-testid={testId}
    >
      <h2 className={`${CONDENSED} m-0 px-5 pt-10 text-center text-4xl text-yellow-400 md:pt-14 md:text-6xl`}>{title}</h2>
          <div
            ref={stage}
            className="cursor-grab touch-pan-y [container-type:inline-size] outline-none select-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-inset active:cursor-grabbing"
            tabIndex={0}
            role="group"
            aria-roledescription="карусель"
            aria-label={title}
            onKeyDown={(e: KeyboardEvent) => {
              if (e.key === 'ArrowLeft') go(-1);
              else if (e.key === 'ArrowRight') go(1);
              else return;
              e.preventDefault();
            }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            data-testid="team-carousel"
          >
            <ul className="relative m-0 h-[calc(var(--w)*1.4*1.2+5rem)] list-none p-0 [--step:60cqw] [--w:min(62cqw,19rem)] md:[--step:23.5cqw] md:[--w:clamp(15rem,22cqw,22rem)]">
              {list.map((a, i) => {
                const d = offset(i);
                const p = placeAt(d);
                // У стыка круга щит гаснет полностью: там он меняет сторону.
                const opacity = p.opacity * (loop ? clamp01((n / 2 - Math.abs(d)) * 2) : 1);
                const on = i === at;
                /** Подписи выбранного и соседа сменяются вместе с движением. */
                const big = clamp01(1 - 2 * Math.abs(d));
                const small = clamp01(2 * Math.abs(d) - 1);
                const { first, last, whole } = nameOf(a.name);
                return (
                  <li
                    key={a.id}
                    className="absolute bottom-14 left-1/2 aspect-[300/420] w-(--w) origin-center will-change-transform"
                    style={{
                      transform: `translateX(calc(-50% + var(--step) * ${p.x.toFixed(4)})) scale(${p.scale.toFixed(4)})`,
                      opacity: opacity.toFixed(3), zIndex: 20 - Math.round(Math.abs(d) * 4), pointerEvents: opacity > 0.05 ? undefined : 'none',
                    } as CSSProperties}
                    aria-hidden={opacity > 0.05 ? undefined : true}
                    data-testid={itemTestId}
                    data-athlete={a.name}
                    data-on={on}
                  >
                    <Link
                      // У тренера своей страницы нет: щелчок только ставит его в центр.
                      href={a.href ?? '/teams'}
                      draggable={false}
                      tabIndex={on ? undefined : -1}
                      aria-label={a.name}
                      onClick={(e: MouseEvent) => {
                        // Сосед щелчком встаёт в центр; после жеста щелчок не считается.
                        if (on && a.href && !dragged.current) return;
                        e.preventDefault();
                        if (!dragged.current) glide(Math.round(now.current + d));
                      }}
                      className={`absolute inset-0 block text-white ${on && a.href ? 'cursor-pointer' : 'cursor-[inherit]'}`}
                    >
                      <span className={`absolute inset-0 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-white)_16%,transparent),color-mix(in_srgb,var(--glow)_45%,transparent))] ${SHIELD}`} aria-hidden />
                      {a.place && (
                        // Число обрезано щитом. Одна цифра по центру ушла бы за человека целиком — стоит слева.
                        <span className={`pointer-events-none absolute inset-0 overflow-hidden ${SHIELD}`}>
                          <span
                            className={`${NUM} absolute top-[13%] font-bold whitespace-nowrap text-white/60 ${a.place < 10 ? 'left-[3%] text-[calc(var(--w)*0.95)]' : 'left-1/2 -translate-x-1/2'} ${a.place < 10 ? '' : a.place < 100 ? 'text-[calc(var(--w)*0.82)]' : 'text-[calc(var(--w)*0.54)]'}`}
                            title="Место в рейтинге"
                            data-testid="team-place"
                          >
                            {a.place}
                          </span>
                        </span>
                      )}
                      <Picture a={a} />
                      <span className={`absolute inset-0 bg-[linear-gradient(0deg,var(--deep)_6%,color-mix(in_srgb,var(--deep)_55%,transparent)_24%,transparent_48%)] ${SHIELD}`} aria-hidden />
                      {a.side && big > 0 && (
                        <span
                          className="absolute bottom-[14%] left-[calc(100%+1.25rem)] hidden rotate-180 text-[13px] font-semibold tracking-wide whitespace-nowrap uppercase [writing-mode:vertical-rl] md:block"
                          style={{ opacity: big }}
                          data-testid="team-squad"
                        >
                          {a.side}
                        </span>
                      )}
                      <span className="absolute -bottom-8 left-1/2 flex w-max max-w-[92cqw] -translate-x-1/2 flex-col items-center text-center" style={{ opacity: big }} aria-hidden={!on}>
                        {first && <span className="text-xl font-medium md:text-2xl">{first}</span>}
                        <span className={`${DISPLAY} leading-none font-bold ${whole ? 'max-w-[calc(var(--w)*1.5)] text-2xl md:text-3xl' : 'text-4xl md:text-[3.25rem]'}`} data-testid="team-athlete-surname">
                          {last}
                        </span>
                      </span>
                      <span className={`absolute bottom-[6%] left-1/2 w-max max-w-(--w) -translate-x-1/2 px-4 text-center font-semibold ${whole ? 'text-lg leading-tight' : 'text-xl'}`} style={{ opacity: small }} aria-hidden>
                        {last}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="mx-auto flex min-h-12 w-full max-w-5xl items-center justify-center gap-5 px-5 pt-2 pb-12 md:pb-16">
            <button type="button" onClick={() => go(-1)} disabled={n < 2} aria-label="Предыдущий" className={`${arrow} disabled:invisible max-md:hidden`} data-testid="team-prev">
              <ChevronLeft size={22} />
            </button>
            <div className="min-w-0 text-center" aria-live="polite" data-testid="team-current" data-athlete={current.name}>
              <Under a={current} />
            </div>
            <button type="button" onClick={() => go(1)} disabled={n < 2} aria-label="Следующий" className={`${arrow} disabled:invisible max-md:hidden`} data-testid="team-next">
              <ChevronRight size={22} />
            </button>
          </div>
    </section>
  );
}
