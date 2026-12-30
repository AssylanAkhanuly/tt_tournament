'use client';

/* Выбор карточками ✳ (29.12.2026, просьба владельца продукта): снимок на всю карточку (`photo`), название белым на затемнении
   внизу; без снимка — низкая белая карточка с одним текстом. Выбранная — с бирюзовым кольцом и галочкой, снимок при этом не
   меняется и не увеличивается. Люди — `PeopleList`, длинные списки — `Picker`. */

import { Check } from 'lucide-react';
import Image from 'next/image';
import type { ReactNode } from 'react';

export type Choice = { id: string; label: string; note?: string; photo?: string; disabled?: boolean };

/** `value` списком ✳ (30.12.2026) — отмечаются несколько; `foot` — кнопки внизу выбранной карточки. */
export function ChoiceCards({ label, options, value, onPick, foot, testId }: {
  label: string;
  options: Choice[];
  value: string | string[] | null;
  onPick: (id: string) => void;
  foot?: (id: string) => ReactNode;
  testId: string;
}) {
  const text = options.every((o) => !o.photo);
  const height = text ? 'h-20' : options.length > 4 ? 'h-44 sm:h-52' : options.length === 4 ? 'h-44 sm:h-[22.5rem]' : 'h-52 sm:h-[22.5rem]';
  return (
    <div role="group" aria-label={label} className={'grid grid-cols-2 gap-3 sm:gap-4 ' + (!text && options.length === 4 ? 'sm:grid-cols-4' : options.length > 2 ? 'sm:grid-cols-3' : '')} data-testid={testId}>
      {options.map((o) => {
        const on = Array.isArray(value) ? value.includes(o.id) : o.id === value;
        const under = on && foot?.(o.id);
        return (
          <div key={o.id} className="relative min-w-0">
          <button
            disabled={o.disabled}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(o.id)}
            className={'group relative w-full min-w-0 cursor-pointer overflow-hidden rounded-3xl bg-white text-left -outline-offset-6 outline-qtt-teal focus-visible:outline-2 disabled:cursor-default disabled:opacity-60 ' + height}
            data-testid={testId + '-card'}
            data-name={o.label}
          >
            {o.photo && (
              <>
                <Image src={o.photo} alt="" fill sizes="(min-width: 640px) 32rem, 50vw" className="object-cover object-[50%_30%]" />
                <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/75 via-black/25 via-45% to-transparent" />
              </>
            )}
            {/* Кольцо — слоем поверх снимка: тень самой кнопки он закрывает. */}
            <span aria-hidden className={'absolute inset-0 rounded-3xl ring-inset ' + (on ? 'ring-4 ring-qtt-teal' : text ? 'ring-1 ring-neutral-200 group-hover:ring-2 group-hover:ring-qtt-teal/40' : 'group-hover:ring-4 group-hover:ring-white/60')} />
            {on && (
              <span aria-hidden className={'absolute right-4 grid size-7 place-items-center rounded-full bg-qtt-teal text-white max-sm:right-3 ' + (text ? 'top-1/2 -translate-y-1/2' : 'top-4 max-sm:top-3')}>
                <Check size={15} />
              </span>
            )}
            <span className={'absolute left-4 sm:left-6 ' + (text ? 'top-1/2 right-14 -translate-y-1/2' : 'right-4 sm:right-6 ' + (under ? 'bottom-16' : 'bottom-4 sm:bottom-5'))}>
              <span className={'line-clamp-3 text-[15px] leading-tight font-semibold sm:text-[17px] ' + (text ? 'text-neutral-900' : 'text-white')}>{o.label}</span>
              {o.note && <span className={'mt-1 block truncate text-[13px] leading-tight ' + (text ? 'text-neutral-600' : 'text-white/85')}>{o.note}</span>}
            </span>
          </button>
          {under && <div className="absolute inset-x-2 bottom-4 flex gap-1 sm:inset-x-5 sm:gap-1.5">{under}</div>}
          </div>
        );
      })}
    </div>
  );
}
