import 'server-only';

import { and, count, desc, eq, inArray } from 'drizzle-orm';

import { db } from '../db/client';
import { notificationsNotification as notes } from '../db/schema';
import { withLogin } from '../auth/session';
import { isoDateTime, json, readData } from '../http/drf';

/* Уведомления ✳ (29.11.2026, перенос back/notifications — MIGRATION.md). */

const wire = (n: typeof notes.$inferSelect) => ({
  id: n.id,
  type: n.type,
  title: n.title,
  body: n.body,
  tournament: n.tournamentId,
  match_kind: n.matchKind,
  match_id: n.matchId,
  table_number: n.tableNumber,
  is_read: n.isRead,
  created_at: isoDateTime(n.createdAt),
});

/** GET /api/notifications/?unread=1 — свои уведомления (50 последних) и число непрочитанных. */
export const listRoute = withLogin(async (request, _ctx, user) => {
  const unreadOnly = ['1', 'true'].includes(new URL(request.url).searchParams.get('unread') ?? '');
  const [{ n }] = await db().select({ n: count() }).from(notes).where(and(eq(notes.userId, user.id), eq(notes.isRead, false)));
  const rows = await db().select().from(notes)
    .where(and(eq(notes.userId, user.id), unreadOnly ? eq(notes.isRead, false) : undefined))
    .orderBy(desc(notes.createdAt)).limit(50);
  return json({ notifications: rows.map(wire), unread_count: n });
});

/** POST /api/notifications/read/ {ids} | {all: true} — отметить прочитанными. */
export const readRoute = withLogin(async (request, _ctx, user) => {
  const data = await readData(request);
  const ids = Array.isArray(data.ids) ? data.ids.map(Number).filter(Number.isInteger) : [];
  if (!data.all && !ids.length) return json({ marked: 0 });
  const rows = await db().update(notes).set({ isRead: true })
    .where(and(eq(notes.userId, user.id), eq(notes.isRead, false), data.all ? undefined : inArray(notes.id, ids)))
    .returning({ id: notes.id });
  return json({ marked: rows.length });
});
