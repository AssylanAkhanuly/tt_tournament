'use client';

/* Общие куски «матчевых» экранов спортсмена на широком экране ✳ (14.12.2026; образец «Season Calendar»): аватар HeroUI с
   заглушкой, игрок крупно, обратный отсчёт, плитка цифры. Ими пользуются «Главная» (`widgets/player-home`) и «Турниры»
   (`widgets/athlete`) — виджеты друг друга не импортируют. */

import { Avatar } from '@heroui/react';
import { useEffect, useState } from 'react';

import { placeholderFigure } from '@/shared/lib/figure';
import { shortName } from '@/shared/lib/name';

export type MatchPerson = { id: string; name: string; avatar: string | null; sex?: string | null };

/** Аватар HeroUI: снимок, а без него — лицо фигуры-заглушки своего пола на сером, как у `PersonAvatar`. */
export function Face({ p, className }: { p: MatchPerson; className: string }) {
  return (
    <Avatar size="sm" className={'rounded-full ' + className + (p.avatar ? '' : ' bg-neutral-300')}>
      <Avatar.Image src={p.avatar ?? placeholderFigure(p.id, p.sex)} alt={p.name} className={p.avatar ? 'object-cover' : 'origin-top scale-[1.2] object-cover object-top'} />
      <Avatar.Fallback>{p.name.slice(0, 1)}</Avatar.Fallback>
    </Avatar>
  );
}

/** Игрок крупно — для карточки выбранного матча. */
export function BigFace({ p }: { p: MatchPerson }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-2">
      <Face p={p} className="size-28 ring-4 ring-shell-page" />
      <span className="max-w-[12rem] truncate text-[15px] font-semibold">{shortName(p.name)}</span>
    </span>
  );
}

/** Обратный отсчёт до времени: дни : часы : минуты : секунды, раз в секунду; гарнитура номера на майке. */
export function Countdown({ to, testId }: { to: string | Date; testId?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000));
  const parts = [Math.floor(left / 86400), Math.floor((left % 86400) / 3600), Math.floor((left % 3600) / 60), left % 60];
  return (
    <span className="flex items-baseline gap-2 font-[family-name:var(--font-jersey)] text-[44px] leading-none tabular-nums" data-testid={testId}>
      {parts.map((v, i) => (
        <span key={i} className="flex items-baseline gap-2">
          {i > 0 && <span className="text-[28px] text-neutral-400">:</span>}
          {String(v).padStart(2, '0')}
        </span>
      ))}
    </span>
  );
}

/** Плитка цифры: подпись сверху, число крупно. */
export function StatTile({ label, value, tone = '', testId }: { label: string; value: string | number; tone?: string; testId?: string }) {
  return (
    <span className="flex flex-col gap-1 rounded-2xl border border-white/10 bg-[color-mix(in_srgb,var(--color-sky-700)_55%,transparent)] px-4 py-3" data-testid={testId}>
      <span className="text-[12px] text-neutral-500">{label}</span>
      <span className={'text-[22px] leading-none font-bold tabular-nums ' + tone}>{value}</span>
    </span>
  );
}
