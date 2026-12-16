'use client';

/* Рейтинг-лист карточками ✳ (23.11.2026, решение владельца продукта: «как у
   тренера сборной»). Карточка — как в составе сборной (`RosterBoard`): слева
   фигура на персиковом (снимков у рейтинга нет — заглушка своего пола), справа
   место в листе огромной контурной цифрой фоном, фамилия, имя и отчество,
   регион; внизу — рейтинг и год рождения. Нажатие открывает карточку
   спортсмена. Сетка: одна колонка на телефоне, две — от `sm`, три — от `2xl`.
   Карточка — общий `PlayerCard` ✳ (24.11.2026): белый градиент вместо персика. */

import type { RatingProfile } from '@/entities/rating';
import { num2 } from '@/entities/rating';
import { placeholderFigure } from '@/shared/lib/figure';
import { PlayerCard, PlayerFigure } from '@/shared/ui/PlayerCard';

function split(name: string): { surname: string; rest: string } {
  const [surname = '', ...rest] = name.trim().split(/\s+/);
  return { surname: surname.toUpperCase(), rest: rest.join(' ') };
}

/** Карточка спортсмена как в рейтинг-листе — общая для листа и обзора турнира ✳ (23.11.2026). */
/** `photo` ✳ (09.12.2026) — снимок спортсмена; нет — заглушка фигуры своего пола. */
export type RatingCardData = { userId: string; name: string; value: number | null; region: string; birthYear: number | null; sex: string; photo?: string | null; /** Снимок «в рост» без фона — вместо аватара ✳ (12.12.2026). */ figure?: string | null };

export function RatingPlayerCard({ r, place, onOpen, testId = 'rating-card', dark = false }: { r: RatingCardData; place: number; onOpen: () => void; testId?: string; dark?: boolean }) {
  const { surname, rest } = split(r.name);
  return (
    <PlayerCard
      figure={r.figure ? <PlayerFigure src={r.figure} /> : r.photo ? <PlayerFigure src={r.photo} photo /> : <PlayerFigure src={placeholderFigure(r.userId, r.sex)} />}
      place={place}
      surname={surname}
      rest={rest}
      region={r.region}
      facts={[
        { label: 'Рейтинг', value: r.value !== null ? num2(r.value) : '—', testId: 'rating-value' },
        { label: 'Год', value: r.birthYear ? String(r.birthYear) : '—' },
      ]}
      onPress={onOpen}
      dark={dark}
      testId={testId}
      data={{ player: r.name }}
    />
  );
}

/** `site` — на странице сайта: без серой подложки, в колонке сайта. */
export const SITE_CARDS = 'mx-auto grid w-full max-w-[1448px] gap-4 px-5 pb-14 sm:grid-cols-2 md:gap-5 md:px-8 xl:grid-cols-3 xl:px-16';

export function RatingCards({ rows, first, onOpen, site }: { rows: RatingProfile[]; first: number; onOpen: (userId: string) => void; site?: boolean }) {
  return (
    <div className={site ? SITE_CARDS : 'grid gap-4 p-4 max-md:bg-neutral-100 sm:grid-cols-2 2xl:grid-cols-3'} data-testid="rating-cards">
      {rows.map((r, i) => (
        <RatingPlayerCard key={r.userId} r={r} place={first + i + 1} onOpen={() => onOpen(r.userId)} dark={site} />
      ))}
    </div>
  );
}
