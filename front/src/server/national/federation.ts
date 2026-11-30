import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, desc, eq, gte, inArray, lt } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { localToday, nowMicro } from '../http/drf';
import { actions, events, isFederation, NationalError, reachedFederationWhere, reportAthletes, reports, type Report, type Viewer } from './services';

/* Рапорты в федерации ✳ (30.11.2026, NATIONAL.md «Рапорт в федерацию»). Пункт 4 дополнений федерации:
   согласованный главным тренером рапорт «автоматически направляется в адрес Федерации для дальнейшей
   работы»; совещание 04.11.2026: главный тренер «по полученным рапортам составляет рапорт на имя федерации».
   Что федерация делает с рапортом дальше, документы не говорят — **наше** (подлежит утверждению):
   - федерация **принимает** рапорт (состояние `received`) или **возвращает** его автору на доработку
     с обязательным комментарием — тем же путём, что возврат главного тренера: автор дорабатывает, рапорт
     снова идёт к главному тренеру, после согласования — снова в федерацию;
   - **сводный рапорт** не пишет никто руками (раздел рапортов у штаба снят 22.11.2026 решением владельца
     продукта, а флоу Э11.4 требует, чтобы «отправлять отдельно никто не должен»): его собирает сервер по
     мероприятию календаря подготовки из всех рапортов, ушедших в федерацию, — поимённый состав по группам. */

function requireFederation(v: Viewer) {
  if (!isFederation(v)) throw new NationalError('Рапорты в федерации — администратору федерации.', 403);
}

/** Список федерации — дошедшие до неё рапорты, свежие изменения первыми. */
export async function federationReports(x: Exec, v: Viewer) {
  requireFederation(v);
  return x.select().from(reports).where(reachedFederationWhere(x)).orderBy(desc(reports.updatedAt), desc(reports.id));
}

export const FEDERATION_DECISIONS = ['receive', 'return'] as const;
export type FederationDecision = (typeof FEDERATION_DECISIONS)[number];

/** Принять рапорт или вернуть автору с комментарием. Решают только по рапорту, который ждёт федерацию. */
export async function decideAsFederation(x: Exec, r: Report, decision: unknown, commentIn: unknown, v: Viewer) {
  requireFederation(v);
  if (!FEDERATION_DECISIONS.includes(decision as FederationDecision)) throw new NationalError('Неизвестное решение.');
  if (r.status !== 'approved') throw new NationalError('Рапорт не ждёт решения федерации.');
  const comment = (commentIn === null || commentIn === undefined ? '' : String(commentIn)).trim();
  if (decision === 'return' && !comment) throw new NationalError('Вернуть рапорт можно только с комментарием — иначе автор не знает, что править.');
  const [status, action] = decision === 'receive' ? ['received', 'received'] : ['returned', 'fed_returned'];
  await x.update(reports).set({ status, updatedAt: nowMicro() }).where(eq(reports.id, r.id));
  await x.insert(actions).values({ id: randomUUID(), reportId: r.id, action, byId: v.user.id, comment, at: nowMicro() });
}

/** Рапорт сейчас в федерации — ушёл в неё (ждёт приёма) или принят. */
export const IN_FEDERATION = ['approved', 'received'];

export type SummaryPeriod = 'upcoming' | 'past' | 'all';

/** Сводный рапорт: мероприятия календаря подготовки с рапортами, которые сейчас в федерации.
 *  Предстоящие — не закончились к сегодняшнему дню; прошедшие — закончились. */
export async function federationSummary(x: Exec, v: Viewer, period: SummaryPeriod, today = localToday()) {
  requireFederation(v);
  const when = period === 'upcoming' ? gte(events.endsOn, today) : period === 'past' ? lt(events.endsOn, today) : undefined;
  const rows = await x.select({ r: reports, e: events }).from(reports).innerJoin(events, eq(events.id, reports.eventId))
    .where(and(inArray(reports.status, IN_FEDERATION), when))
    .orderBy(period === 'past' ? desc(events.startsOn) : asc(events.startsOn), asc(events.id), asc(reports.ageGroup), asc(reports.createdAt), asc(reports.id));
  const ids = rows.map((row) => row.r.id);
  const people = ids.length
    ? await x.select({ reportId: reportAthletes.travelreportId, userId: reportAthletes.userId }).from(reportAthletes)
      .where(inArray(reportAthletes.travelreportId, ids)).orderBy(asc(reportAthletes.id))
    : [];
  const byReport = new Map<string, string[]>();
  for (const p of people) byReport.set(p.reportId, [...(byReport.get(p.reportId) ?? []), p.userId]);

  const out = new Map<string, { event: typeof events.$inferSelect; reports: Report[]; athletes: { userId: string; reportId: string }[] }>();
  for (const { r, e } of rows) {
    const entry = out.get(e.id) ?? { event: e, reports: [], athletes: [] };
    entry.reports.push(r);
    // Один спортсмен в двух рапортах на одно мероприятие — в сводном рапорте один раз, по первому рапорту.
    for (const userId of byReport.get(r.id) ?? []) if (!entry.athletes.some((a) => a.userId === userId)) entry.athletes.push({ userId, reportId: r.id });
    out.set(e.id, entry);
  }
  return [...out.values()];
}
