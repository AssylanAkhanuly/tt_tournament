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
import { useSiteText } from '@/shared/i18n/Site';
import { placeholderFigure } from '@/shared/lib/figure';
import { PlayerCard, PlayerFigure } from '@/shared/ui/PlayerCard';

function split(name: string): { surname: string; rest: string } {
  const [surname = '', ...rest] = name.trim().split(/\s+/);
  return { surname: surname.toUpperCase(), rest: rest.join(' ') };
}

/** Карточка спортсмена как в рейтинг-листе — общая для листа и обзора турнира ✳ (23.11.2026). */
/** `photo` ✳ (09.12.2026) — снимок спортсмена; нет — заглушка фигуры своего пола. */
export type RatingCardData = { userId: string; name: string; value: number | null; region: string; birthYear: number | null; sex: string; photo?: string | null; /** Снимок «в рост» без фона — вместо аватара ✳ (12.12.2026). */ figure?: string | null };

export function RatingPlayerCard({ r, place, onOpen, testId = 'rating-card', site = false }: { r: RatingCardData; place: number; onOpen: () => void; testId?: string; site?: boolean }) {
  // Язык — только на сайте: кабинеты, кроме спортсмена, по-русски.
  const siteText = useSiteText();
  const tr = (v: string, sense?: string) => (site ? siteText(v, sense) : v);
  const { surname, rest } = split(r.name);
  return (
    <PlayerCard
      figure={r.figure ? <PlayerFigure src={r.figure} /> : r.photo ? <PlayerFigure src={r.photo} photo /> : <PlayerFigure src={placeholderFigure(r.userId, r.sex)} />}
      place={place}
      surname={surname}
      rest={rest}
      region={tr(r.region)}
      facts={[
        { label: tr('Рейтинг', 'число'), value: r.value !== null ? num2(r.value) : '—', testId: 'rating-value' },
        { label: tr('Год'), value: r.birthYear ? String(r.birthYear) : '—' },
      ]}
      onPress={onOpen}
      site={site}
      testId={testId}
      data={{ player: r.name }}
    />
  );
}

/** `site` — на странице сайта: без серой подложки, в колонке сайта. */
export const SITE_CARDS = 'grid w-full gap-3 px-3 sm:grid-cols-2 md:gap-4 md:px-8 xl:grid-cols-3';

export function RatingCards({ rows, first, onOpen, site }: { rows: RatingProfile[]; first: number; onOpen: (userId: string) => void; site?: boolean }) {
  return (
    <div className={site ? SITE_CARDS : 'grid gap-4 p-4 sm:grid-cols-2 2xl:grid-cols-3'} data-testid="rating-cards">
      {rows.map((r, i) => (
        <RatingPlayerCard key={r.userId} r={r} place={first + i + 1} onOpen={() => onOpen(r.userId)} site={site} />
      ))}
    </div>
  );
}
