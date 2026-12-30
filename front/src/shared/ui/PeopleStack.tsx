'use client';

/* Люди стопкой фото ✳ (29.12.2026, просьба владельца продукта: «игроков — стопкой»): отмеченные на тур, состав встречи. Имена — во
   всплывающей подсказке и читалке; кружков не больше `max`, последний тогда — «+N». `sm` — обычные аватары. `xs` и `lg` — в
   ленте расписания: без снимка — инициалы, контур-заглушка в таком размере рассыпается на точки и у всех одинаков.
   HeroUI + Tailwind. */

import { Avatar } from '@heroui/react';

import { initials } from './HomeKit';
import { PersonAvatar } from './PersonAvatar';

export type StackPerson = { id: string; name: string; avatar: string | null; sex?: string | null };

const SIZE = { xs: 'size-6 text-[10px]', lg: 'size-10 text-[13px]' } as const;
const CIRCLE = 'flex shrink-0 items-center justify-center rounded-full bg-neutral-200 font-semibold text-neutral-700 ';

/** Снимок, а без него — инициалы. */
function Letters({ person: p, size }: { person: StackPerson; size: keyof typeof SIZE }) {
  if (!p.avatar) return <span className={CIRCLE + SIZE[size]}>{initials(p.name)}</span>;
  return (
    <Avatar className={SIZE[size]}>
      <Avatar.Image src={p.avatar} alt="" />
      <Avatar.Fallback className="bg-neutral-200 font-semibold text-neutral-700">{initials(p.name)}</Avatar.Fallback>
    </Avatar>
  );
}

export function PeopleStack({ people, sex, max = 10, size = 'sm', testId }: { people: StackPerson[]; sex?: string; max?: number; size?: 'xs' | 'sm' | 'lg'; testId?: string }) {
  const names = people.map((p) => p.name).join(', ');
  const shown = people.length > max ? people.slice(0, max - 1) : people;
  const ring = 'rounded-full bg-white ring-2 ring-white';
  return (
    <span className={'flex ' + (size === 'xs' ? '-space-x-1' : size === 'lg' ? '-space-x-1.5' : '-space-x-2.5')} role="img" aria-label={names} title={names} data-testid={testId} data-count={people.length}>
      {shown.map((p) => (
        <span key={p.id} className={ring}>
          {size === 'sm' ? <PersonAvatar name={p.name} src={p.avatar} id={p.id} sex={p.sex ?? sex} /> : <Letters person={p} size={size} />}
        </span>
      ))}
      {shown.length < people.length && <span className={ring + ' relative z-10 self-center'}><span className={CIRCLE + SIZE[size === 'lg' ? 'lg' : 'xs']}>+{people.length - shown.length}</span></span>}
    </span>
  );
}
