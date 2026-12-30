import 'server-only';

import { eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { notificationsNotification as notes, tournamentsTournament as tournaments } from '../db/schema';
import type { User } from '../auth/session';
import { actingRole, audit, type Change } from '../audit/log';
import { localDateOf, nowMicro } from '../http/drf';
import { CANCELLED, type Tournament } from './admission';
import { publishFields } from './publication';
import { peopleOf } from './sides';

/* Отмена и перенос турнира ✳ (30.11.2026; TZ.md §4.3 «Отменён», flows/01 Э1.9).

   - Кто: председатель ГСК (TZ.md §4.3) и администратор федерации (flows/01 Э1.9 — «полный доступ»), служебная
     учётка. Администратор клуба и главный судья — нет: отмена снимает турнир с календаря федерации.
   - Когда: на любом этапе до «Завершён» и до закрытия итогового протокола (сыгранный турнир не отменяют). Отменённый не переносят и не отменяют второй раз; вернуть отменённый
     нельзя — значение наше (документ федерации обратного хода не описывает).
   - Причина обязательна: она уходит в журнал (ACCESS.md «Журнал»), участникам — в уведомление, гостям — на
     страницу турнира (у отмены).
   - Отмена: состояние `cancelled`, когда и почему. Приём заявок игроков и судей закрывается, заявки и состав
     сохраняются; сыгранные матчи остаются в истории, в рейтинг не идут — протокола у отменённого не будет
     (TZ.md §4.3). В версию публикации отмена не входит: состояния в снимке сведений нет, оно у турнира одно для
     всех и видно сразу.
   - Перенос: новые даты начала и окончания, состояние сохраняется. У опубликованного турнира перенос сразу
     становится новой версией публикации (только даты поверх прошлой версии, комментарий — «Перенос: причина»):
     иначе зрители до следующей публикации видели бы старые даты. Прочая неопубликованная правка остаётся
     неопубликованной. */

export class CancelError extends Error {}

const REASON_MAX = 500;
const ROLES = ['gsk_chairman', 'federation_admin'];
const STATUS: Record<string, string> = { open: 'Подготовка', in_progress: 'Идёт', finished: 'Завершён', cancelled: 'Отменён' };

function reasonOf(v: unknown): string {
  const reason = String(v ?? '').trim();
  if (!reason) throw new CancelError('Укажите причину.');
  if (reason.length > REASON_MAX) throw new CancelError(`Причина — не длиннее ${REASON_MAX} знаков.`);
  return reason;
}

function mustBeOpen(t: Tournament, what: string) {
  if (t.status === CANCELLED) throw new CancelError(`Турнир уже отменён — ${what} нельзя.`);
  if (t.status === 'finished') throw new CancelError(`Турнир завершён — ${what} нельзя.`);
  // Итоговый протокол закрыт (TZ.md §4.3 «Итоговый протокол») — турнир сыгран, ждёт только суток на исправление.
  if (t.protocolClosedAt) throw new CancelError(`Итоговый протокол закрыт — ${what} нельзя.`);
}

const day = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : null);

/** Уведомление каждому участнику турнира: заявки сохраняются, о перемене им надо знать (TZ.md §10.1). */
async function notifyParticipants(x: Exec, t: Tournament, type: string, title: string, body: string, told: Set<string>) {
  // Играющему в нескольких разрядах ✳ (30.12.2026) — одно уведомление.
  const rows = (await peopleOf(x, t.id)).filter((u) => !told.has(u));
  for (const u of rows) told.add(u);
  if (!rows.length) return;
  await x.insert(notes).values(rows.map((userId) => ({
    userId, type, title: title.slice(0, 200), body: body.slice(0, 400), tournamentId: t.id, matchKind: '', matchId: null, tableNumber: null,
    isRead: false, createdAt: nowMicro(),
  })));
}

const logAs = async (x: Exec, user: User) => actingRole(x, user, ROLES);

/** «Отменить соревнование». */
export async function cancelTournament(x: Exec, user: User, t: Tournament, reasonIn: unknown, told = new Set<string>()): Promise<Tournament> {
  mustBeOpen(t, 'отменить');
  const reason = reasonOf(reasonIn);
  const [saved] = await x.update(tournaments).set({
    status: CANCELLED, cancelledAt: nowMicro(), cancelReason: reason, playerRecruitmentOpen: false, refereeRecruitmentOpen: false,
  }).where(eq(tournaments.id, t.id)).returning();
  const details: Change[] = [{ label: 'Состояние', before: STATUS[t.status] ?? t.status, after: STATUS.cancelled }, { label: 'Причина', before: null, after: reason }];
  await audit(x, { actor: user, role: await logAs(x, user), action: 'tournament_cancelled', object: { type: 'tournament', id: t.id, label: t.name }, details });
  await notifyParticipants(x, t, 'tournament_cancelled', 'Турнир отменён', `${t.name}: ${reason}`, told);
  return saved;
}

export type PostponeInput = { startsAt: string; endsAt: string | null; reason: unknown };

/** «Перенести»: новые даты, причина. `startsAt` — время начала (ISO), `endsAt` — день окончания. */
export async function postponeTournament(x: Exec, user: User, t: Tournament, input: PostponeInput, told = new Set<string>()): Promise<Tournament> {
  mustBeOpen(t, 'перенести');
  const reason = reasonOf(input.reason);
  const startDay = localDateOf(input.startsAt)!;
  if (input.endsAt && input.endsAt < startDay) throw new CancelError('Окончание — не раньше начала.');
  const was = { start: localDateOf(t.startsAt), end: t.endsAt };
  if (was.start === startDay && (was.end ?? null) === (input.endsAt ?? null)) throw new CancelError('Даты не изменились.');
  const [saved] = await x.update(tournaments).set({ startsAt: input.startsAt, endsAt: input.endsAt }).where(eq(tournaments.id, t.id)).returning();
  const published = await publishFields(x, saved, user, ['starts_at', 'ends_at'], `Перенос: ${reason}`);
  const details: Change[] = [
    { label: 'Начало', before: day(was.start), after: day(startDay) },
    { label: 'Окончание', before: day(was.end), after: day(input.endsAt) },
    { label: 'Причина', before: null, after: reason },
  ].filter((c) => c.before !== c.after);
  if (published) details.push({ label: 'Версия', before: String(published.number - 1), after: String(published.number) });
  await audit(x, { actor: user, role: await logAs(x, user), action: 'tournament_postponed', object: { type: 'tournament', id: t.id, label: t.name }, details });
  const when = [day(startDay), day(input.endsAt)].filter(Boolean).join(' – ');
  await notifyParticipants(x, t, 'tournament_postponed', 'Турнир перенесён', `${t.name}: новые даты ${when}. ${reason}`, told);
  return saved;
}
