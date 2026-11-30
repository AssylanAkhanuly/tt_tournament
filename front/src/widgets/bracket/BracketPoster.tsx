'use client';

/* Сетка плей-офф как на сайте WTT ✳ (01.12.2026, решение владельца продукта: «как в WTT», образец —
   worldtabletennis.com → событие → «Draws»; до того — плакат лендинга Astana 2027, 23.11.2026).

   Светло-серое поле, круги — колонками слева направо, над каждой — заголовок заглавными («1/8 финала»,
   «Четвертьфинал», «Полуфинал», «Финал»). Матч — две белые строки в рамке: фото, фамилия заглавными и имя, метка
   позиции или посев серым в скобках («(A1)», «(3)»), справа счёт — у победителя красный жирный, у проигравшего
   серый. Идущий матч — красная точка «Идёт» под строками. Соединители — тонкие красные линии под прямым углом.

   Раскладка — рекурсией по дереву, а не координатами: матч (круг r, место s) растёт из матчей (r − 1, 2s) и
   (r − 1, 2s + 1); поддеревья одной высоты, поэтому центры детей — ровно на четверти и трёх четвертях, туда и
   идёт скобка. Сетка рисуется в своём размере и масштабируется под блок: `contain` — целиком (обзор турнира,
   последние круги), `width` — по ширине с прокруткой вниз (вся сетка в «Расписании»). */

import { useEffect, useRef, useState } from 'react';

import type { Bracket, Match, Side } from '@/entities/bracket/model';

const CARD_W = 230;
const GAP_W = 44; // скобка + линия к следующему кругу

/** Название круга по расстоянию до финала. */
function roundName(r: number, last: number) {
  const k = last - r;
  if (k === 0) return 'Финал';
  if (k === 1) return 'Полуфинал';
  if (k === 2) return 'Четвертьфинал';
  return `1/${2 ** k} финала`;
}

/** «Фамилия Имя» → фамилия заглавными, имя как есть (как «WANG Chuqin» у WTT). */
function NameText({ name }: { name: string }) {
  const [surname, ...rest] = name.split(/\s+/);
  return (
    <>
      <span className="uppercase">{surname}</span>
      {rest.length > 0 && ' ' + rest.join(' ')}
    </>
  );
}

function Row({ side, score, won, done, top }: { side: Side | null; score?: number | null; won: boolean; done: boolean; top: boolean }) {
  const tag = side ? (side.placeholder ? undefined : (side.tag ?? side.seed)) : undefined;
  return (
    <div
      className={'flex h-9 items-center gap-2 bg-white px-2.5 ' + (top ? 'border-b border-neutral-200' : '')}
      data-testid="poster-row"
      data-won={won || undefined}
    >
      {side && !side.placeholder ? (
        side.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={side.avatarUrl} alt="" draggable={false} className="size-5 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="size-5 shrink-0 rounded-full bg-neutral-200" />
        )
      ) : (
        <span className="size-5 shrink-0" />
      )}
      <span className={'min-w-0 flex-1 truncate text-[13px] ' + (side?.placeholder ? 'font-semibold text-neutral-400' : 'text-neutral-900')}>
        {side ? side.placeholder ? (side.tag ?? side.name) : <NameText name={side.name} /> : '—'}
        {tag !== undefined && <span className="ml-1 text-[11px] text-neutral-400">({tag})</span>}
      </span>
      <span className={'w-4 shrink-0 text-right text-[15px] tabular-nums ' + (won ? 'font-bold text-red-600' : done ? 'text-neutral-400' : 'text-neutral-300')}>{score ?? ''}</span>
    </div>
  );
}

function Card({ m }: { m: Match | undefined }) {
  const live = m?.status === 'live';
  const done = m?.status === 'done';
  return (
    <div className="flex flex-col gap-1" style={{ width: CARD_W }} data-testid="poster-match" data-match={m?.id} data-live={live || undefined}>
      <div className="overflow-hidden rounded-[4px] border border-neutral-200 shadow-[0_1px_2px_rgb(16_24_40_/_.05)]">
        <Row side={m?.a ?? null} score={m?.scoreA} won={m?.winner === 'a'} done={done} top />
        <Row side={m?.b ?? null} score={m?.scoreB} won={m?.winner === 'b'} done={done} top={false} />
      </div>
      <span className="flex h-3.5 items-center gap-1 px-1 text-[10.5px] text-neutral-500">
        {live && (
          <>
            <span className="size-1.5 rounded-full bg-red-600" /> Идёт
          </>
        )}
      </span>
    </div>
  );
}

/** Поддерево: дети — колонкой, скобка к их центрам, линия к матчу и сам матч. Подпись под карточкой (14 px +
 *  отступ) сдвигает центр карточки вверх — линии ведутся к центру строк, а не всего блока. */
function Sub({ at, r, s, min }: { at: (r: number, s: number) => Match | undefined; r: number; s: number; min: number }) {
  const card = <Card m={at(r, s)} />;
  if (r <= min) return <div className="py-2.5">{card}</div>;
  return (
    <div className="flex items-stretch">
      <div className="flex flex-col">
        <Sub at={at} r={r - 1} s={2 * s} min={min} />
        <Sub at={at} r={r - 1} s={2 * s + 1} min={min} />
      </div>
      <div className="relative shrink-0" style={{ width: GAP_W / 2 }}>
        <div className="absolute inset-x-0 border-y-[1.5px] border-r-[1.5px] border-red-600" style={{ top: 'calc(25% - 9px)', bottom: 'calc(25% + 9px)' }} />
      </div>
      <div className="flex items-center">
        <div className="h-[1.5px] bg-red-600" style={{ width: GAP_W / 2, marginTop: -18 }} />
        {card}
      </div>
    </div>
  );
}

export function BracketPoster({ bracket, lastRounds, fit = 'contain' }: {
  bracket: Bracket;
  /** Показать только последние N кругов вместе с финалом (3 — четвертьфинал, полуфинал и финал). */
  lastRounds?: number;
  fit?: 'contain' | 'width';
}) {
  const box = useRef<HTMLDivElement>(null);
  const poster = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const b = box.current;
    const p = poster.current;
    if (!b || !p) return;
    const ro = new ResizeObserver(() => {
      const byW = (b.clientWidth - 48) / p.offsetWidth;
      const s = Math.min(1, fit === 'width' ? byW : Math.min(byW, (b.clientHeight - 48) / p.offsetHeight));
      setScale(s);
      setHeight(p.offsetHeight * s);
    });
    ro.observe(b);
    ro.observe(p);
    return () => ro.disconnect();
  }, [fit]);

  const byKey = new Map(bracket.matches.map((m) => [m.round + ':' + m.slot, m]));
  const at = (r: number, s: number) => byKey.get(r + ':' + s);
  const last = Math.max(0, ...bracket.matches.map((m) => m.round));
  const min = Math.max(0, lastRounds ? last - lastRounds + 1 : 0);
  const rounds = Array.from({ length: last - min + 1 }, (_, i) => min + i);

  return (
    <div ref={box} className={'relative h-full w-full select-none bg-neutral-100 ' + (fit === 'width' ? 'overflow-y-auto' : 'overflow-hidden')} data-testid="bracket-poster">
      <div className="relative" style={{ height: fit === 'width' ? height + 48 : '100%' }}>
        <div
          ref={poster}
          className={'absolute left-6 flex flex-col gap-4 ' + (fit === 'width' ? 'top-6' : 'top-1/2')}
          style={{ transform: `translateY(${fit === 'width' ? '0' : '-50%'}) scale(${scale})`, transformOrigin: fit === 'width' ? '0 0' : '0 50%' }}
        >
          {/* Заголовки кругов — над колонками, как «ROUND OF 64 … FINAL» у WTT. */}
          <div className="flex" style={{ gap: GAP_W }}>
            {rounds.map((r) => (
              <p key={r} className="m-0 text-[15px] font-extrabold tracking-wide text-neutral-900 uppercase" style={{ width: CARD_W }} data-testid="poster-round">
                {roundName(r, last)}
              </p>
            ))}
          </div>
          <Sub at={at} r={last} s={0} min={min} />
        </div>
      </div>
    </div>
  );
}
