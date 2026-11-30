import 'server-only';

import { db } from '../db/client';
import { json, isUuid } from '../http/drf';
import { adminOnly } from '../users/admin';
import { listAudit, type Period } from './log';

/* Ручка журнала действий ✳ (30.11.2026, flows/01 Э1.7). Читает только администратор федерации — экран
   есть только у него. Правки и удаления нет ни у кого: ручек на это нет, и база их не даст. */

const PERIODS = new Set(['7', '30', 'season']);

/** GET /api/audit/?category=&period=7|30|season&person=<uuid>&q=&page=&page_size= — новые сверху. */
export const auditListRoute = adminOnly(async (request) => {
  const p = new URL(request.url).searchParams;
  const period = p.get('period') ?? '';
  const person = p.get('person') ?? '';
  return json(await listAudit(db(), {
    category: p.get('category') ?? undefined,
    period: PERIODS.has(period) ? (period as Period) : undefined,
    person: isUuid(person) ? person : undefined,
    q: p.get('q') ?? undefined,
    page: Math.max(Number(p.get('page')) || 1, 1),
    pageSize: Math.min(Math.max(Number(p.get('page_size')) || 50, 1), 200),
  }));
});
