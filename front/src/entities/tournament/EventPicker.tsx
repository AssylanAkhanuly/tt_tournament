'use client';

/* Разряды турнира карточками ✳ (30.12.2026, просьба федерации: «чтобы можно было отметить все сразу»): отмечаются несколько, у
   выбранной — «Мужчины» и «Женщины» (оба — два разряда, ни одного — общий); у «Парного» — ещё «Смешанный» ✳ (30.12.2026, просьба
   федерации: «смешанный — внутри парного»).
   Один у «Нового турнира» и у правки разрядов. */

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
/** Снимок и его кружок 160×160 (сами снимки — до 2880 точек). У женских одиночного и парного и у смешанного — свои; женской команды пока нет. */
const OWN: Record<string, [photo: string, thumb: string]> = {
  'singles-f': ['/landing/copy/rally.webp', 'singles-f'],
  'doubles-f': ['/landing/more/doubles-f.webp', 'doubles-f'],
  'doubles-x': ['/landing/page/competitions.webp', 'mixed'],
};
const own = (e: EventKind) => OWN[`${e.discipline}-${e.sex}`];
export const eventPhoto = (e: EventKind) => own(e)?.[0] ?? CARDS.find((c) => c.id === cardOf(e))!.photo;
export const eventThumb = (e: EventKind) => `/tournament/events/${own(e)?.[1] ?? e.discipline}.webp`;

export function EventPicker({ value, onChange, testId = 'tournament-events' }: { value: EventKind[]; onChange: (v: EventKind[]) => void; testId?: string }) {
  const on = new Set(value.map(cardOf));
  const kind = (card: Card, sex: EventSex): EventKind => ({ discipline: card, sex });
  const put = (card: Card, sexes: EventSex[]) => onChange([...value.filter((e) => cardOf(e) !== card), ...sexes.map((s) => kind(card, s))].sort(eventOrder));
  return (
    <ChoiceCards
      label="Разряды"
      value={[...on]}
      // Выбран один вид — на карточке его снимок ✳ (31.12.2026).
      options={CARDS.map((c) => { const of = value.filter((e) => cardOf(e) === c.id); return of.length === 1 ? { ...c, photo: eventPhoto(of[0]) } : c; })}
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
