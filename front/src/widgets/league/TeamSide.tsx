'use client';

/* Команда во встрече: фото игроков, под ними название ✳ (29.12.2026; 30.12.2026 — общая у ленты участника и «Дня» тура). Кто
   играет, до расстановки неизвестно — тогда буквы команды. */

import type { LeaguePerson } from '@/entities/league';
import { PeopleStack } from '@/shared/ui/PeopleStack';

/** Буквы команды: первые слов названия, у одного слова — две первые. */
const letters = (name: string) => {
  const words = name.split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? name).slice(0, 2)).toUpperCase();
};

export function TeamSide({ name, people, lost, sex, size = 'xs' }: { name: string; people: LeaguePerson[]; lost: boolean; sex: string; size?: 'xs' | 'lg' }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-2 text-center">
      {people.length ? (
        <PeopleStack people={people} sex={sex} max={3} size={size} />
      ) : (
        <span aria-hidden className={'flex items-center justify-center rounded-full border border-neutral-300 bg-white font-semibold text-neutral-600 ' + (size === 'lg' ? 'size-10 text-[13px]' : 'size-6 text-[10px]')}>{letters(name)}</span>
      )}
      <span className={'w-full text-[13px] leading-tight break-words ' + (lost ? 'text-neutral-500' : 'font-semibold')}>{name}</span>
    </span>
  );
}
