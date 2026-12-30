'use client';

/* Крупная цифра контуром ✳ (31.12.2026, замечание владельца продукта: «линии внутри цифр»). Inter — вариативная: штрихи цифры лежат в ней
   отдельными фигурами внахлёст, и `-webkit-text-stroke` обводит каждую. Здесь обводка видна только снаружи: маска красит белым
   обводку, а чёрным — саму цифру поверх. Фон под цифрой может быть любым. Цвет и размер — от родителя (`currentColor`, `1em`). */

import { useId } from 'react';

export function OutlineNumber({ value, className = '', testId }: { value: number; className?: string; testId?: string }) {
  const id = useId();
  const text = String(value);
  const width = text.length * 0.63 + 0.06;
  return (
    <span className={'inline-block font-[family-name:var(--font-jersey)] leading-none font-extrabold tabular-nums select-none ' + className} data-testid={testId}>
      <span className="sr-only">{text}</span>
      <svg aria-hidden className="block overflow-visible" style={{ width: `${width}em`, height: '0.76em' }}>
        <mask id={id} maskUnits="userSpaceOnUse" x="-5%" y="-5%" width="110%" height="110%">
          <text x="50%" y="0.745em" textAnchor="middle" fill="black" stroke="white" strokeWidth="3" strokeLinejoin="round" style={{ paintOrder: 'stroke', letterSpacing: '-0.03em' }}>{text}</text>
        </mask>
        <rect x="-5%" y="-5%" width="110%" height="110%" fill="currentColor" mask={`url(#${id})`} />
      </svg>
    </span>
  );
}
