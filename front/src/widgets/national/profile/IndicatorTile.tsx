'use client';

/* Плитки-показатели своей карточки судьи ✳ (08.12.2026, просьба владельца продукта: «четыре показателя вместо прежних,
   интереснее — по образцам»; образцы — карточки «Patient Record», «Order Status» и «Customer Satisfaction» с Pinterest):
   шапка со значком и стрелкой, число крупно, под ним своя картинка — полукольцо делений, полоса из долей с подписями
   точками или столбики по месяцам. Плитка нажимается целиком: страница или окно. */

import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { CARD } from './ui';

export type IndicatorTone = 'ok' | 'soon' | 'bad' | 'plain';

const INK: Record<IndicatorTone, string> = { ok: 'text-emerald-600', soon: 'text-amber-600', bad: 'text-qtt-coral', plain: 'text-neutral-900' };

export function IndicatorTile({
  icon,
  label,
  value,
  unit,
  aside,
  tone = 'plain',
  visual,
  onPress,
  testId,
  data,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  /** Мелко после числа: «дн.», «турниров». */
  unit?: ReactNode;
  /** Справа от числа: чип состояния, «попыток 2». */
  aside?: ReactNode;
  tone?: IndicatorTone;
  /** Картинка под числом: полукольцо, полоса долей, столбики. */
  visual?: ReactNode;
  onPress: () => void;
  testId: string;
  /** Атрибуты для проверок (`data-status` и т. п.). */
  data?: Record<string, string>;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      data-testid={testId}
      {...data}
      className={CARD + ' min-h-44 cursor-pointer gap-4 p-5 text-left transition-colors hover:border-neutral-300'}
    >
      <span className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">{icon}</span>
        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{label}</span>
        <ChevronRight size={16} className="shrink-0 text-neutral-400" />
      </span>
      <span className="flex items-end justify-between gap-3">
        <span className="flex items-baseline gap-1.5">
          <span className={'text-[30px] leading-none font-bold tabular-nums ' + INK[tone]} data-testid={testId + '-value'}>
            {value}
          </span>
          {unit && <span className="text-[13px] text-neutral-500">{unit}</span>}
        </span>
        {aside && <span className="shrink-0 text-[12px] text-neutral-500">{aside}</span>}
      </span>
      {visual && <span className="mt-auto block">{visual}</span>}
    </button>
  );
}

/** Полоса из долей с подписями точками под ней — как «Order Status» образца. Доли с нулём не рисуются. */
export function SegmentBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  return (
    <span className="flex flex-col gap-2">
      <span className="flex h-2 gap-1 overflow-hidden rounded-full bg-neutral-100">
        {total > 0 && parts.filter((p) => p.value > 0).map((p) => <span key={p.label} className={'h-full rounded-full ' + p.color} style={{ flexGrow: p.value }} />)}
      </span>
      <span className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-neutral-500">
        {parts.map((p) => (
          <span key={p.label} className="flex items-center gap-1.5">
            <span className={'size-2 rounded-full ' + p.color} />
            {p.label} <b className="font-semibold text-neutral-800 tabular-nums">{p.value}</b>
          </span>
        ))}
      </span>
    </span>
  );
}

/** Полукольцо делений — как «Customer Satisfaction» образца: закрашенная доля — `share`. */
export function TickArc({ share, on }: { share: number; on: string }) {
  const n = 36;
  return (
    <svg viewBox="0 0 200 104" className="mx-auto block h-16 w-full max-w-48" aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const a = Math.PI + (i / (n - 1)) * Math.PI;
        return (
          <line
            key={i}
            x1={100 + 78 * Math.cos(a)}
            y1={100 + 78 * Math.sin(a)}
            x2={100 + 96 * Math.cos(a)}
            y2={100 + 96 * Math.sin(a)}
            strokeWidth="4"
            strokeLinecap="round"
            className={i / (n - 1) <= share && share > 0 ? on : 'stroke-neutral-200'}
          />
        );
      })}
    </svg>
  );
}

/** Столбики по месяцам: высота — доля от наибольшего, подпись месяца под столбиком. */
export function MiniBars({ values, labels, color }: { values: number[]; labels: string[]; color: string }) {
  const max = Math.max(1, ...values);
  return (
    <span className="flex h-16 items-end gap-1.5">
      {values.map((v, i) => (
        <span key={i} className="flex flex-1 flex-col items-center gap-1">
          <span className={'w-full rounded-md ' + (v ? color : 'bg-neutral-100')} style={{ height: `${Math.max(8, (v / max) * 44)}px` }} title={String(v)} />
          <span className="text-[10px] text-neutral-400">{labels[i]}</span>
        </span>
      ))}
    </span>
  );
}
