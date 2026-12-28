'use client';

/* Имя человека в таблице — с фото ✳ (09.12.2026, просьба владельца продукта: «аватары везде в таблицах»): `PersonAvatar`
   (снимок или лицо фигуры-заглушки своего пола) и имя; под именем — необязательная вторая строка. Одна ячейка на все
   таблицы людей, чтобы фото и отступы не разъезжались. */

import type { ReactNode } from 'react';

import { PersonAvatar } from './PersonAvatar';

export function PersonName({
  name,
  src,
  id,
  sex,
  sub,
  muted = false,
}: {
  name: ReactNode;
  src?: string | null;
  id?: string;
  sex?: string | null;
  /** Вторая строка мелко: почта, год и регион. */
  sub?: ReactNode;
  /** Выключенная учётка — имя зачёркнуто. */
  muted?: boolean;
}) {
  const label = typeof name === 'string' ? name : '';
  return (
    <span className="flex min-w-0 items-center gap-2.5" data-testid="person-name">
      <PersonAvatar name={label} src={src} id={id} sex={sex} />
      <span className="block min-w-0 leading-tight">
        <span className={'block truncate font-medium ' + (muted ? 'text-neutral-400 line-through' : '')}>{name}</span>
        {sub && <span className="block truncate text-[0.75rem] text-neutral-500">{sub}</span>}
      </span>
    </span>
  );
}
