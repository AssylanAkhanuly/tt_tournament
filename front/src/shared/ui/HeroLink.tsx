/* Ссылка-кнопка на тёмной шапке профиля ✳ (30.11.2026): белая, как «Убрать из сборной» рядом с кнопками
   связи. Первое применение — «Изменить данные» у своего профиля спортсмена и судьи. */

import Link from 'next/link';
import type { ReactNode } from 'react';

export function HeroLink({ href, icon, children, testId }: { href: string; icon?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <Link
      href={href}
      className="flex h-10 items-center gap-2 whitespace-nowrap rounded-xl bg-white/95 px-4 text-[0.875rem] font-medium text-neutral-800 shadow-sm hover:bg-white"
      data-testid={testId}
    >
      {icon}
      {children}
    </Link>
  );
}
