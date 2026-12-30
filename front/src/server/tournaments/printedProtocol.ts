import 'server-only';

import { asc, eq, inArray } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import {
  ratingRatingprofile as profiles, tournamentsGroupmatch as groupMatches, tournamentsGroupparticipant as groupParts, tournamentsMatch as matches,
  tournamentsSidemember as sideMembers, tournamentsTournamentgroup as groups, tournamentsTournamentparticipant as participants,
  usersUser,
} from '../db/schema';
import { denied, withLogin } from '../auth/session';
import { json, localDateOf, notFound } from '../http/drf';
import { num } from '../rating/decimal';
import { fio } from '../rating/routes';
import { eventLabel } from '@/shared/lib/events';
import type { Tournament } from './admission';
import { sectionLabel } from './bracketGraph';
import { hasLowerBracket, isSheetBracket } from './doubleElimPlan';
import { familyOf, kindOf, mainId } from './events';
import { placings } from './placings';
import { representativesOf } from './representative';
import { canSee, referees } from './roles';
import { sideUsers } from './sides';
import { roundLabel } from '../site/competition';
import { tournamentRow } from './wire';

/* Печатный протокол соревнований ✳ (30.12.2026, просьба федерации; образец — «Протокол ЧРК», ENGINE.md «Печатный протокол»):
   участники по регионам с представителем и суммой рейтинга, призёры каждого разряда, таблицы групп, все встречи сетки по
   кругам, подписи главного судьи и главного секретаря. Личный тренер и спортивный разряд из образца не печатаются: у спортсмена
   их в системе нет. Даты рождения — персональные данные: протокол открывают те, кто ведёт турнир (`canSee`: федерация, менеджеры,
   главный судья, заместитель, секретарь). */

type Cell = { score: string; games: string } | null;
export type PrintedSide = { name: string; region: string };
export type PrintedProtocol = {
  name: string;
  category: string;
  city: string;
  venue: string;
  startsOn: string | null;
  endsOn: string | null;
  chief: string | null;
  secretary: string | null;
  regions: { region: string; representative: string | null; total: number; people: { name: string; birthDate: string | null; birthYear: number | null; rating: number | null }[] }[];
  events: {
    id: string;
    label: string;
    places: { place: number; name: string; region: string }[];
    groups: { name: string; rows: (PrintedSide & { cells: Cell[]; points: number; place: number | null })[] }[];
    rounds: { title: string; matches: { number: number; a: PrintedSide | null; b: PrintedSide | null; score: string; games: string; winner: 'a' | 'b' | null }[] }[];
  }[];
};

/** Счёт партий со стороны `first`: «9,11,-3» — очки проигравшего партию, минус — партия проиграна. */
export function gamesNote(games: unknown, first = true): string {
  if (!Array.isArray(games)) return '';
  return (games as [number, number][]).map(([a, b]) => {
    const [mine, his] = first ? [a, b] : [b, a];
    return mine > his ? String(his) : `-${mine}`;
  }).join(',');
}

type Played = { player1Id: string | null; player2Id: string | null; score1: number | null; score2: number | null; winnerId: string | null; status: string; isWalkover: boolean; games: unknown };

/** Счёт встречи со стороны игрока; не сыграна — null. */
function cellFor(m: Played, first: boolean): Cell {
  if (m.status !== 'finished') return null;
  if (m.isWalkover) return { score: (m.winnerId === m.player1Id) === first ? 'W' : 'L', games: 'неявка' };
  const [a, b] = first ? [m.score1, m.score2] : [m.score2, m.score1];
  return { score: `${a ?? 0}-${b ?? 0}`, games: gamesNote(m.games, first) };
}

async function printedEvent(x: Exec, t: Tournament): Promise<PrintedProtocol['events'][number]> {
  const [roster, groupRows, bMatches] = await Promise.all([
    x.select({ p: participants, region: profiles.region }).from(participants).leftJoin(profiles, eq(profiles.userId, participants.userId)).where(eq(participants.tournamentId, t.id)),
    x.select().from(groups).where(eq(groups.tournamentId, t.id)).orderBy(asc(groups.order), asc(groups.id)),
    x.select().from(matches).where(eq(matches.tournamentId, t.id)).orderBy(asc(matches.roundNumber), asc(matches.matchNumber)),
  ]);
  const ids = groupRows.map((g) => g.id).concat([-1]);
  const [parts, gMatches] = await Promise.all([
    x.select().from(groupParts).where(inArray(groupParts.groupId, ids)),
    x.select().from(groupMatches).where(inArray(groupMatches.groupId, ids)),
  ]);
  const names = await sideUsers(x, t.id, [...roster.map((r) => r.p.userId), ...parts.map((p) => p.userId), ...bMatches.flatMap((m) => [m.player1Id, m.player2Id])]);
  // У пары и команды регион — регионы её игроков: в стороне бывают двое из разных.
  const members = await x.select({ lead: participants.userId, region: profiles.region }).from(participants).innerJoin(sideMembers, eq(sideMembers.participantId, participants.id))
    .leftJoin(profiles, eq(profiles.userId, sideMembers.userId)).where(eq(participants.tournamentId, t.id)).orderBy(asc(sideMembers.position));
  const regionOf = (id: string) => {
    const own = members.filter((m) => m.lead === id).map((m) => m.region ?? '');
    return own.length ? [...new Set(own.filter(Boolean))].join(' / ') : roster.find((r) => r.p.userId === id)?.region ?? '';
  };
  const side = (id: string | null): PrintedSide | null => (id ? { name: fio(names.get(id)?.name ?? '—'), region: regionOf(id) } : null);

  const double = isSheetBracket(t.format, bMatches);
  const lower = hasLowerBracket(t);
  const last = Math.max(0, ...bMatches.filter((m) => !m.isConsolation).map((m) => m.roundNumber));
  const rounds = new Map<string, PrintedProtocol['events'][number]['rounds'][number]>();
  // Проход без соперника — не встреча. Лист федерации печатается по номерам: подгруппа за подгруппой, затем финал.
  const order = double ? [...bMatches].sort((a, b) => (a.pool ?? 99) - (b.pool ?? 99) || a.matchNumber - b.matchNumber) : bMatches;
  for (const m of order) {
    if (m.status === 'finished' && !(m.player1Id && m.player2Id)) continue;
    const title = double ? sectionLabel(m, lower) : roundLabel(m.roundNumber, last, m.isConsolation);
    const c = cellFor(m, true);
    if (!rounds.has(title)) rounds.set(title, { title, matches: [] });
    rounds.get(title)!.matches.push({
      number: m.matchNumber, a: side(m.player1Id), b: side(m.player2Id), score: c?.score ?? '', games: c?.games ?? '',
      winner: !m.winnerId ? null : m.winnerId === m.player1Id ? 'a' : 'b',
    });
  }
  return {
    id: t.id,
    label: eventLabel(kindOf(t)),
    places: (await placings(x, t)).flatMap((p) => (p.place === null ? [] : [{ place: p.place, name: fio(p.player.name), region: regionOf(p.player.id) }])).sort((a, b) => a.place - b.place),
    groups: groupRows.map((g) => {
      const seats = parts.filter((p) => p.groupId === g.id).sort((a, b) => a.seed - b.seed);
      const played = gMatches.filter((m) => m.groupId === g.id);
      const done = played.length > 0 && played.every((m) => m.status === 'finished');
      const table = [...seats].sort((a, b) => b.points - a.points || b.diff - a.diff || b.wins - a.wins || a.seed - b.seed);
      return {
        name: g.name,
        rows: seats.map((s) => ({
          ...side(s.userId)!, points: s.points, place: done ? table.indexOf(s) + 1 : null,
          cells: seats.map((o) => {
            const m = played.find((r) => (r.player1Id === s.userId && r.player2Id === o.userId) || (r.player1Id === o.userId && r.player2Id === s.userId));
            return m ? cellFor(m, m.player1Id === s.userId) : null;
          }),
        })),
      };
    }),
    rounds: [...rounds.values()],
  };
}

export async function printedProtocol(x: Exec, any: Tournament): Promise<PrintedProtocol> {
  const family = await familyOf(x, any);
  const main = family.find((t) => t.id === mainId(any)) ?? any;
  const ids = family.map((t) => t.id);
  const [singles, inSides, staff, reps] = await Promise.all([
    x.select({ id: participants.userId, side: sideMembers.id }).from(participants).leftJoin(sideMembers, eq(sideMembers.participantId, participants.id)).where(inArray(participants.tournamentId, ids)),
    x.select({ id: sideMembers.userId }).from(sideMembers).innerJoin(participants, eq(participants.id, sideMembers.participantId)).where(inArray(participants.tournamentId, ids)),
    referees(x, main.id),
    representativesOf(x, main),
  ]);
  const everyone = [...new Set([...singles.filter((s) => s.side === null).map((s) => s.id), ...inSides.map((m) => m.id)])];
  const people = everyone.length
    ? await x.select({ name: usersUser.name, p: profiles }).from(usersUser).leftJoin(profiles, eq(profiles.userId, usersUser.id)).where(inArray(usersUser.id, everyone))
    : [];
  const byRegion = new Map<string, PrintedProtocol['regions'][number]>();
  for (const { name, p } of people) {
    const region = p?.region ?? '';
    if (!byRegion.has(region)) byRegion.set(region, { region, representative: reps.get(region)?.name ?? null, total: 0, people: [] });
    const r = byRegion.get(region)!;
    const rating = p && !p.removedAt ? num(p.value) : null;
    r.people.push({ name: fio(name), birthDate: p?.birthDate ?? null, birthYear: p?.birthYear ?? null, rating });
    r.total = Math.round((r.total + (rating ?? 0)) * 100) / 100;
  }
  for (const r of byRegion.values()) r.people.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.name.localeCompare(b.name, 'ru'));
  const officer = (kind: string) => staff.find((s) => s.kind === kind)?.user.name ?? null;
  const events = [];
  for (const t of family) events.push(await printedEvent(x, t));
  return {
    name: main.name, category: main.category, city: main.city, venue: main.venue, startsOn: localDateOf(main.startsAt), endsOn: main.endsAt,
    chief: officer('chief_referee'), secretary: officer('chief_secretary'),
    regions: [...byRegion.values()].sort((a, b) => a.region.localeCompare(b.region, 'ru')),
    events,
  };
}

/** GET /api/tournaments/<pk>/protocol/print/ — всё для печати, по всем разрядам турнира. */
export const printedProtocolRoute = withLogin<{ params: Promise<{ pk: string }> }>(async (_request, { params }, user) => {
  const x = db();
  const t = await tournamentRow(x, (await params).pk);
  if (!t) return notFound();
  if (!(await canSee(x, t.id, user))) return denied(user, 'Нет прав.');
  return json(await printedProtocol(x, t));
});
