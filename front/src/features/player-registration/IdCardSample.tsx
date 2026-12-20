/* Удостоверение личности РК — условная картинка, лицевая и оборотная сторона ✳ (21.12.2026, образец владельца продукта —
   плоская иллюстрация удостоверения со стока; саму картинку не берём: она платная и с водяным знаком, нарисовано своё).
   Раскладка как у настоящего: шапка на двух языках с печатью посередине, фото слева, поля, солнце фоном, уменьшенное фото,
   подпись, ИИН; на обороте штрихкод, флаг, номер, карта, чип, поля, волна и машиночитаемые строки. Без герба и без
   настоящих данных: вместо значений — названия полей. */

import type { ReactNode } from 'react';

const LABEL = 'fill-sky-950/55 text-[6.5px] font-medium';
const VALUE = 'fill-sky-950 text-[10px] font-semibold tracking-wide';

function Card({ id, children }: { id: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 342 216" className="block h-auto w-full drop-shadow-[0_10px_18px_rgb(12_20_57/0.22)]" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" className="[stop-color:var(--color-teal-50)]" />
          <stop offset="1" className="[stop-color:var(--color-cyan-100)]" />
        </linearGradient>
        <clipPath id={id + '-clip'}>
          <rect width="342" height="216" rx="14" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <rect width="342" height="216" fill={`url(#${id})`} />
        {children}
      </g>
    </svg>
  );
}

const Field = ({ x, y, label, value }: { x: number; y: number; label: string; value: string }) => (
  <>
    <text x={x} y={y} className={LABEL}>{label}</text>
    <text x={x} y={y + 12} className={VALUE}>{value}</text>
  </>
);

/** Солнце с лучами — мотив флага, фоном. */
function Sun({ cx, cy, r, className }: { cx: number; cy: number; r: number; className: string }) {
  const rays = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2;
    return `M${cx + Math.cos(a) * r * 1.2} ${cy + Math.sin(a) * r * 1.2}L${cx + Math.cos(a) * r * 1.65} ${cy + Math.sin(a) * r * 1.65}`;
  }).join('');
  return (
    <g className={className}>
      <circle cx={cx} cy={cy} r={r} />
      <path d={rays} strokeWidth="2.4" strokeLinecap="round" className="stroke-current" />
    </g>
  );
}

/** Плоский портрет человека в костюме. */
function Person({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <svg x={x} y={y} width={w} height={h} viewBox="0 0 80 100">
      <rect width="80" height="100" className="fill-white" />
      <path d="M6 100c2-20 14-27 34-27s32 7 34 27Z" className="fill-sky-950/85" />
      <path d="M33 73l7 18 7-18Z" className="fill-white" />
      <path d="M38.5 76h3l1.2 13-2.7 4-2.7-4Z" className="fill-sky-950" />
      <rect x="34" y="58" width="12" height="16" rx="4" className="fill-amber-200" />
      <ellipse cx="40" cy="44" rx="15" ry="18" className="fill-amber-200" />
      <path d="M25 42c-1-14 6-21 15-21s16 6 15 21c-3-6-6-9-15-9s-12 3-15 9Z" className="fill-sky-950/85" />
    </svg>
  );
}

export function IdCardFront() {
  return (
    <Card id="id-front">
      <Sun cx={222} cy={110} r={26} className="fill-cyan-200/70 text-cyan-200/70" />
      <text x="70" y="17" textAnchor="middle" className="fill-sky-950 text-[8px] font-bold">ҚАЗАҚСТАН РЕСПУБЛИКАСЫ</text>
      <text x="70" y="28" textAnchor="middle" className="fill-sky-950 text-[7.5px] font-semibold">ЖЕКЕ КУӘЛІК</text>
      <circle cx="171" cy="22" r="14" className="fill-teal-100 stroke-teal-600/50" strokeWidth="1.2" />
      <circle cx="171" cy="22" r="6" className="fill-amber-300/80" />
      <text x="272" y="17" textAnchor="middle" className="fill-sky-950 text-[8px] font-bold">РЕСПУБЛИКА КАЗАХСТАН</text>
      <text x="272" y="28" textAnchor="middle" className="fill-sky-950 text-[7.5px] font-semibold">УДОСТОВЕРЕНИЕ ЛИЧНОСТИ</text>
      <Person x={16} y={46} w={80} h={100} />
      <Field x={108} y={54} label="ТЕГІ / ФАМИЛИЯ" value="ФАМИЛИЯ" />
      <Field x={108} y={80} label="АТЫ / ИМЯ" value="ИМЯ" />
      <Field x={108} y={106} label="ӘКЕСІНІҢ АТЫ / ОТЧЕСТВО" value="ОТЧЕСТВО" />
      <Field x={108} y={132} label="ТУҒАН КҮНІ / ДАТА РОЖДЕНИЯ" value="ДД.ММ.ГГГГ" />
      <g className="opacity-60">
        <Person x={292} y={58} w={32} h={40} />
      </g>
      <text x="16" y="172" className={LABEL}>ЖСН / ИИН</text>
      <text x="52" y="173" className="fill-sky-950 font-mono text-[12px] font-bold tracking-[0.05em]">000000000000</text>
      <path d="M232 172c6-14 10-14 9-2s5-13 11-6 7 3 15-4" className="fill-none stroke-sky-950" strokeWidth="1.6" strokeLinecap="round" />
    </Card>
  );
}

const BARS = [3, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 1, 2, 3, 1, 2, 1, 3, 2, 1, 1, 2];
/** Штрихкод: чётные — чёрточки, нечётные — просветы; начало каждой — сумма прежних. */
const BAR_X = BARS.map((_, i) => 16 + BARS.slice(0, i).reduce((sum, w) => sum + w * 1.6 + 1.6, 0));
const MRZ = ['IDKAZ000000000000000000<<<', '0000000M0000000KAZ<<<<<<<0', 'ФАМИЛИЯ<<ИМЯ<<<<<<<<<<<<<<'];
/** Казахстан на карте — упрощённый контур. */
const MAP = 'M18 92l8-8 10 1 6-6 12 2 8-4 10 5 6 8-4 6 3 7-9 4-5 8-10-2-6 4-9-5-8 1-5-7-8-3Z';

export function IdCardBack() {
  return (
    <Card id="id-back">
      {BARS.map((w, i) => (i % 2 === 0 ? <rect key={i} x={BAR_X[i]} y="14" width={w * 1.6} height="22" className="fill-sky-950" /> : null))}
      <rect x="150" y="12" width="44" height="26" rx="2" className="fill-qtt-blue" />
      <circle cx="172" cy="23" r="5.5" className="fill-amber-300" />
      <path d="M163 31q9 4 18 0" className="fill-none stroke-amber-300" strokeWidth="1.5" />
      <text x="326" y="32" textAnchor="end" className="fill-sky-950 font-mono text-[13px] font-semibold">000000000</text>
      <path d="M0 120c60-26 120 10 200-8s110-24 142-18v70H0Z" className="fill-lime-100" />
      <path d={MAP} className="fill-amber-700/55" />
      <rect x="22" y="128" width="40" height="30" rx="5" className="fill-amber-300" />
      <path d="M22 143h40M42 128v30M32 135h20v16H32Z" className="fill-none stroke-amber-600/60" strokeWidth="1" />
      <Field x={96} y={54} label="ТУҒАН ЖЕРІ / МЕСТО РОЖДЕНИЯ" value="МЕСТО РОЖДЕНИЯ" />
      <Field x={96} y={80} label="ҰЛТЫ / НАЦИОНАЛЬНОСТЬ" value="НАЦИОНАЛЬНОСТЬ" />
      <Field x={96} y={106} label="БЕРГЕН ОРГАН / ОРГАН ВЫДАЧИ" value="ОРГАН ВЫДАЧИ" />
      <Field x={96} y={132} label="БЕРІЛГЕН КҮНІ / ДАТА ВЫДАЧИ — СРОК ДЕЙСТВИЯ" value="ДД.ММ.ГГГГ — ДД.ММ.ГГГГ" />
      <rect x="0" y="160" width="342" height="56" className="fill-cyan-100" />
      {MRZ.map((line, i) => (
        <text key={i} x="16" y={176 + i * 14} className="fill-sky-950/85 font-mono text-[11px] tracking-[0.16em]">{line}</text>
      ))}
    </Card>
  );
}

/** Обе стороны рядом. */
export function IdCardSample() {
  return (
    <span className="grid w-full grid-cols-2 gap-3">
      <IdCardFront />
      <IdCardBack />
    </span>
  );
}
