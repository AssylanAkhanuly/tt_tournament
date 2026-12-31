import 'server-only';

import { eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { ratingRatingprofile as profiles, usersUser as users } from '../db/schema';
import { fileUrl } from '../files/storage';
import { competition, type CompetitionMatch } from './competition';
import { liveStreams, type VideoCard } from './gallery';

/* Трансляции столов с матчем ✳ (14.12.2026, просьба владельца продукта: карточка трансляции — как карточка живого матча,
   образец #8 «Live Match», «жидкое стекло»). Видео сайта с отметкой «трансляция» (`liveStreams`); стол — число в
   названии видео («Стол 3»), своего поля стола у видео нет. Если видео привязано к турниру, к нему подбирается матч этого
   стола из опубликованного расписания (`competition`): идущий, а нет — ближайший несыгранный; игроки — с фото и
   снимком «по пояс». Нет турнира, стола или матча — карточка без матча. */

export type StreamPlayer = { id: string | null; name: string; avatar: string | null; figure: string | null; sex: string };
export type StreamMatch = { label: string; live: boolean; at: string | null; score1: number | null; score2: number | null; player1: StreamPlayer; player2: StreamPlayer };
export type StreamCard = VideoCard & { table: number | null; venue: string; match: StreamMatch | null };

const tableOf = (title: string) => {
  const m = title.match(/(\d+)/);
  return m ? Number(m[1]) : null;
};

/** Матч стола: идущий, иначе ближайший несыгранный по времени. */
function pick(matches: CompetitionMatch[], table: number): CompetitionMatch | null {
  const on = matches.filter((m) => m.table === table && !m.walkover);
  return on.find((m) => m.live) ?? on.filter((m) => !m.finished).sort((a, b) => (a.at ?? '9999').localeCompare(b.at ?? '9999'))[0] ?? null;
}

export async function streamCards(x: Exec, request: Request): Promise<StreamCard[]> {
  const streams = await liveStreams(x);
  const ids = [...new Set(streams.map((s) => s.tournament?.id).filter((v): v is string => !!v))];
  const comps = new Map((await Promise.all(ids.map((id) => competition(x, id)))).filter((c) => !!c).map((c) => [c!.id, c!]));
  const chosen = streams.map((s) => {
    const table = tableOf(s.title);
    const c = s.tournament ? comps.get(s.tournament.id) : undefined;
    return { s, table, c, m: c && table !== null ? pick(c.matches, table) : null };
  });
  const people = [...new Set(chosen.flatMap(({ m }) => (m ? [m.player1Id, m.player2Id] : [])).filter((v): v is string => !!v))];
  const photos = new Map(
    people.length ? (await x.select({ id: users.id, avatar: users.avatar, figure: users.figure, sex: profiles.sex }).from(users).leftJoin(profiles, eq(profiles.userId, users.id)).where(inArray(users.id, people))).map((u) => [u.id, u]) : [],
  );
  const player = (id: string | null, name: string | null): StreamPlayer => ({
    id, name: name ?? '—',
    avatar: id ? fileUrl(photos.get(id)?.avatar ?? null, request) : null,
    figure: id ? fileUrl(photos.get(id)?.figure ?? null, request) : null,
    sex: (id && photos.get(id)?.sex) || '',
  });
  return chosen.map(({ s, table, c, m }) => ({
    ...s, table, venue: c ? [c.city, c.venue].filter(Boolean).join(', ') : '',
    match: m ? { label: m.label, live: m.live, at: m.at, score1: m.score1, score2: m.score2, player1: player(m.player1Id, m.player1), player2: player(m.player2Id, m.player2) } : null,
  }));
}
