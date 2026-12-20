import 'server-only';

import { and, asc, desc, eq, isNull, notInArray } from 'drizzle-orm';

import { db } from '../db/client';
import { ratingRatingprofile as profiles, tournamentsTournament as tournaments, usersUser as users } from '../db/schema';
import { fileUrl } from '../files/storage';
import { localDateOf, localToday } from '../http/drf';
import { num } from '../rating/decimal';
import * as engine from '../rating/engine';
import { fio } from '../rating/routes';
import { placings } from '../tournaments/placings';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import { albumsOfTournament } from './gallery';
import { inferCategory, type SiteCategory } from './calendarModel';
import { nationalTeams, type TeamAthlete } from './teams';

/* Спортивные блоки главной ✳ (30.11.2026, «ТЗ новый сайт», §4 «Главная страница»; SITE.md): то, что платформа
   уже ведёт и что открыто гостю, — соревнования, рейтинг-лист, цифры. С 03.12.2026 — свой модуль: главную
   собирает `landing.ts` из блоков (спорт, новости, федерация, медиа).

   ✳ 03.12.2026 (SITE.md «Соревнования, календарь, результаты, сборные»): плитки «Мужская / Женская сборная» — основной состав национальной сборной. */

export type LandingTournament = {
  id: string;
  name: string;
  /** Описание из сведений турнира — текст рядом с крупным турниром блока «Соревнования» ✳ 10.12.2026. */
  description: string;
  /** Начало с временем — для обратного отсчёта на главной. */
  startsAt: string | null;
  startsOn: string | null;
  endsOn: string | null;
  city: string;
  venue: string;
  category: string | null;
  siteCategory: SiteCategory;
  status: string;
  /** Победитель — только у завершённых на главной («Последние результаты»), по итоговым местам турнира. */
  champion: string | null;
  /** Обложка последнего альбома турнира в галерее сайта ✳ 04.12.2026 — у ближайших и завершённых на главной; нет
   *  альбома — нет и картинки (чужой снимок под турнир не подставляем). */
  cover: string | null;
};

/** Плитка сборной на главной: сколько в основном составе и чей снимок на обложке (лучший по рейтингу со снимком). */
export type SquadTile = { count: number; cover: { name: string; photo: string; cutout: boolean } | null };

/** `photo` — снимок профиля спортсмена (✳ 04.12.2026, для таблицы лидеров на главной); нет — инициалы. */
export type LandingLeader = { id: string; name: string; value: number; birthYear: number | null; region: string; photo: string | null };

/** Игрок сборной на главной ✳ (16.12.2026, блок «Наши сборные» по образцу toulousefc.com — карточки игроков). */
export type LandingAthlete = Pick<TeamAthlete, 'id' | 'name' | 'sex' | 'age' | 'region' | 'rating' | 'listPlace' | 'photo' | 'figure'>;
/** Сборная на главной — основной состав, сначала мужчины, потом женщины. */
export type LandingTeam = { key: string; title: string; athletes: LandingAthlete[] };

export type SportBlock = {
  teams: LandingTeam[];
  upcoming: LandingTournament[];
  recent: LandingTournament[];
  squads: { men: SquadTile; women: SquadTile; year: number };
  leaders: { men: LandingLeader[]; women: LandingLeader[] };
};

/** Лидеров у мужчин и у женщин на главной: ✳ 04.12.2026 по пять, ✳ 10.12.2026 по девять — таблица «Рейтинг» по образцу
 *  «Shot News» (вкладки «Мужчины · Женщины»). */
const LEADERS = 9;
/** ✳ 20.12.2026 восемь: блок «Соревнования» показывает шесть, отменённые из них выпадают. */
const UPCOMING = 8;
const RECENT = 3;
/** У скольких ближайших искать обложку альбома — все четыре блока «Соревнования» на главной ✳ 10.12.2026. */
const COVERED = 4;

function squadTile(list: TeamAthlete[]): SquadTile {
  const main = list.filter((a) => a.squad === 'main');
  const pic = main.find((a) => a.figure || a.photo);
  // Фигура (снимок по пояс без фона) стоит на плитке целиком, обычное фото — заполняет её.
  return { count: main.length, cover: pic ? { name: pic.name, photo: (pic.figure || pic.photo)!, cutout: !!pic.figure } : null };
}

/** Строка листа так же, как у `/api/rating/`: не удалённые, без «неактивных» и «аннулированных». */
const listed = () => and(isNull(profiles.removedAt), notInArray(profiles.status, [engine.STATUS_INACTIVE, engine.STATUS_VOID]));

export const tournamentWire = (t: typeof tournaments.$inferSelect): LandingTournament => ({
  id: t.id,
  name: t.name,
  description: t.description ?? '',
  startsAt: t.startsAt ? new Date(t.startsAt).toISOString() : null,
  startsOn: localDateOf(t.startsAt),
  endsOn: t.endsAt,
  city: t.city,
  venue: t.venue,
  category: t.category,
  siteCategory: inferCategory(t.name, t.ageMax),
  status: t.status,
  champion: null,
  cover: null,
});

async function leadersOf(sex: 'm' | 'f'): Promise<LandingLeader[]> {
  const rows = await db().select({ p: profiles, name: users.name, avatar: users.avatar }).from(profiles).innerJoin(users, eq(users.id, profiles.userId))
    .where(and(listed(), eq(profiles.sex, sex))).orderBy(desc(profiles.value), asc(users.name), asc(profiles.id)).limit(LEADERS);
  return rows.map(({ p, name, avatar }) => ({ id: p.userId, name: fio(name), value: num(p.value), birthYear: p.birthYear, region: p.region, photo: fileUrl(avatar) }));
}

/** Ближайший неотменённый опубликованный турнир — для «Ближайшего турнира» в плавающей навигации на всех страницах
 *  сайта ✳ (16.12.2026, по образцу toulousefc.com). Без обложек и мест: им нужна только дата и город. */
export async function nextTournament(today = localToday()): Promise<LandingTournament | null> {
  const x = db();
  const all = await x.select().from(tournaments).orderBy(asc(tournaments.startsAt), asc(tournaments.name));
  const published = await latestOf(x, all.map((t) => t.id));
  for (const t of all) {
    const p = published.get(t.id);
    if (!p) continue;
    const w = tournamentWire(overlay(t, p.data as Snapshot));
    if (w.status !== 'finished' && w.status !== 'cancelled' && (w.endsOn ?? w.startsOn ?? today) >= today) return w;
  }
  return null;
}

export async function sportBlock(today = localToday()): Promise<SportBlock> {
  const x = db();
  const all = await x.select().from(tournaments).orderBy(asc(tournaments.startsAt), asc(tournaments.name));
  // Гостю — только опубликованное и в опубликованном виде: черновиков нет, правка ждёт публикации ✳ 30.11.2026.
  const [published, teams] = await Promise.all([latestOf(x, all.map((t) => t.id)), nationalTeams(x, today)]);
  const wired = all.flatMap((t) => {
    const p = published.get(t.id);
    return p ? [tournamentWire(overlay(t, p.data as Snapshot))] : [];
  });
  const adult = teams.find((t) => t.key === 'adult')!;
  const squads = { men: squadTile(adult.men), women: squadTile(adult.women), year: Number(today.slice(0, 4)) };
  // Ближайшие — ещё не закончившиеся: идёт сейчас или начнётся (у турнира без окончания — по дню начала).
  // Отменённый остаётся в списке с отметкой ✳ 30.11.2026 (TZ.md §4.3), но в баннер не попадает (`LandingView`).
  const coverOf = async (id: string) => (await albumsOfTournament(x, id))[0]?.cover ?? null;
  const upcoming = await Promise.all(
    wired.filter((t) => t.status !== 'finished' && (t.endsOn ?? t.startsOn ?? today) >= today).slice(0, UPCOMING)
      .map(async (t, i) => (i < COVERED ? { ...t, cover: await coverOf(t.id) } : t)),
  );
  const byId = new Map(all.map((t) => [t.id, t]));
  const recent = await Promise.all(
    wired.filter((t) => t.status === 'finished').reverse().slice(0, RECENT).map(async (t) => {
      const first = (await placings(x, byId.get(t.id)!)).find((p) => p.place === 1);
      return { ...t, champion: first ? fio(first.player.name) : null, cover: await coverOf(t.id) };
    }),
  );
  const [men, women] = await Promise.all([leadersOf('m'), leadersOf('f')]);
  const athlete = ({ id, name, sex, age, region, rating, listPlace, photo, figure }: TeamAthlete): LandingAthlete => ({ id, name, sex, age, region, rating, listPlace, photo, figure });
  const landingTeams: LandingTeam[] = teams
    .map((t) => ({ key: t.key, title: t.title, athletes: [...t.men, ...t.women].filter((a) => a.squad === 'main').map(athlete) }))
    .filter((t) => t.athletes.length > 0);
  return { teams: landingTeams, upcoming, recent, squads, leaders: { men, women } };
}
