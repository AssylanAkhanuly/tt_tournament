import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, desc, eq, inArray, isNull, like, notInArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  ratingRatingprofile as profiles, siteAlbum, siteEvent, siteTournamentCategory, siteVideo, tournamentsMatch, tournamentsTournament as tournaments,
  tournamentsTournamentparticipant as participants, usersUser,
} from '../db/schema';
import { localToday } from '../http/drf';
import * as engine from '../rating/engine';
import { blankMatch } from '../tournaments/bracket';
import { freshParticipant, freshTournament } from '../tournaments/model';
import { publishAtOnce } from '../tournaments/publication';
import { CommandError, type Args, type Out } from './cli';

/* `seed_site_demo` ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные») — показательные данные
   разделов сайта и опора сквозной проверки `e2e/site-sport.spec.ts`: завершённый опубликованный турнир с сеткой на
   четверых (полуфиналы и финал) из лидеров листа, альбом и видео сайта, привязанные к нему, его категория сайта и
   опубликованное международное событие календаря. Всё — «[e2e] » в названии (`e2e-site-` в адресе альбома):
   повторный запуск сначала сносит прежнее, а турнир сносит и `seed_rating_demo --reset`. */

export const SITE_DEMO = {
  tournament: '[e2e] Сайт: Кубок с сеткой',
  album: 'e2e-site-album',
  video: 'dQw4w9WgXcQ',
  event: '[e2e] Сайт: WTT Feeder Doha',
};

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export async function seedSiteDemo(x: Exec, _a: Args, out: Out) {
  // Прежние строки проверки.
  const old = (await x.select({ id: tournaments.id }).from(tournaments).where(like(tournaments.name, '[e2e] Сайт:%'))).map((r) => r.id);
  if (old.length) await x.delete(tournaments).where(inArray(tournaments.id, old));
  await x.delete(siteAlbum).where(like(siteAlbum.slug, 'e2e-site-%'));
  await x.delete(siteVideo).where(like(siteVideo.title, '[e2e] %'));
  await x.delete(siteEvent).where(like(siteEvent.title, '[e2e] %'));

  const four = await x.select({ id: profiles.userId }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId))
    .where(and(isNull(profiles.removedAt), notInArray(profiles.status, [engine.STATUS_INACTIVE, engine.STATUS_VOID]), eq(profiles.sex, 'm')))
    .orderBy(desc(profiles.value), asc(usersUser.name)).limit(4);
  if (four.length < 4) throw new CommandError('В листе меньше четырёх мужчин — сначала seed_rating_demo.');
  const [a, b, c, d] = four.map((r) => r.id);

  const today = localToday();
  const start = shift(today, -3);
  const [t] = await x.insert(tournaments).values(freshTournament({
    name: SITE_DEMO.tournament, createdById: a, status: 'finished', startsAt: `${start}T04:00:00Z`, endsAt: shift(start, 1), city: 'Алматы',
    venue: 'Дворец спорта им. Балуана Шолака', region: 'Алматы', format: 'single_elimination', isRating: false, finishedAt: new Date().toISOString(),
  })).returning();
  await publishAtOnce(x, t, a);
  for (const userId of [a, b, c, d]) await x.insert(participants).values(freshParticipant({ tournamentId: t.id, userId }));
  const played = (round: number, n: number, p1: string, p2: string, s1: number, s2: number) =>
    x.insert(tournamentsMatch).values(blankMatch({ tournamentId: t.id, roundNumber: round, matchNumber: n, player1Id: p1, player2Id: p2, score1: s1, score2: s2, winnerId: s1 > s2 ? p1 : p2, status: 'finished' }));
  await played(1, 1, a, d, 3, 1);
  await played(1, 2, b, c, 2, 3);
  await played(2, 1, a, c, 3, 2);
  await x.insert(siteTournamentCategory).values({ tournamentId: t.id, category: 'cup' });

  await x.insert(siteAlbum).values({ id: randomUUID(), slug: SITE_DEMO.album, title: '[e2e] Сайт: фото финала', eventOn: start, tournamentId: t.id, isPublished: true });
  await x.insert(siteVideo).values({ id: randomUUID(), title: '[e2e] Сайт: финал', youtubeId: SITE_DEMO.video, publishedOn: start, tournamentId: t.id, isPublished: true });
  await x.insert(siteEvent).values({
    id: randomUUID(), title: SITE_DEMO.event, startsOn: shift(today, 10), endsOn: shift(today, 13), place: 'Доха', region: 'Катар', category: 'international',
    url: 'https://worldtabletennis.com', isPublished: true,
  });
  out(`Сайт: турнир «${t.name}» (${t.id}), альбом, видео и событие календаря`);
}
