import 'server-only';

import { inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { usersUser as users } from '../db/schema';
import { fileUrl } from '../files/storage';
import { competition } from './competition';
import type { LandingTournament } from './sportBlock';

/* Матчи на главной ✳ (10.12.2026, образцы владельца продукта: «Next match» из «Shot News» и полоса счёта под шапкой
   «Sport88»). Берутся из опубликованного расписания ближайших турниров (`competition` — то же, что видит гость на
   странице соревнования): несыгранные матчи с обоими игроками — сначала идущие, потом по времени. Полоса под шапкой
   показывает первые `STRIP`, «Ближайший матч» — первый ещё не начавшийся. Расписания нет ни у одного — список пуст, и
   «Ближайший матч» показывает ближайший турнир. */

export type MatchSide = { id: string; name: string; region: string; sex: string; photo: string | null };
export type LandingMatch = {
  key: string;
  tournamentId: string;
  tournamentName: string;
  label: string;
  at: string | null;
  table: number | null;
  city: string;
  venue: string;
  /** Обложка турнира (альбом в галерее) — круг места в полосе матчей; нет — снимок зала на главной. */
  cover: string | null;
  live: boolean;
  /** Партии по ходу матча — только у идущего. */
  score1: number | null;
  score2: number | null;
  player1: MatchSide;
  player2: MatchSide;
};

/** Сколько ближайших турниров просматривается — у главной их до шести, расписание есть у идущих. */
const LOOK_AHEAD = 3;
/** Идущих турниров, чьи матчи смотрятся, — наше значение: больше в один день федерация не проводит. */
const LIVE_TOURNAMENTS = 6;
/** Матчей в полосе под шапкой (у образца — семь карточек в ряд). */
const STRIP = 8;

export async function matchesAhead(x: Exec, upcoming: LandingTournament[]): Promise<LandingMatch[]> {
  const found: (Omit<LandingMatch, 'player1' | 'player2'> & { p1: [string, string | null]; p2: [string, string | null]; who: Map<string, { region: string; sex: string }> })[] = [];
  // Идущие — все (их матчи — в «LIVE» главной ✳ 24.12.2026), к ним — ближайшие `LOOK_AHEAD` предстоящих.
  const open = upcoming.filter((u) => u.status !== 'cancelled');
  const look = [...open.filter((u) => u.status === 'in_progress').slice(0, LIVE_TOURNAMENTS), ...open.filter((u) => u.status !== 'in_progress').slice(0, LOOK_AHEAD)];
  for (const t of look) {
    const c = await competition(x, t.id);
    if (!c) continue;
    const who = new Map(c.participants.map((p) => [p.id, { region: p.region, sex: p.sex }]));
    for (const m of c.matches) {
      if (m.finished || !m.player1Id || !m.player2Id) continue;
      found.push({
        key: `${c.id}:${m.key}`, tournamentId: c.id, tournamentName: c.name, label: m.label, at: m.at, table: m.table,
        city: c.city, venue: c.venue, cover: t.cover, live: m.live, score1: m.live ? m.score1 : null, score2: m.live ? m.score2 : null,
        p1: [m.player1Id, m.player1], p2: [m.player2Id, m.player2], who,
      });
    }
  }
  const list = found.sort((a, b) => Number(b.live) - Number(a.live) || (a.at ?? '9').localeCompare(b.at ?? '9')).slice(0, STRIP);
  const ids = [...new Set(list.flatMap((m) => [m.p1[0], m.p2[0]]))];
  const avatars = ids.length
    ? new Map((await x.select({ id: users.id, avatar: users.avatar }).from(users).where(inArray(users.id, ids))).map((u) => [u.id, fileUrl(u.avatar)]))
    : new Map<string, string | null>();
  return list.map(({ p1, p2, who, ...m }) => {
    const side = ([id, name]: [string, string | null]): MatchSide => ({ id, name: name ?? '—', region: who.get(id)?.region ?? '', sex: who.get(id)?.sex ?? '', photo: avatars.get(id) ?? null });
    return { ...m, player1: side(p1), player2: side(p2) };
  });
}

/** «Ближайший матч» — первый ещё не начавшийся; все идут — первый из идущих. */
export const nextOf = (matches: LandingMatch[]): LandingMatch | null => matches.find((m) => !m.live) ?? matches[0] ?? null;
