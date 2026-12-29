import { asc } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { siteEvent } from '../db/schema';
import { siteCalendar } from '../site/calendar';
import { eventCategory } from '../site/calendarModel';
import { withTestDatabase } from '../testing/db';
import { player, RATING_TABLES, tournament } from '../testing/rating';
import { datesOf, eventsOf, importOldCalendar, placeOf } from './importOldCalendar';
import type { Fetcher } from './importLiveSite';

/* Календарь старого сайта ✳ (29.12.2026, importOldCalendar.ts): сеть подменена страницами в разметке ttfrk.kz. */

withTestDatabase([...RATING_TABLES, 'tournaments_publication', 'site_event']);

const card = (dates: string, title: string, place: string) => `<div class="col-md-8 col-sm-8 past"><div><div class="title"> ${dates} </div>
  <h4>${title}</h4><div class="location"> ${place} </div><div class="status">Прошло</div></div></div>`;
const page = (...cards: string[]) => `<a href="/ru/calendar/calendar2026">2026</a><h4>меню</h4><div class="shadow-blocks-list">${cards.join('')}</div>`;
const FULL = page(
  card('26 января - 1 февраля', 'Чемпионат Республики Казахстан среди спортсменов 2011 года рождения и моложе', 'г.Жезказган'),
  card('13 января - 18 января', 'Международный турнир  &laquo;WTT Star Contender Doha&raquo;', 'Катар'),
  card('16 января - 18 января', 'Кубок РК', 'г. Астана'),
);
const site = (html: string): Fetcher => async () => new Response(html);
const quiet = () => undefined;

describe('old calendar page', () => {
  it('dates, places and a card that cannot be read', () => {
    expect(datesOf('26 января - 1 февраля', 2026)).toEqual(['2026-01-26', '2026-02-01']);
    expect(datesOf('30 декабря - 2 января', 2026)).toEqual(['2026-12-30', '2027-01-02']);
    expect(datesOf('5 мая', 2026)).toEqual(['2026-05-05', '2026-05-05']);
    expect([datesOf('31 июня', 2026), datesOf('уточняется', 2026)]).toEqual([null, null]);
    expect(placeOf('г.Жезказган')).toEqual({ place: 'Жезказган', region: 'Улытауская область' });
    expect(placeOf('Катар')).toEqual({ place: 'Катар', region: '' });
    expect(eventsOf(page(card('скоро', 'Кубок', 'Катар')), 2026)).toEqual({ events: [], broken: 1 });
  });

  it('category by the name: foreign championships are not republican ones', () => {
    expect(['IV тур Евразийской лиги Суперлига', 'I тур открытого командного чемпионата Республики Казахстан. Суперлига', 'Чемпионат Республики Казахстан', 'Открытый республиканский турнир «AQTOBE CUP»', 'Кубок Азии', 'Чемпионат мира'].map(eventCategory))
      .toEqual(['league', 'league', 'main', 'open', 'other', 'other']);
  });
});

describe('import_old_calendar', () => {
  it('fills the site calendar, repeats without doubles and gives way to a platform tournament', async () => {
    const owner = await player('Организатор');
    await tournament(owner.id, { name: 'Кубок РК', status: 'open', startsAt: '2026-01-16T05:00:00Z', endsAt: '2026-01-18' });
    for (let i = 0; i < 2; i++) await importOldCalendar(db(), {}, quiet, site(FULL));
    expect(await db().select({ id: siteEvent.id }).from(siteEvent)).toHaveLength(3);
    const items = await siteCalendar(db(), {}, '2026-12-29');
    expect(items.map((i) => [i.title.slice(0, 20), i.href !== null, i.ageBand])).toEqual([
      ['Международный турнир', false, null], ['Кубок РК', true, 'adult'], ['Чемпионат Республики', false, 'u15'],
    ]);
  });

  it('a page read only partly changes nothing', async () => {
    await importOldCalendar(db(), {}, quiet, site(FULL));
    await expect(importOldCalendar(db(), {}, quiet, site(page(card('скоро', 'Кубок', 'Катар'))))).rejects.toThrow('не разобрано');
    expect(await db().select({ id: siteEvent.id }).from(siteEvent).orderBy(asc(siteEvent.id))).toHaveLength(3);
  });
});
