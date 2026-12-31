'use client';

/* Соревнования главной ✳ 20.12.2026 (просьба владельца продукта: «переделай») — карточками. Блоки «Рейтинг» и «Сборная» сняты
   ✳ 27.12.2026 (замечание федерации 25.12.2026: в структуре сайта на главной их нет) — у них свои страницы. */

import Link from 'next/link';

import { Head } from './courtKit';
import { HEAD_LINK, INNER } from './courtStyles';
import { EventCard } from './EventCard';
import { IMG, type DesignProps } from './parts';
import { T } from '@/shared/i18n/Site';

type Event = DesignProps['data']['sport']['upcoming'][number];

/* ——— Соревнования ——— */

const EVENTS = 4;
/** Своя обложка есть не у всех турниров — тогда снимки с соревнований федерации по кругу. */
const PHOTOS = [`${IMG}/arena.webp`, '/landing/more/gallery.webp', `${IMG}/rally.webp`, '/landing/more/competitions.webp'];

/** Начался ли уже: у турнира идут матчи или сегодня его день, а время начала прошло. */
const liveOn = (t: Event, today: string) => t.status === 'in_progress' || (!!t.startsOn && t.startsOn <= today && (t.endsOn ?? t.startsOn) >= today);

/** Соревнования ✳ 20.12.2026 (просьба владельца продукта: «переделай»): четыре ближайших карточками (`EventCard`). На
 *  телефоне карточки листаются. */
export function Events({ list, today }: { list: Event[]; today: string }) {
  if (!list.length) return null;
  return (
    <section className={`${INNER} pt-14 md:pt-24`} data-testid="preview-events">
      <Head title="Соревнования"><Link href="/calendar" className={HEAD_LINK}><T>Календарь</T></Link></Head>
      <ul className="m-0 -mx-5 flex list-none snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
        {list.slice(0, EVENTS).map((t, i) => (
          <li key={t.id} className="w-[76vw] max-w-[21.25rem] shrink-0 snap-start lg:w-auto lg:max-w-none">
            <EventCard href={`/competitions/${t.id}`} title={t.name} note={t.city || undefined} from={t.startsOn} to={t.endsOn} startsAt={t.startsAt} photo={t.cover ?? PHOTOS[i % PHOTOS.length]} state={liveOn(t, today) ? 'live' : 'upcoming'} testId="preview-event" />
          </li>
        ))}
      </ul>
    </section>
  );
}
