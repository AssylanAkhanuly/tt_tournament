import 'server-only';

import { and, eq } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { tournamentsTournamentparticipant as participants, usersUser } from '../db/schema';
import { withLogin, type User } from '../auth/session';
import { isoDateTime, json, notFound } from '../http/drf';
import { AdmissionError, gate, kindsOf, labels, playersOpen, withdrawRefusal, type Tournament } from './admission';
import { isUnconfirmed, UNCONFIRMED } from '../registration/service';
import { requiresAdmission } from './medical';
import { visible } from './publication';
import { tournamentRow } from './wire';

/* «Моя заявка» спортсмена на турнир ✳ (30.11.2026, flows/14 Э14.3–Э14.4; ADMISSION.md «Спортсмен сам»).
   Экран кабинета спортсмена спрашивает одно: что со мной на этом турнире и что я могу сделать. Ответ
   собирает сервер теми же правилами, что ручки заявки и отзыва (`gate`, `withdrawRefusal`), — экран их не
   повторяет. Подаёт и отзывает спортсмен прежними ручками: `POST applications/ {as: 'self'}` и
   `DELETE applications/<свой id>/`. */

export type MyEntry = {
  /** Я в составе: кто заявил (сам, тренер региона), когда, допуск врача и можно ли отозвать. */
  entry: {
    entered_as: string;
    entered_by: { id: string; name: string } | null;
    by_me: boolean;
    joined_at: string | null;
    /** Решение врача; `required` — врач в турнире назначен и допуск что-то значит. */
    medical: { required: boolean; status: string; note: string };
    can_withdraw: boolean;
  } | null;
  /** Турнир принимает заявку от самого спортсмена (`self` среди заявителей). */
  self_allowed: boolean;
  /** Кто подаёт заявку на этот турнир — подпись, когда не я сам. */
  applicants_label: string;
  /** Можно подать прямо сейчас; нет — `closed` говорит почему (приём закрыт, не опубликован, начат, я не подтверждён). */
  can_apply: boolean;
  closed: string | null;
  recruitment: { active: boolean; until: string | null };
};

export async function myEntry(x: Exec, t: Tournament, user: User): Promise<MyEntry> {
  const [row] = await x.select({ p: participants, by: usersUser }).from(participants).leftJoin(usersUser, eq(usersUser.id, participants.enteredById))
    .where(and(eq(participants.tournamentId, t.id), eq(participants.userId, user.id)));
  let closed: string | null = null;
  try {
    await gate(x, t);
  } catch (e) {
    if (!(e instanceof AdmissionError)) throw e;
    closed = e.detail;
  }
  // Приём идёт, но спортсмен не подтверждён ✳ (20.12.2026) — кнопки нет, причина видна сразу, а не отказом.
  if (!closed && !row && (await isUnconfirmed(x, user.id))) closed = UNCONFIRMED;
  const selfAllowed = kindsOf(t).includes('self');
  return {
    entry: row ? {
      entered_as: row.p.enteredAs,
      entered_by: row.by ? { id: row.by.id, name: row.by.name } : null,
      by_me: row.p.enteredById === user.id,
      joined_at: isoDateTime(row.p.joinedAt),
      medical: { required: await requiresAdmission(x, t), status: row.p.medicalStatus, note: row.p.medicalNote },
      can_withdraw: withdrawRefusal(t, row.p, user.id) === null,
    } : null,
    self_allowed: selfAllowed,
    applicants_label: labels(kindsOf(t)),
    can_apply: !row && selfAllowed && closed === null,
    closed,
    recruitment: { active: playersOpen(t), until: t.playerRecruitmentUntil },
  };
}

type PkCtx = { params: Promise<{ pk: string }> };

/** GET /api/tournaments/<pk>/my-entry/ — моя заявка; черновик — как и сам турнир — не виден. */
export const myEntryRoute = withLogin<PkCtx>(async (_request, { params }, user) => {
  const x = db();
  const t = await tournamentRow(x, (await params).pk);
  if (!t || !(await visible(x, user, [t])).length) return notFound();
  return json(await myEntry(x, t, user));
});
