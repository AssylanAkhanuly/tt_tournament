import 'server-only';

import { eq, inArray } from 'drizzle-orm';

import { eventLabel } from '@/shared/lib/events';

import { hasRole, withLogin, type User } from '../auth/session';
import { db, type Exec } from '../db/client';
import { tournamentsTournament as tournaments } from '../db/schema';
import { json, notFound, readData } from '../http/drf';
import { locked, playersOpen, type Tournament } from './admission';
import { canManage, hasStarted } from './core';
import { doubleEliminationSize, singleEliminationSize } from './doubleElimPlan';
import { squadOf } from './draw';
import { familyOf, kindOf, mainId } from './events';
import { playing } from './medical';
import { poolsError } from './poolsPlan';
import { tableError } from './tablePools';
import { visible } from './publication';
import { isChief } from './roles';
import { auditTournament, tournamentChanges } from './trail';
import { tournamentRow } from './wire';

/* Настройки одного разряда — другим ✳ (31.12.2026, просьба владельца продукта; ENGINE.md «Несколько разрядов в одном турнире»).
   Две части: «Расписание» — система, её настройки, столы, время матча, дни и победы; «Участники» — предел, квота и ценз. Пол и вид
   не копируются — это сам разряд; общие сведения и так одни. Запреты — те же, что у правки одного разряда (`updateRoute`). */

export const PARTS = ['schedule', 'players'] as const;
export type Part = (typeof PARTS)[number];

const FIELDS = {
  schedule: [
    'format', 'groupSize', 'poolCount', 'poolAdvance', 'finalFormat', 'lowerFinal', 'playPlaces', 'noThirdPlaceMatch', 'drawPlaces', 'drawPot',
    'scheduleTables', 'scheduleMatchMinutes', 'scheduleDays', 'gamesToWin',
  ],
  players: ['participantLimit', 'regionQuota', 'ratingMin', 'ratingMax'],
} as const satisfies Record<Part, readonly (keyof Tournament)[]>;

/** Командная встреча — из пяти личных: больше трёх побед не бывает. */
const TEAM_WINS = 3;

/** Собирается ли система источника при составе разряда; приём ещё идёт — состава нет, проверять нечего. */
async function fits(x: Exec, from: Tournament, to: Tournament): Promise<boolean> {
  if (playersOpen(to)) return true;
  const { total } = await squadOf(x, to, (await playing(x, to)).map((p) => p.userId));
  if (total < 2) return true;
  try {
    if (from.format === 'single_elimination') singleEliminationSize(total);
    if (from.format === 'double_elimination') doubleEliminationSize(total);
  } catch {
    return false;
  }
  if (from.format === 'group_playoff') return tableError(total, { pools: from.poolCount, advance: from.poolAdvance, finalFormat: from.finalFormat }) === null;
  return from.format !== 'pools' || poolsError(total, {
    pools: from.poolCount, advance: from.poolAdvance, finalFormat: from.finalFormat, lowerFinal: from.lowerFinal, third: !from.noThirdPlaceMatch, places: from.playPlaces,
  }) === null;
}

/** Почему в разряд эту часть не скопировать; `null` — можно. */
async function refusal(x: Exec, from: Tournament, to: Tournament, part: Part): Promise<string | null> {
  if (to.status === 'cancelled') return 'Отменён';
  if (to.status !== 'open') return 'Уже начат';
  if (part === 'players') return (await locked(x, to)) ? 'Есть заявки' : null;
  if (from.format === 'manual' || to.format === 'manual') return 'Система не копируется';
  if (to.scheduleStatus !== 'none') return 'Расписание сформировано';
  if (to.groupDraw) return 'Идёт жеребьёвка';
  if (await hasStarted(x, to)) return 'Уже начат';
  return (await fits(x, from, to)) ? null : 'Не подходит по числу участников';
}

/** Что запишется в разряд. */
export function copied(from: Tournament, to: Pick<Tournament, 'discipline' | 'gamesToWin'>, parts: Part[]): Partial<Tournament> {
  const set = Object.fromEntries(parts.flatMap((p) => FIELDS[p].map((k) => [k, from[k]]))) as Partial<Tournament>;
  if (to.discipline === 'team' && (set.gamesToWin ?? 0) > TEAM_WINS) set.gamesToWin = to.gamesToWin;
  return set;
}

type PkCtx = { params: Promise<{ pk: string }> };
const bad = (detail: string) => json({ detail }, { status: 400 });

const guarded = (handler: (x: Exec, t: Tournament, request: Request, user: User) => Promise<Response>) =>
  withLogin<PkCtx>(async (request, { params }, user) => {
    const x = db();
    const t = await tournamentRow(x, (await params).pk);
    if (!t) return notFound();
    if (!((await canManage(x, user, t)) || (await hasRole(user, 'gsk_chairman', 'federation_admin')) || (await isChief(x, t.id, user)))) return json({ detail: 'Нет прав.' }, { status: 403 });
    return handler(x, t, request, user);
  });

const others = async (x: Exec, t: Tournament, user: User) => visible(x, user, (await familyOf(x, t)).filter((r) => r.id !== t.id));

/** GET …/copy-settings/ — остальные разряды и что в них можно скопировать. */
export const targetsRoute = guarded(async (x, t, _request, user) => json({
  targets: await Promise.all((await others(x, t, user)).map(async (r) => ({
    id: r.id, ...kindOf(r), schedule: await refusal(x, t, r, 'schedule'), players: await refusal(x, t, r, 'players'),
  }))),
}));

/** POST …/copy-settings/ {to: [id], parts: ['schedule', 'players']} — всем сразу или никому. */
export const copyRoute = guarded(async (x, t, request, user) => {
  const data = await readData(request);
  const ids = Array.isArray(data.to) ? [...new Set(data.to)] : [];
  const parts = PARTS.filter((p) => Array.isArray(data.parts) && data.parts.includes(p));
  if (!ids.length) return bad('Выберите разряд.');
  if (!parts.length) return bad('Выберите, что копировать.');
  const seen = new Set((await others(x, t, user)).map((r) => r.id));
  if (ids.some((id) => typeof id !== 'string' || !seen.has(id))) return bad('Такого разряда в турнире нет.');
  const error = await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    await tx.select({ id: tournaments.id }).from(tournaments).where(eq(tournaments.id, mainId(t))).for('update');
    const rows = await tx.select().from(tournaments).where(inArray(tournaments.id, [t.id, ...(ids as string[])])).for('update');
    const from = rows.find((r) => r.id === t.id)!;
    const to = rows.filter((r) => r.id !== t.id);
    for (const r of to) for (const p of parts) {
      const why = await refusal(tx, from, r, p);
      if (why) return `«${eventLabel(kindOf(r))}»: ${why[0].toLowerCase() + why.slice(1)}.`;
    }
    for (const r of to) {
      const [row] = await tx.update(tournaments).set(copied(from, r, parts)).where(eq(tournaments.id, r.id)).returning();
      const changes = tournamentChanges(r, row);
      if (changes.length) await auditTournament(tx, user, 'tournament_updated', row, changes);
    }
    return null;
  });
  return error ? bad(error) : json({ copied: ids });
});
