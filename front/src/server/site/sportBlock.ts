import 'server-only';

import { and, asc, count, desc, eq, isNull, notInArray, sql } from 'drizzle-orm';

import { db } from '../db/client';
import { ratingRatingprofile as profiles, tournamentsTournament as tournaments, usersUser as users } from '../db/schema';
import { localDateOf, localToday } from '../http/drf';
import { num } from '../rating/decimal';
import * as engine from '../rating/engine';
import { fio } from '../rating/routes';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import { calendarItems, tournamentCategories } from './calendar';
import { inferCategory, type CalendarItem, type SiteCategory } from './calendarModel';
import { nationalTeams, type TeamAthlete } from './teams';

/* Спортивные блоки главной ✳ (30.11.2026, «ТЗ новый сайт», §4 «Главная страница»; SITE.md): то, что платформа
   уже ведёт и что открыто гостю, — соревнования, рейтинг-лист, цифры. С 03.12.2026 — свой модуль: главную
   собирает `landing.ts` из блоков (спорт, новости, федерация, медиа).

   ✳ 03.12.2026 (SITE.md «Соревнования, календарь, результаты, сборные»): «Спортивные мероприятия» — ближайшие
   строки календаря сайта (турниры платформы и события сайта), «Международные соревнования» — предстоящие события
   категории «Международные», плитки «Мужская / Женская сборная» — основной состав национальной сборной. */

export type LandingTournament = {
  id: string;
  name: string;
  startsOn: string | null;
  endsOn: string | null;
  city: string;
  venue: string;
  category: string | null;
  siteCategory: SiteCategory;
  status: string;
};

/** Плитка сборной на главной: сколько в основном составе и чей снимок на обложке (лучший по рейтингу со снимком). */
export type SquadTile = { count: number; cover: { name: string; photo: string; cutout: boolean } | null };

export type LandingLeader = { id: string; name: string; value: number; birthYear: number | null; region: string };

export type SportBlock = {
  upcoming: LandingTournament[];
  recent: LandingTournament[];
  /** Ближайшие строки календаря — «Спортивные мероприятия». */
  events: CalendarItem[];
  /** Предстоящие международные — «Международные соревнования». */
  international: CalendarItem[];
  squads: { men: SquadTile; women: SquadTile; year: number };
  leaders: { men: LandingLeader[]; women: LandingLeader[] };
  stats: { athletes: number; regions: number; tournaments: number };
};

const LEADERS = 8;
const UPCOMING = 6;
const RECENT = 3;
const EVENTS = 5;
const INTERNATIONAL = 4;

function squadTile(list: TeamAthlete[]): SquadTile {
  const main = list.filter((a) => a.squad === 'main');
  const pic = main.find((a) => a.figure || a.photo);
  // Фигура (снимок по пояс без фона) стоит на плитке целиком, обычное фото — заполняет её.
  return { count: main.length, cover: pic ? { name: pic.name, photo: (pic.figure || pic.photo)!, cutout: !!pic.figure } : null };
}

/** Строка листа так же, как у `/api/rating/`: не удалённые, без «неактивных» и «аннулированных». */
const listed = () => and(isNull(profiles.removedAt), notInArray(profiles.status, [engine.STATUS_INACTIVE, engine.STATUS_VOID]));

const tournamentWire = (t: typeof tournaments.$inferSelect, site: SiteCategory | undefined): LandingTournament => ({
  id: t.id,
  name: t.name,
  startsOn: localDateOf(t.startsAt),
  endsOn: t.endsAt,
  city: t.city,
  venue: t.venue,
  category: t.category,
  siteCategory: site ?? inferCategory(t.name, t.ageMax),
  status: t.status,
});

async function leadersOf(sex: 'm' | 'f'): Promise<LandingLeader[]> {
  const rows = await db().select({ p: profiles, name: users.name }).from(profiles).innerJoin(users, eq(users.id, profiles.userId))
    .where(and(listed(), eq(profiles.sex, sex))).orderBy(desc(profiles.value), asc(users.name), asc(profiles.id)).limit(LEADERS);
  return rows.map(({ p, name }) => ({ id: p.userId, name: fio(name), value: num(p.value), birthYear: p.birthYear, region: p.region }));
}

export async function sportBlock(today = localToday()): Promise<SportBlock> {
  const x = db();
  const all = await x.select().from(tournaments).orderBy(asc(tournaments.startsAt), asc(tournaments.name));
  // Гостю — только опубликованное и в опубликованном виде: черновиков нет, правка ждёт публикации ✳ 30.11.2026.
  const [published, categories, calendar, teams] = await Promise.all([latestOf(x, all.map((t) => t.id)), tournamentCategories(x), calendarItems(x, today), nationalTeams(x, today)]);
  const wired = all.flatMap((t) => {
    const p = published.get(t.id);
    return p ? [tournamentWire(overlay(t, p.data as Snapshot), categories.get(t.id))] : [];
  });
  const ahead = calendar.filter((i) => i.status !== 'finished');
  const events = ahead.slice(0, EVENTS);
  const international = ahead.filter((i) => i.category === 'international' && i.status === 'upcoming').slice(0, INTERNATIONAL);
  const adult = teams.find((t) => t.key === 'adult')!;
  const squads = { men: squadTile(adult.men), women: squadTile(adult.women), year: Number(today.slice(0, 4)) };
  // Ближайшие — ещё не закончившиеся: идёт сейчас или начнётся (у турнира без окончания — по дню начала).
  // Отменённый остаётся в списке с отметкой ✳ 30.11.2026 (TZ.md §4.3), но в баннер не попадает (`LandingView`).
  const upcoming = wired.filter((t) => t.status !== 'finished' && (t.endsOn ?? t.startsOn ?? today) >= today).slice(0, UPCOMING);
  const recent = wired.filter((t) => t.status === 'finished').reverse().slice(0, RECENT);
  const [men, women] = await Promise.all([leadersOf('m'), leadersOf('f')]);
  const [{ athletes }] = await x.select({ athletes: count() }).from(profiles).where(listed());
  const [{ regions }] = await x.select({ regions: sql<number>`count(distinct ${profiles.region})::int` }).from(profiles)
    .where(and(listed(), sql`${profiles.region} <> ''`));
  const played = all.filter((t) => published.has(t.id) && ['in_progress', 'finished'].includes(t.status)).length;
  return { upcoming, recent, events, international, squads, leaders: { men, women }, stats: { athletes, regions, tournaments: played } };
}
