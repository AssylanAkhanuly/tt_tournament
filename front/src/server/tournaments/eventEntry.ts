import 'server-only';

import { eq } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { ratingRatingprofile as profiles, tournamentsTournamentparticipant as participants } from '../db/schema';
import { withLogin, type User } from '../auth/session';
import { isUnconfirmed, UNCONFIRMED } from '../registration/service';
import { json, notFound, readData } from '../http/drf';
import { actingKinds, AdmissionError, apply, gate, kindsOf, singly, type Tournament } from './admission';
import { familyOf, kindOf } from './events';
import { latestOf, overlay, visible, type Snapshot } from './publication';
import { requiresAdmission } from './medical';
import { entriesOf, isSides, usersOf, type Side } from './sides';
import { tournamentRow } from './wire';

/* Одна заявка на несколько разрядов ✳ (30.12.2026, просьба федерации: «чтобы люди не заявлялись каждый раз на разный турнир»;
   ADMISSION.md «Одна заявка на несколько разрядов»). Каждый разряд проверяется своими правилами (`admission.apply`), все — в
   одной транзакции: не прошёл один — не подан ни один, и отказ называет разряд. */

type PkCtx = { params: Promise<{ pk: string }> };

/** Почему этот заявитель в разряд не заявит; null — может. */
async function closedFor(x: Exec, t: Tournament, user: User, as: string, sex: string): Promise<string | null> {
  if (!kindsOf(t).includes(as) || !(as === 'self' || (await actingKinds(x, user, t)).includes(as))) return 'Заявку подаёт другой заявитель.';
  if (as === 'self' && (t.sex === 'm' || t.sex === 'f') && t.sex !== sex) return t.sex === 'm' ? 'Только мужчины.' : 'Только женщины.';
  if (as === 'self' && (await isUnconfirmed(x, user.id))) return UNCONFIRMED;
  try { await gate(x, t); } catch (e) {
    if (e instanceof AdmissionError) return e.detail;
    throw e;
  }
  return null;
}

/** GET /api/tournaments/<pk>/entry/?as=self — разряды турнира: заявлен ли уже и можно ли заявить. */
export const entryRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const x = db();
  const t = await tournamentRow(x, (await params).pk);
  if (!t) return notFound();
  const as = new URL(request.url).searchParams.get('as') ?? 'self';
  const [card] = await x.select({ sex: profiles.sex }).from(profiles).where(eq(profiles.userId, user.id));
  const out = [];
  const family = await visible(x, user, await familyOf(x, t));
  const latest = await latestOf(x, family.map((f) => f.id));
  for (const live of family) {
    // Условия — опубликованные, как у самой заявки ✳ (30.12.2026): иначе разряд виден открытым, а сервер отказывает.
    const p = latest.get(live.id);
    const row = p ? overlay(live, p.data as Snapshot) : live;
    const entered = as === 'self'
      ? (await entriesOf(x, user.id, row.id)).length > 0
      : (await x.select({ id: participants.id, by: participants.enteredById }).from(participants).where(eq(participants.tournamentId, row.id))).some((p) => p.by === user.id);
    out.push({ id: row.id, ...kindOf(row), entered, closed: entered ? null : await closedFor(x, row, user, as, card?.sex ?? ''), until: row.playerRecruitmentUntil, medical: await requiresAdmission(x, row) });
  }
  return json(out);
});

/** POST /api/tournaments/<pk>/entry/ {as, entries: [{id, sides: [{title, athlete_ids}]}]} — подать во все разом. */
export const entryPostRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const x = db();
  const t = await tournamentRow(x, (await params).pk);
  if (!t) return notFound();
  const data = await readData(request);
  const family = await familyOf(x, t);
  const entries = (Array.isArray(data.entries) ? data.entries : []) as { id?: unknown; sides?: unknown }[];
  if (!entries.length) return json({ detail: 'Выберите разряд.' }, { status: 400 });
  const wanted: { row: Tournament; sides: Side[] }[] = [];
  for (const e of entries) {
    const row = family.find((f) => f.id === e.id);
    if (!row || wanted.some((w) => w.row.id === row.id)) return json({ detail: 'Такого разряда в турнире нет.' }, { status: 400 });
    const raw = (Array.isArray(e.sides) ? e.sides : []) as { title?: unknown; athlete_ids?: unknown }[];
    const ids = raw.map((s) => [...new Set((Array.isArray(s?.athlete_ids) ? s.athlete_ids : []).map(String))]);
    const flat = ids.flat();
    if (!flat.length || !flat.every((id) => /^[0-9a-f-]{36}$/i.test(id))) return json({ detail: 'Спортсмен не найден.' }, { status: 400 });
    const found = await usersOf(x, flat);
    if (flat.some((id) => !found.has(id))) return json({ detail: 'Спортсмен не найден.' }, { status: 400 });
    wanted.push({ row, sides: isSides(row) ? ids.map((list, i) => ({ title: String(raw[i].title ?? '').trim(), athletes: list.map((id) => found.get(id)!) })) : singly(flat.map((id) => found.get(id)!)) });
  }
  let at: string | null = null;
  try {
    await x.transaction(async (raw) => {
      for (const w of wanted) {
        at = w.row.id;
        await apply(raw as unknown as Exec, w.row, user, String(data.as ?? ''), w.sides);
      }
    });
  } catch (e) {
    if (e instanceof AdmissionError) return json({ detail: e.detail, errors: e.errors, event: at }, { status: e.status });
    throw e;
  }
  return json({ entered: wanted.length }, { status: 201 });
});
