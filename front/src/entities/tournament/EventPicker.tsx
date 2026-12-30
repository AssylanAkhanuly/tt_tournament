'use client';

/* Разряды турнира карточками ✳ (30.12.2026, просьба федерации: «чтобы можно было отметить все сразу»): отмечаются несколько, у
   выбранной — «Мужчины» и «Женщины» (оба — два разряда, ни одного — общий); у «Парного» — ещё «Смешанный» ✳ (30.12.2026, просьба
   федерации: «смешанный — внутри парного»).
   Один у «Нового турнира» и у правки разрядов в «Сведениях». */

import { eventOrder, type EventKind, type EventSex } from '@/shared/lib/events';
import { ChoiceCards } from '@/shared/ui/ChoiceCards';

type Card = 'singles' | 'doubles' | 'team';
const CARDS: { id: Card; label: string; photo: string }[] = [
  { id: 'singles', label: 'Одиночный', photo: '/landing/page/rally.webp' },
  { id: 'doubles', label: 'Парный', photo: '/landing/more/rating.webp' },
  { id: 'team', label: 'Командный', photo: '/landing/copy/arena.webp' },
];
const cardOf = (e: EventKind): Card => e.discipline;
const SEX: Record<Exclude<EventSex, ''>, string> = { m: 'Мужчины', f: 'Женщины', x: 'Смешанный' };
const womenSingles = (e: EventKind) => e.discipline === 'singles' && e.sex === 'f';
/** Снимок разряда — тот же, что у его карточки; у женского одиночного — свой. Снимков женской пары и команды пока нет. */
export const eventPhoto = (e: EventKind) => (womenSingles(e) ? '/landing/copy/rally.webp' : e.sex === 'x' ? '/landing/page/competitions.webp' : CARDS.find((c) => c.id === cardOf(e))!.photo);
/** Он же для кружка: вырезка 160×160 — сами снимки по 2880 точек. */
export const eventThumb = (e: EventKind) => `/tournament/events/${womenSingles(e) ? 'singles-f' : e.sex === 'x' ? 'mixed' : e.discipline}.webp`;

export function EventPicker({ value, onChange, testId = 'tournament-events' }: { value: EventKind[]; onChange: (v: EventKind[]) => void; testId?: string }) {
  const on = new Set(value.map(cardOf));
  const kind = (card: Card, sex: EventSex): EventKind => ({ discipline: card, sex });
  const put = (card: Card, sexes: EventSex[]) => onChange([...value.filter((e) => cardOf(e) !== card), ...sexes.map((s) => kind(card, s))].sort(eventOrder));
  return (
    <ChoiceCards
      label="Разряды"
      value={[...on]}
      options={CARDS}
      onPick={(id) => put(id as Card, on.has(id as Card) ? [] : [''])}
      foot={(id) => {
        const sexes = value.filter((e) => cardOf(e) === id).map((e) => e.sex);
        return (id === 'doubles' ? (['m', 'f', 'x'] as const) : (['m', 'f'] as const)).map((s) => {
          const picked = sexes.includes(s);
          const next = picked ? sexes.filter((v) => v !== s) : [...sexes.filter((v) => v !== ''), s];
          return (
            <button
              key={s}
              type="button"
              aria-pressed={picked}
              onClick={() => put(id as Card, next.length ? next : [''])}
              className={'h-8 cursor-pointer rounded-full px-2.5 text-[11.5px] font-medium outline-offset-2 outline-white focus-visible:outline-2 sm:text-[12.5px] ' + (picked ? 'bg-qtt-teal text-white' : 'bg-white/90 text-sky-950 hover:bg-white')}
              data-testid={testId + '-sex'}
              data-sex={s}
            >
              {SEX[s]}
            </button>
          );
        });
      }}
      testId={testId}
    />
  );
}
