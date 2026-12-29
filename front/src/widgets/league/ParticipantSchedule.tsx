'use client';

/* Расписание участнику Лиги ✳ (19.11.2026, LEAGUE.md «Расписание тура»): встречи из **отправленных** расписаний туров — черновик
   видит только федерация. Один на кабинеты команды, клуба, спортсмена и судьи. Только смотреть.
   ✳ 29.12.2026 (просьба владельца продукта: «календарь с хронологическими соединителями», до того — таблица) — лента времени:
   дни туров соединены линией сверху вниз, «Сегодня» — красной плашкой слева, на своей доле пути между турами; пройденная линия — цветом,
   будущая — серая. На карточке тура — снимок с городом и итог, а не встречи: сколько их, победы, поражения, счёт личных встреч, до игры — начало (идёт — «6 / 11»);
   игроки своей команды — стопкой фото. Карточка открывает окно со встречами и результатами. HeroUI + Tailwind. */

import { Modal } from '@heroui/react';
import { useMemo, useState } from 'react';

import type { ParticipantMatch } from '@/entities/league';
import { leaguePhoto } from '@/features/league-application';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { PeopleStack } from '@/shared/ui/PeopleStack';

import { TeamSide } from './TeamSide';
import { Facts, Timeline, TourCard, type FactItem } from './TourCards';

type Placed = ParticipantMatch & { scheduledAt: Date };

const words = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('ru-RU', o).replace(/\s*г\.$/, '');
const timeOf = (d: Date) => d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const tourName = (m: ParticipantMatch) => ['Тур ' + m.tour.number, m.tour.city].filter(Boolean).join(' · ');
const isDone = (m: ParticipantMatch) => m.status === 'finished';

/** Остановки ленты: тур в его день; тур на два дня — две остановки. */
function stopsOf(matches: Placed[]): Placed[][] {
  const out = new Map<string, Placed[]>();
  for (const m of matches) {
    const key = m.scheduledAt.toDateString() + m.tour.id;
    out.set(key, [...(out.get(key) ?? []), m]);
  }
  return [...out.values()];
}

/** Итог дня своей команды: встречи, победы, поражения, счёт личных встреч. Судье — без побед: обе стороны чужие. */
function totals(list: Placed[]) {
  const played = list.filter((m) => isDone(m));
  const mine = played.filter((m) => m.ownSide);
  const won = mine.filter((m) => m.winner === m.ownSide).length;
  const sum = (own: boolean) => mine.reduce((n, m) => n + ((m.ownSide === 'a') === own ? m.rubbersA : m.rubbersB), 0);
  const facts: FactItem[] = [{ label: 'Встречи', value: played.length && played.length < list.length ? `${played.length} / ${list.length}` : String(list.length) }];
  if (mine.length) facts.push({ label: 'Победы', value: String(won) }, { label: 'Поражения', value: String(mine.length - won) }, { label: 'Личные встречи', value: `${sum(true)} : ${sum(false)}` });
  else if (played.length < list.length) facts.push({ label: played.length ? 'Следующая' : 'Начало', value: timeOf(list.find((m) => !isDone(m))!.scheduledAt) });
  return facts;
}

/** Игроки своей команды за день, без повторов. */
const squadOf = (list: Placed[]) => [...new Map(list.flatMap((m) => (m.ownSide === 'a' ? m.peopleA : m.ownSide === 'b' ? m.peopleB : [])).map((p) => [p.id, p])).values()];

/** Карточка тура с итогом дня; открывает встречи. */
function DayCard({ list, testId, onOpen }: { list: Placed[]; testId: string; onOpen: () => void }) {
  const [first] = list;
  const squad = squadOf(list);
  return (
    <TourCard photo={leaguePhoto(first.gender, first.tour.number - 1)} title={first.tour.city || 'Тур ' + first.tour.number} note={[first.tour.city && 'Тур ' + first.tour.number, first.divisionName].filter(Boolean).join(' · ')} label={`${tourName(first)}, встречи`} testId={testId + '-open'} onOpen={onOpen}>
      <Facts items={totals(list)} testId={testId + '-totals'} />
      {squad.length > 0 && <PeopleStack people={squad} sex={first.gender} max={5} size="lg" testId={testId + '-squad'} />}
    </TourCard>
  );
}

/** Встречи тура за день: время и стол, команды с фото игроков по сторонам от счёта. */
function TourDialog({ list, testId, onClose }: { list: Placed[]; testId: string; onClose: () => void }) {
  const [first] = list;
  const referees = [...new Set(list.map((m) => m.referee?.name ?? ''))];
  return (
    <ModalSheet isOpen onOpenChange={(open) => !open && onClose()} size="lg" testId={testId + '-dialog'}>
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">{tourName(first)}</Modal.Heading>
        <p className="m-0 mt-1 text-[13px] text-neutral-500">
          {[words(first.scheduledAt, { day: 'numeric', month: 'long', year: 'numeric' }), first.divisionName, referees.length === 1 && referees[0] && 'Судья ' + referees[0]].filter(Boolean).join(' · ')}
        </p>
      </Modal.Header>
      <Modal.Body className="pb-6 text-neutral-900">
        <ul className="m-0 list-none divide-y divide-neutral-200 p-0">
          {list.map((m) => (
            <li key={m.id} className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 py-4 max-md:gap-x-2" data-testid={testId + '-row'} data-match={m.teamA.name + ' — ' + m.teamB.name}>
              <span className="flex flex-col">
                <span className="text-[14px] font-medium tabular-nums">{timeOf(m.scheduledAt)}</span>
                {m.table !== null && <span className="text-[12px] whitespace-nowrap text-neutral-500">Стол {m.table}</span>}
              </span>
              <TeamSide name={m.teamA.name} people={m.peopleA} lost={m.winner === 'b'} sex={m.gender} />
              <span className={'min-w-14 text-center text-[20px] font-semibold whitespace-nowrap tabular-nums ' + (isDone(m) ? '' : 'text-neutral-400')}>{isDone(m) ? `${m.rubbersA} : ${m.rubbersB}` : '– : –'}</span>
              <TeamSide name={m.teamB.name} people={m.peopleB} lost={m.winner === 'a'} sex={m.gender} />
              {/* Судья один на тур — в шапке окна, разные — у каждой встречи. */}
              {referees.length > 1 && m.referee && <span className="col-span-3 col-start-2 mt-2 text-center text-[12px] text-neutral-500">Судья {m.referee.name}</span>}
            </li>
          ))}
        </ul>
      </Modal.Body>
    </ModalSheet>
  );
}

/** `onOpenTour` — карточка ведёт на страницу тура (судье: там его стол), а не открывает окно. */
export function ParticipantSchedule({ matches, testId, empty, onOpenTour }: { matches: ParticipantMatch[]; testId: string; empty: string; onOpenTour?: (tourId: string) => void }) {
  const [open, setOpen] = useState<Placed[] | null>(null);
  const stops = useMemo(() => stopsOf(matches.filter((m): m is Placed => !!m.scheduledAt).sort((a, b) => +a.scheduledAt - +b.scheduledAt || (a.table ?? 0) - (b.table ?? 0))), [matches]);

  if (!stops.length) return <p className="m-0 py-6 text-center text-[13px] text-neutral-500" data-testid={testId + '-empty'}>{empty}</p>;
  return (
    <div className="min-h-0 w-full flex-1 overflow-y-auto" data-testid={testId}>
      <Timeline
        testId={testId}
        stops={stops.map((s) => ({ id: String(s[0].id), date: s[0].scheduledAt, done: s.every(isDone), card: <DayCard list={s} testId={testId} onOpen={() => (onOpenTour ? onOpenTour(s[0].tour.id) : setOpen(s))} /> }))}
      />
      {open && <TourDialog list={open} testId={testId} onClose={() => setOpen(null)} />}
    </div>
  );
}
