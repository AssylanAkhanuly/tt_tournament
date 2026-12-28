/* Детали главных страниц кабинетов ✳ (01.12.2026): у спортсмена и судьи одна главная по образцам (планировщик
   «Let's make today productive», HomeLuxe) — приветствие, тёмная карточка сезона с кольцом, плитки переходов,
   карточка матча с фото, лента турниров. Общие куски — здесь. */

import Link from 'next/link';
import type { ReactNode } from 'react';

export const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
};
export const dateText = (d: Date | null) => (d ? d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : 'Дата уточняется');
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** Приветствие с фото и именем. */
export function Greeting({ name, avatar }: { name: string; avatar: string | null }) {
  const first = name.split(/\s+/)[1] ?? name;
  return (
    <header className="flex items-center gap-3">
      {avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar} alt="" className="size-11 rounded-full object-cover" />
      ) : (
        <span className="flex size-11 items-center justify-center rounded-full bg-sky-950 text-[0.875rem] font-semibold text-white">{initials(name)}</span>
      )}
      <span className="leading-tight">
        <span className="block text-[1.375rem] leading-[1.15] font-medium tracking-[-0.035em] text-neutral-900">{greeting()}</span>
        <span className="block text-[0.8125rem] text-neutral-500">{first}</span>
      </span>
    </header>
  );
}

export function Ring({ share }: { share: number | null }) {
  const r = 34, c = 2 * Math.PI * r, p = share ?? 0;
  return (
    <span className="relative flex size-[5.75rem] shrink-0 items-center justify-center">
      <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="rgb(255 255 255 / .12)" strokeWidth="9" />
        <circle cx="40" cy="40" r={r} fill="none" stroke="var(--color-qtt-peach)" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} />
      </svg>
      <span className="text-[1.1875rem] font-semibold text-white tabular-nums">{share === null ? '—' : Math.round(p * 100) + '%'}</span>
    </span>
  );
}

export function Fig({ icon, value, label }: { icon: ReactNode; value: ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/80">{icon}</span>
      <span className="leading-tight">
        <span className="block text-[0.9375rem] font-semibold text-white tabular-nums">{value}</span>
        <span className="block text-[0.71875rem] text-white/60">{label}</span>
      </span>
    </div>
  );
}

/** Тёмная карточка сезона: кольцо с подписью слева, цифры справа. */
export function SeasonCard({ title, share, shareLabel, children, testId }: { title: string; share: number | null; shareLabel: string; children: ReactNode; testId?: string }) {
  return (
    <section className="flex items-center gap-5 rounded-[1.5rem] bg-sky-950 p-6 max-sm:gap-4 max-sm:p-4" data-testid={testId}>
      <div className="flex flex-col items-center gap-2">
        <span className="self-start text-[0.8125rem] font-medium text-white/80">{title}</span>
        <Ring share={share} />
        <span className="text-[0.6875rem] text-white/55">{shareLabel}</span>
      </div>
      <span className="h-24 w-px bg-white/15" />
      <div className="grid flex-1 gap-3">{children}</div>
    </section>
  );
}

export function Tile({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  return (
    <Link href={href} className="flex flex-col items-center gap-1.5 rounded-[1.125rem] bg-shell-page px-2 py-3 text-[0.78125rem] font-medium text-neutral-700 hover:text-neutral-900">
      <span className="text-neutral-800">{icon}</span>
      {label}
    </Link>
  );
}

/** Игрок карточки матча: фото (или буквы имени) и фамилия с именем. */
export function Person({ name, avatar, you = false, sub }: { name: string; avatar: string | null; you?: boolean; sub?: string }) {
  const [surname, ...rest] = name.split(/\s+/);
  return (
    <span className="flex min-w-0 flex-col items-center gap-1.5 text-center">
      {avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar} alt="" className={'size-14 rounded-full object-cover ' + (you ? 'ring-2 ring-brand-500 ring-offset-2' : '')} />
      ) : (
        <span className={'flex size-14 items-center justify-center rounded-full text-[1rem] font-semibold ' + (you ? 'bg-brand-600 text-white' : 'bg-neutral-100 text-neutral-600')}>{initials(name)}</span>
      )}
      <span className="w-full leading-tight">
        <span className="block truncate text-[0.84375rem] font-semibold text-neutral-900">{surname}</span>
        <span className="block truncate text-[0.71875rem] text-neutral-500">{you ? 'Вы' : (sub ?? rest.join(' '))}</span>
      </span>
    </span>
  );
}

/** Заголовок раздела главной: слева название, справа ссылка. */
export function SectionHead({ title, link }: { title: string; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="m-0 text-[1.375rem] text-neutral-900">{title}</h2>
      {link && (
        <Link href={link.href} className="text-[0.8125rem] text-neutral-500 hover:text-neutral-800">
          {link.label} ›
        </Link>
      )}
    </div>
  );
}

/** Лента фотокарточек турниров. */
export function PhotoStrip({ items, testId }: { items: { id: string; href: string; photo: string; title: string; sub: string; badge?: string }[]; testId?: string }) {
  return (
    <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] max-md:-mx-4 max-md:px-4" data-testid={testId}>
      {items.map((t) => (
        <Link key={t.id} href={t.href} className="relative block w-40 shrink-0 overflow-hidden rounded-[1.125rem] bg-neutral-200">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={t.photo} alt="" className="aspect-[3/4] w-full object-cover" />
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-brand-950/80 to-transparent" />
          {t.badge && <span className="absolute top-2 left-2 rounded-full bg-white/85 px-2 py-0.5 text-[0.65625rem] font-medium text-brand-900 backdrop-blur">{t.badge}</span>}
          <span className="absolute inset-x-0 bottom-0 p-3 text-white">
            <span className="line-clamp-2 block text-[0.84375rem] leading-tight font-semibold">{t.title}</span>
            <span className="block text-[0.71875rem] text-white/80">{t.sub}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
