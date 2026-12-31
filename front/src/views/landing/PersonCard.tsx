/* Карточка человека сборной: снимок без фона на цветной подложке, фамилия и имя на плашке ✳ 20.12.2026. Отдельно от страницы
   «Сборные» ✳ (30.12.2026): та же карточка — в блоке «Сборная» главной. */

import Link from 'next/link';

import { placeholderFigure } from '@/shared/lib/figure';
import { T } from '@/shared/i18n/Site';

import { FOCUS } from './landingStyles';
import type { Person } from './teamPeople';

/** Сколько призовых мест под карточкой. */
const ACHIEVEMENTS = 2;

/** Фамилия и имя; запись не «Фамилия Имя Отчество» (со скобками, длиннее) — целиком. */
const shortOf = (name: string) => (name.split(/\s+/).length > 3 || /[([]/.test(name) ? name : name.split(/\s+/).slice(0, 2).join(' '));

/** Подложка: тренеры — тёмно-синяя, мужчины — синяя, женщины — голубая. */
const TONE = { coach: 'from-sky-900 to-sky-950', m: 'from-sky-600 to-sky-950', f: 'from-qtt-sky to-sky-600' };

export function PersonCard({ p, tone, testId, as: Tag = 'li' }: { p: Person; tone: keyof typeof TONE; testId: string; as?: 'li' | 'div' }) {
  const body = (
    <>
      <span className={`relative isolate block aspect-[.76] overflow-hidden sm:aspect-[.92] rounded-[1.5rem] bg-linear-to-b text-white ${TONE[tone]}`}>
        {/* Снимок «в рост» без фона стоит на нижнем крае; обычное фото заполняет карточку; нет ни того, ни другого — контур. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур */}
        <img src={p.figure || p.photo || placeholderFigure(p.id, p.sex)} alt="" loading="lazy" className={`-z-10 transition-transform duration-500 group-hover:scale-[1.04] ${!p.figure && p.photo ? 'absolute inset-0 size-full object-cover object-top' : 'absolute inset-x-0 bottom-0 mx-auto h-[94%] w-full object-contain object-bottom'} ${p.figure || p.photo ? '' : 'opacity-60 brightness-0 invert'}`} data-testid="team-athlete-photo" data-photo={p.figure ? 'figure' : p.photo ? 'photo' : 'none'} />
        <span className="absolute inset-x-2 bottom-2 flex flex-col items-center gap-0.5 rounded-[1.0625rem] bg-sky-950/60 px-2 py-2.5 text-center backdrop-blur-md md:px-3 md:py-3">
          <span className="text-[1rem] leading-[1.15] font-medium tracking-[-0.025em] text-balance md:text-[1.1875rem]" data-testid="team-athlete-surname">{shortOf(p.name)}</span>
          {p.role && <span className="text-[0.8125rem] leading-[1.25] text-balance text-white/90 md:text-[0.875rem]" data-testid="team-role"><T>{p.role}</T></span>}
        </span>
      </span>
      {p.achievements.length > 0 && (
        <span className="flex flex-col gap-1.5" data-testid="team-achievements">
          {p.achievements.slice(0, ACHIEVEMENTS).map((a) => <span key={a.tournamentId} className="text-[0.9375rem] leading-[1.35] text-neutral-700" data-testid="team-achievement" data-place={a.place}><b className="font-semibold text-sky-950"><T>{a.place} место</T></b> · {a.tournament}{a.year && `, ${a.year}`}</span>)}
        </span>
      )}
    </>
  );
  const cls = 'group flex w-full flex-col gap-3 rounded-[1.5rem]';
  return (
    <Tag className="flex" data-testid={testId} data-athlete={p.name}>
      {p.href ? <Link href={p.href} className={`${cls} ${FOCUS}`}>{body}</Link> : <div className={cls}>{body}</div>}
    </Tag>
  );
}
