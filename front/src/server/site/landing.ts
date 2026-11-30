import 'server-only';

import { revalidatePath } from 'next/cache';

import { and, asc, count, desc, eq, isNull, notInArray, sql } from 'drizzle-orm';

import { db } from '../db/client';
import { ratingRatingprofile as profiles, tournamentsTournament as tournaments, usersUser as users } from '../db/schema';
import { localDateOf, localToday } from '../http/drf';
import { num } from '../rating/decimal';
import * as engine from '../rating/engine';
import { fio } from '../rating/routes';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import { newsFeed, type NewsCard } from './news';

/* Данные главной страницы сайта ✳ (30.11.2026, «ТЗ новый сайт», §4 «Главная страница»; SITE.md). Только то,
   что платформа уже ведёт и что открыто гостю: соревнования, рейтинг-лист, цифры, новости (свои таблицы —
   `news.ts`). Медиа, баннера и контактов здесь нет — SITE.md «Чего ещё нет». */

export type LandingTournament = {
  id: string;
  name: string;
  startsOn: string | null;
  endsOn: string | null;
  city: string;
  venue: string;
  category: string | null;
  status: string;
};

export type LandingLeader = { id: string; name: string; value: number; birthYear: number | null; region: string };

export type LandingData = {
  upcoming: LandingTournament[];
  recent: LandingTournament[];
  leaders: { men: LandingLeader[]; women: LandingLeader[] };
  stats: { athletes: number; regions: number; tournaments: number };
  /** Последние новости ✳ (30.11.2026, SITE.md «Новости»). */
  news: NewsCard[];
};

const LEADERS = 8;
const UPCOMING = 6;
const RECENT = 3;
const NEWS = 3;

/** Строка листа так же, как у `/api/rating/`: не удалённые, без «неактивных» и «аннулированных». */
const listed = () => and(isNull(profiles.removedAt), notInArray(profiles.status, [engine.STATUS_INACTIVE, engine.STATUS_VOID]));

const tournamentWire = (t: typeof tournaments.$inferSelect): LandingTournament => ({
  id: t.id,
  name: t.name,
  startsOn: localDateOf(t.startsAt),
  endsOn: t.endsAt,
  city: t.city,
  venue: t.venue,
  category: t.category,
  status: t.status,
});

async function leadersOf(sex: 'm' | 'f'): Promise<LandingLeader[]> {
  const rows = await db().select({ p: profiles, name: users.name }).from(profiles).innerJoin(users, eq(users.id, profiles.userId))
    .where(and(listed(), eq(profiles.sex, sex))).orderBy(desc(profiles.value), asc(users.name), asc(profiles.id)).limit(LEADERS);
  return rows.map(({ p, name }) => ({ id: p.userId, name: fio(name), value: num(p.value), birthYear: p.birthYear, region: p.region }));
}

export async function landingData(today = localToday()): Promise<LandingData> {
  const x = db();
  const all = await x.select().from(tournaments).orderBy(asc(tournaments.startsAt), asc(tournaments.name));
  // Гостю — только опубликованное и в опубликованном виде: черновиков нет, правка ждёт публикации ✳ 30.11.2026.
  const published = await latestOf(x, all.map((t) => t.id));
  const wired = all.flatMap((t) => {
    const p = published.get(t.id);
    return p ? [tournamentWire(overlay(t, p.data as Snapshot))] : [];
  });
  // Ближайшие — ещё не закончившиеся: идёт сейчас или начнётся (у турнира без окончания — по дню начала).
  // Отменённый остаётся в списке с отметкой ✳ 30.11.2026 (TZ.md §4.3), но в баннер не попадает (`LandingView`).
  const upcoming = wired.filter((t) => t.status !== 'finished' && (t.endsOn ?? t.startsOn ?? today) >= today).slice(0, UPCOMING);
  const recent = wired.filter((t) => t.status === 'finished').reverse().slice(0, RECENT);
  const [men, women] = await Promise.all([leadersOf('m'), leadersOf('f')]);
  const [{ athletes }] = await x.select({ athletes: count() }).from(profiles).where(listed());
  const [{ regions }] = await x.select({ regions: sql<number>`count(distinct ${profiles.region})::int` }).from(profiles)
    .where(and(listed(), sql`${profiles.region} <> ''`));
  const played = all.filter((t) => published.has(t.id) && ['in_progress', 'finished'].includes(t.status)).length;
  const { results: news } = await newsFeed(x, { page: 1, pageSize: NEWS });
  return { upcoming, recent, leaders: { men, women }, stats: { athletes, regions, tournaments: played }, news };
}

/** Главная пересобирается раз в 5 минут; новость, отмена и перенос видны на ней сразу ✳ 30.11.2026. Вне Next
 *  (тесты, команды) пересборки нет — вызов молча ничего не делает. */
export function refreshLanding() {
  try {
    revalidatePath('/');
  } catch {
    // вне запроса Next
  }
}
