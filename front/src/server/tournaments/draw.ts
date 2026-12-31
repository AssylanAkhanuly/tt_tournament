import 'server-only';

import { randomInt } from 'node:crypto';

import { and, eq, inArray, isNull } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { ratingRatingprofile as profiles, tournamentsMatch as matches, tournamentsTournament as tournaments, tournamentsTournamentparticipant as participants } from '../db/schema';
import type { User } from '../auth/session';
import { actingRole, audit, type Change } from '../audit/log';
import type { Tournament } from './admission';
import { byRating, fetchMatch, FINISHED, groupName, resolveAfterFill, saveMatch, type MatchRow } from './bracket';
import { bracketCards, drawSeat, drawSeats, holdsFinal, openBracket, seatedAt, seatedSlots, TIERS, type BracketDraw } from './bracketDraw';
import { tournamentPlan, type Drawn } from './doubleElim';
import { doubleEliminationSize, isSheetFormat, SINGLE_ELIMINATION_SIZE, slotsOf } from './doubleElimPlan';
import { cardCounts, currentPot, draw, drawnGroups, drawRest, openDraw, UNRATED, type DrawEntry, type DrawState } from './groupDraw';
import { playing } from './medical';
import { finalSheet } from './poolsPlan';
import { groupCount, person, prepare, build, ScheduleError, type BuildSettings } from './schedule';
import { sidePlayers, sideUsers } from './sides';
import { forfeitReadyBracketMatches } from './standings';

/* Жеребьёвка ✳ (30.12.2026, просьба владельца продукта; Правила 2026, п. 3.6 и 4.7; ENGINE.md «Жеребьёвка групп» и «Жеребьёвка
   сетки»). Идёт на экране главного судьи: игрок подходит и открывает карту. Что под картой, решает сервер в момент хода; экран до
   этого ничего не знает. Состояние лежит в турнире (`group_draw`) — страницу можно закрыть и продолжить. До сборки расписания тянут
   группы («Группы»), подгруппы («Подгруппы и финал») и места сетки («до одного», «до двух поражений»); после подгрупп — места финала.
   Правила раскладки — `groupDraw.ts` и `bracketDraw.ts`, здесь — база, права строки и журнал. */

type State = DrawState | BracketDraw;
const isBracket = (s: State): s is BracketDraw => 'slots' in s;
const stateOf = (t: Tournament) => t.groupDraw as State | null;
const inPools = (t: Tournament) => t.format === 'pools';
/** Подгруппы — сеткой (`pools`) или таблицей (`group_playoff`) ✳ (31.12.2026): отметки жребия у них одни. */
const packed = (t: Tournament) => inPools(t) || t.format === 'group_playoff';
const toGroups = (t: Tournament) => t.format === 'groups' || t.format === 'group_playoff' || inPools(t);
/** Отмеченное, что в такой системе тянут до сборки. У подгрупп отметка одна — все ряды со второго. */
const placesOf = (t: Tournament): number[] => {
  if (packed(t)) return t.drawPlaces.flatMap((p) => (p === 2 ? Array.from({ length: 47 }, (_, i) => i + 2) : p === UNRATED ? [p] : []));
  if (toGroups(t)) return t.drawPlaces.filter((p) => p === UNRATED || (p >= 2 && p <= t.groupSize));
  return isSheetFormat(t.format) ? t.drawPlaces.filter((p) => (TIERS as readonly number[]).includes(p)) : [];
};
const groupsIn = (t: Tournament, entries: number) => (inPools(t) ? t.poolCount : groupCount(t, entries));
const nameOf = (t: Tournament, g: number) => (inPools(t) ? `Подгруппа ${g + 1}` : `Группа ${groupName(g)}`);

/** Регион и рейтинг стороны. Пара из разных регионов — регион сильнейшего, смешанная — мужчины (п. 3.6.3.2–3.6.3.3); команда — регион
 *  большинства. */
async function entriesOf(x: Exec, t: Tournament, leads: string[]): Promise<DrawEntry[]> {
  const people = await sidePlayers(x, t.id, leads);
  const cards = new Map((await x.select().from(profiles).where(inArray(profiles.userId, [...new Set([...people.values()].flat())]))).map((p) => [p.userId, p]));
  return leads.map((id) => {
    const mine = (people.get(id) ?? [id]).flatMap((u) => cards.get(u) ?? []);
    const strongest = [...mine].sort((a, b) => Number(b.value) - Number(a.value));
    const votes = (r: string) => mine.filter((p) => p.region === r).length;
    const from = t.discipline === 'team' ? [...strongest].sort((a, b) => votes(b.region) - votes(a.region))[0]
      : t.sex === 'x' ? mine.find((p) => p.sex === 'm') ?? strongest[0] : strongest[0];
    return { id, region: from?.region ?? '', rated: mine.length > 0 };
  });
}

const save = (x: Exec, t: Tournament, groupDraw: State | null) => x.update(tournaments).set({ groupDraw }).where(eq(tournaments.id, t.id));

async function log(x: Exec, t: Tournament, user: User, action: 'group_draw_started' | 'group_drawn' | 'group_draw_dropped', details: Change[] = []) {
  await audit(x, { actor: user, role: await actingRole(x, user, ['chief_referee', 'gsk_chairman']), action, object: { type: 'tournament', id: t.id, label: t.name }, details });
}

/** Состояние под замком: два касания подряд не вытянут одну карту дважды. */
async function current(x: Exec, t: Tournament): Promise<State> {
  const [row] = await x.select().from(tournaments).where(eq(tournaments.id, t.id)).for('update');
  const s = row && drawing(row) ? stateOf(row) : null;
  if (!s) throw new ScheduleError('Жеребьёвка не начата.');
  if (await changed(x, row, s)) throw new ScheduleError('Состав изменился — начните жеребьёвку заново.');
  return s;
}

/** Жребий сейчас тянут: до сборки расписания — или финал, которого сетка ещё ждёт. */
const drawing = (t: Tournament) => (t.scheduleStatus === 'none' ? stateOf(t) !== null : holdsFinal(t) && isFinal(stateOf(t)));
const isFinal = (s: State | null): s is BracketDraw => !!s && isBracket(s) && s.kind === 'final';

const sameSet = (s: State, ids: string[]) => ids.length === s.entries.length && ids.every((id) => s.entries.some((e) => e.id === id));
async function changed(x: Exec, t: Tournament, s: State) {
  if (!isFinal(s)) return !sameSet(s, (await playing(x, t)).map((p) => p.userId));
  const now = await finalEntries(x, t);
  return !now || JSON.stringify(now.map((e) => [e.id, e.pool])) !== JSON.stringify(s.entries.map((e) => [e.id, e.pool]));
}

/** Начать: параметры расписания проверяются сразу, чтобы не узнать об ошибке после последней карты. */
export async function start(x: Exec, tIn: Tournament, user: User, o: BuildSettings) {
  if (tIn.scheduleStatus === 'final') return startFinal(x, tIn, user);
  if (stateOf(tIn)) throw new ScheduleError('Жеребьёвка уже идёт.');
  const { t, seeded } = await prepare(x, tIn, o);
  const places = placesOf(t);
  if (isSheetFormat(t.format)) {
    try { tournamentPlan(t, seeded.length); } catch (e) { throw new ScheduleError((e as Error).message); }
  }
  if (!places.length || (toGroups(t) && groupsIn(t, seeded.length) < 2)) return build(x, tIn, o);
  const s = await opened(x, t, seeded.map((p) => p.userId));
  // Тянуть некому (в сетке двое или трое) — сразу собираем.
  if (isBracket(s) && !currentPot(s)) return build(x, tIn, o);
  await save(x, t, s);
  await log(x, t, user, 'group_draw_started');
}

/** Жеребьёвка до первой карты; `ids` — по силе. */
async function opened(x: Exec, t: Tournament, ids: string[]): Promise<State> {
  const entries = await entriesOf(x, t, ids);
  if (toGroups(t)) return openDraw(entries, { groups: groupsIn(t, ids.length), places: placesOf(t), pot: t.drawPot });
  const slots = t.format === 'double_elimination' ? slotsOf(doubleEliminationSize(ids.length)) : Array.from({ length: SINGLE_ELIMINATION_SIZE }, (_, i) => i + 1);
  return openBracket(entries.map(({ id, region }, power) => ({ id, region, power })), { slots, places: placesOf(t) });
}

/** Куда лёг жребий: «Группа A», «Подгруппа 3», «Позиция 17». */
function landed(t: Tournament, s: State, id: string): string {
  if (!isBracket(s)) return nameOf(t, s.picks.find((p) => p.id === id)!.group);
  const i = s.entries.findIndex((e) => e.id === id);
  return `Позиция ${seatedSlots(s).find((v) => v.entry === i)!.position}`;
}

/** Строки журнала о новых картах: кто и куда. */
async function drawnRows(x: Exec, t: Tournament, before: State, after: State): Promise<Change[]> {
  const fresh = [...after.picks].slice(before.picks.length).filter((p) => p.by !== 'seed');
  const users = await sideUsers(x, t.id, fresh.map((p) => p.id));
  return fresh.map((p) => ({ label: users.get(p.id)?.name ?? '—', before: null, after: landed(t, after, p.id) + (p.by === 'auto' ? ', автоматически' : '') }));
}

/** Игрок открыл карту номер `card` (с нуля). */
export async function pick(x: Exec, t: Tournament, user: User, playerId: unknown, card: unknown) {
  const s = await current(x, t);
  const who = String(playerId ?? '');
  const next = isBracket(s) ? drawSeat(s, who, Number(card), 'tap', randomInt) : draw(s, who, Number(card), 'tap', randomInt);
  if (!next) throw new ScheduleError('Этот игрок сейчас не тянет — обновите страницу.');
  await save(x, t, next);
  await log(x, t, user, 'group_drawn', await drawnRows(x, t, s, next));
}

export async function rest(x: Exec, t: Tournament, user: User) {
  const s = await current(x, t);
  if (!currentPot(s)) return;
  const next = isBracket(s) ? drawSeats(s, randomInt) : drawRest(s, randomInt);
  await save(x, t, next);
  await log(x, t, user, 'group_drawn', await drawnRows(x, t, s, next));
}

export async function drop(x: Exec, t: Tournament, user: User) {
  if (!drawing(t)) throw new ScheduleError('Жеребьёвка не начата.');
  await save(x, t, null);
  await log(x, t, user, 'group_draw_dropped');
}

/** Вытянутое — для сборки расписания; `null` — жребия у турнира нет, места по силе. */
async function finished<P extends { userId: string }>(x: Exec, t: Tournament, seeded: P[]): Promise<State | null> {
  if (!placesOf(t).length || (toGroups(t) && groupsIn(t, seeded.length) < 2)) return null;
  const ids = seeded.map((p) => p.userId);
  // Сетка, где тянуть некому, жеребьёвки не требует.
  const s = stateOf(t) ?? (toGroups(t) ? null : await opened(x, t, ids));
  if (!s || currentPot(s)) throw new ScheduleError('Сначала проведите жеребьёвку.');
  if (!sameSet(s, ids)) throw new ScheduleError('Состав изменился — проведите жеребьёвку заново.');
  return s;
}

export async function drawnGroupsOf<P extends { userId: string }>(x: Exec, t: Tournament, seeded: P[]): Promise<P[][] | null> {
  const s = await finished(x, t, seeded);
  if (!s || isBracket(s)) return null;
  const of = new Map(seeded.map((p) => [p.userId, p]));
  return drawnGroups(s).map((g) => g.map((id) => of.get(id)!));
}

/** Подгруппы или места листа — номерами участников по силе (`seeded`), а не по силе на день жеребьёвки. */
export async function drawnSheet<P extends { userId: string }>(x: Exec, t: Tournament, seeded: P[]): Promise<Drawn> {
  const s = await finished(x, t, seeded);
  if (!s) return {};
  const at = new Map(seeded.map((p, i) => [p.userId, i]));
  if (!isBracket(s)) return { split: drawnGroups(s).map((g) => g.map((id) => at.get(id)!).sort((a, b) => a - b)) };
  return { at: new Map([...seatedAt(s)].map(([position, i]) => [position, at.get(s.entries[i].id)!])) };
}

// ── Финал после подгрупп ─────────────────────────────────────────────

type Exit = { m: MatchRow; how: 'winner' | 'loser'; player: string | null; losses: number };

/** Кто вышел в финал за первые места и какой встречей — по связям сетки; `null` — подгруппы ещё играют. */
async function finalExits(x: Exec, t: Tournament): Promise<Exit[] | null> {
  const rows = await x.select().from(matches).where(eq(matches.tournamentId, t.id));
  const main = new Set(rows.filter((m) => m.pool === null && m.placeLo === 1).map((m) => m.id));
  // Встреча тех, кто уже проиграл: в неё хоть раз пришёл проигравший.
  const fallen = new Set<number>();
  for (const m of [...rows].sort((a, b) => a.roundNumber - b.roundNumber)) {
    if (m.pool === null) continue;
    if (m.loserNextId) fallen.add(m.loserNextId);
    if (m.winnerNextId && fallen.has(m.id)) fallen.add(m.winnerNextId);
  }
  const out: Exit[] = [];
  for (const m of rows) for (const how of ['winner', 'loser'] as const) {
    if (m.pool === null || !main.has((how === 'winner' ? m.winnerNextId : m.loserNextId) ?? -1)) continue;
    if (m.status !== FINISHED) return null;
    const player = how === 'winner' ? m.winnerId : m.winnerId === m.player1Id ? m.player2Id : m.player1Id;
    out.push({ m, how, player, losses: Number(fallen.has(m.id)) + Number(how === 'loser') });
  }
  return out.length ? out : null;
}

/** Участники финала по порядку мест сетки: первые подгрупп 1, 2, 3 …, вторые, … Встречу двоих, кто вышел без поражений, подгруппа не
 *  играет — первым из них считаем того, чей рейтинг выше (**наше**, QUESTIONS 28.12). */
async function finalEntries(x: Exec, t: Tournament) {
  const exits = await finalExits(x, t);
  if (!exits) return null;
  const power = new Map((await byRating(x, t.id)).map((p, i) => [p.userId, i]));
  const of = (e: Exit) => power.get(e.player!) ?? Infinity;
  const rows = new Map<number, number>();
  const list = exits.filter((e) => e.player).sort((a, b) => a.losses - b.losses || of(a) - of(b)).map((e) => {
    const row = rows.get(e.m.pool!) ?? 0;
    rows.set(e.m.pool!, row + 1);
    return { id: e.player!, power: of(e), pool: e.m.pool!, row };
  }).sort((a, b) => a.row - b.row || a.pool - b.pool);
  const region = new Map((await entriesOf(x, t, list.map((e) => e.id))).map((e) => [e.id, e.region]));
  return list.map((e) => ({ ...e, region: region.get(e.id) ?? '' }));
}

const sheetOf = (t: Tournament) => finalSheet({ pools: t.poolCount, advance: t.poolAdvance, finalFormat: t.finalFormat, third: !t.noThirdPlaceMatch, places: t.playPlaces });

async function startFinal(x: Exec, t: Tournament, user: User) {
  if (!holdsFinal(t) || t.status === 'finished') throw new ScheduleError('Финал этого турнира не тянут.');
  if (isFinal(stateOf(t))) throw new ScheduleError('Жеребьёвка уже идёт.');
  const entries = await finalEntries(x, t);
  if (!entries) throw new ScheduleError('Подгруппы ещё не сыграны.');
  await save(x, t, openBracket(entries, { slots: sheetOf(t).slots, places: TIERS, kind: 'final' }));
  await log(x, t, user, 'group_draw_started');
}

/** Расставить финал по жребию: встречи подгрупп теперь ведут на вытянутые места — правка их счёта дойдёт туда же. */
export async function seatFinal(x: Exec, t: Tournament) {
  const s = await current(x, t);
  if (!isFinal(s) || currentPot(s)) throw new ScheduleError('Сначала проведите жеребьёвку.');
  const exits = (await finalExits(x, t))!;
  const byNumber = new Map((await x.select().from(matches).where(and(eq(matches.tournamentId, t.id), isNull(matches.pool)))).map((m) => [m.matchNumber, m]));
  const seats = new Map(sheetOf(t).plan.flatMap((m) => ([m.a, m.b] as const).flatMap((from, i) => ('seed' in from ? [[from.seed, { n: m.n, slot: i + 1 }] as const] : []))));
  const taken = seatedAt(s);
  const free = [...seats.keys()].filter((p) => !taken.has(p));
  const positionOf = new Map([...taken].map(([position, i]) => [s.entries[i].id, position]));
  for (const e of exits) {
    const { n, slot } = seats.get((e.player ? positionOf.get(e.player) : free.pop())!)!;
    const to = byNumber.get(n)!;
    if (e.how === 'winner') Object.assign(e.m, { winnerNextId: to.id, winnerNextSlot: slot });
    else Object.assign(e.m, { loserNextId: to.id, loserNextSlot: slot });
    if (slot === 1) to.player1Id = e.player; else to.player2Id = e.player;
  }
  for (const m of new Set(exits.map((e) => e.m))) await saveMatch(x, m);
  const opening = [...new Set([...seats.values()].map((v) => v.n))].map((n) => byNumber.get(n)!);
  // Кому выпало играть без соперника, могло смениться: время, стол и судья переходят к встрече, которая будет.
  const real = (m: MatchRow) => [1, 2].every((slot) => (slot === 1 ? m.player1Id : m.player2Id) !== null || ![...seats].some(([p, v]) => v.n === m.matchNumber && v.slot === slot && !taken.has(p)));
  const spare = opening.filter((m) => !real(m) && m.scheduledAt);
  for (const m of opening.filter((v) => real(v) && !v.scheduledAt)) {
    const from = spare.pop();
    if (!from) break;
    Object.assign(m, { scheduledAt: from.scheduledAt, tableNumber: from.tableNumber, refereeId: from.refereeId });
    Object.assign(from, { scheduledAt: null, tableNumber: null, refereeId: null });
  }
  for (const m of opening) await saveMatch(x, m);
  await save(x, t, { ...s, applied: true });
  for (const m of opening) await resolveAfterFill(x, (await fetchMatch(x, m.id))!);
  await forfeitReadyBracketMatches(x, t);
}

/** Финал пора тянуть: подгруппы сыграны, а жеребьёвки ещё нет. */
export const finalDue = async (x: Exec, t: Tournament) => holdsFinal(t) && t.status !== 'finished' && !isFinal(stateOf(t)) && (await finalExits(x, t)) !== null;

// ── Экран ────────────────────────────────────────────────────────────

const QUARTERS = ['половина', 'четверть'];

/** Состав, который войдёт в расписание ✳ (31.12.2026): экран предлагает только настройки, возможные при нём. */
export async function squadOf(x: Exec, t: Tournament, leads: string[]) {
  const list = await entriesOf(x, t, leads);
  const entered = await x.select({ id: participants.id }).from(participants).where(eq(participants.tournamentId, t.id));
  return { total: list.length, unrated: list.filter((e) => !e.rated).length, entered: entered.length };
}

/** Экран жеребьёвки: кто тянет сейчас, сколько карт перед каждым и группы или сетка, как они стоят. */
export async function drawView(x: Exec, t: Tournament) {
  if (!drawing(t)) return null;
  const s = stateOf(t)!;
  const ids = s.entries.map((e) => e.id);
  const [users, now] = [await sideUsers(x, t.id, ids), currentPot(s)];
  const value = new Map((await x.select({ u: profiles.userId, v: profiles.value }).from(profiles).where(inArray(profiles.userId, ids))).map((r) => [r.u, r.v]));
  const region = new Map((await entriesOf(x, t, ids)).map((e) => [e.id, e.region]));
  const cards = isBracket(s) ? bracketCards(s) : cardCounts(s);
  const last = [...s.picks].reverse().find((p) => p.by !== 'seed');
  const show = (id: string) => ({ ...person(users.get(id))!, region: region.get(id) ?? '' });
  const seeds = now && `Посев ${now.pot.players[0] + 1}–${now.pot.players[now.pot.players.length - 1] + 1}`;
  const slots = isBracket(s) ? seatedSlots(s) : [];
  const parts = slots.length >= 8 ? 4 : 2;
  return {
    kind: isBracket(s) ? s.kind : inPools(t) ? 'pools' : 'groups',
    stale: await changed(x, t, s),
    done: !now,
    /** Что тянут: «2-е место в группе», «Посев 5–8», «Без рейтинга». */
    heading: !now ? null : now.pot.place === UNRATED ? 'Без рейтинга' : isBracket(s) || packed(t) ? seeds : now.pot.place + '-е место в группе',
    /** Подпись на карте. */
    card: isBracket(s) ? 'Позиция' : inPools(t) ? 'Подгруппа' : 'Группа',
    left: s.entries.length - s.picks.length,
    queue: (now?.left ?? []).map((i) => {
      const { id } = s.entries[i];
      return { ...show(id), rating: t.discipline === 'singles' && value.has(id) ? Number(value.get(id)) : null, cards: cards.get(id) ?? 0 };
    }),
    last: last?.id ?? null,
    groups: isBracket(s) ? [] : drawnGroups(s).map((g, i) => ({ name: inPools(t) ? String(i + 1) : groupName(i), players: g.map(show) })),
    /** Сетка частями: позиция листа, кто на ней, «соперника не будет». */
    bracket: isBracket(s)
      ? Array.from({ length: parts }, (_, k) => ({
          title: `${k + 1}-я ${QUARTERS[Number(parts === 4)]}`,
          slots: slots.slice((k * slots.length) / parts, ((k + 1) * slots.length) / parts).map((v) => ({ position: v.position, player: v.entry === null ? null : show(s.entries[v.entry].id), bye: v.bye })),
        }))
      : [],
  };
}
