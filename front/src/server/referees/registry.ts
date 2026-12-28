import 'server-only';

import { notDemo } from '@/server/auth/demo';
import { and, count, desc, eq, inArray, sql, or } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { refereeDocument as docs, tournamentsTournament as tournaments, usersRole, usersUser } from '../db/schema';
import { fileUrl } from '../files/storage';
import { isoPy } from '../http/drf';
import { REFEREE_POSITIONS } from '../tournaments/roles';
import { categoryOf } from './catalog';

/* Реестр судей ✳ (30.11.2026; REFEREES.md «Реестр», flows/05 Э5.5, Э5.12). Строка реестра собирается из
   того, что в системе уже есть, руками её никто не ведёт (TZ.md §7.2):
   - кто судья — роль «Судья» на всю систему; регион учёта — поле `region` этой роли (его спрашивает
     регистрация судьи, ACCESS.md «Регистрация»);
   - категория — из последнего принятого удостоверения (`referee_document`), там же «чем подтверждена»;
   - «отсудил турниров» — наряд: должности судейской бригады в турнирах (главный судья, заместитель,
     секретарь, судья) у неотменённых турниров. Врач соревнований — не судейская должность. Что считать
     «отсудил» — открытый вопрос QUESTIONS 17.4; взято то, что там предложено к подтверждению: наряд, а не
     всякое участие. Тот же счёт стоит в показателях карточки судьи (`countsAsJudged`). */

/** Идёт ли должность в турнире в «отсудил турниров»: судейская должность у неотменённого турнира. */
export const countsAsJudged = (position: string, tournamentStatus: string) =>
  REFEREE_POSITIONS.includes(position) && tournamentStatus !== 'cancelled';

export type RegistryRow = {
  id: string;
  name: string;
  avatar: string | null;
  region: string;
  /** С какого дня в реестре — когда выдана роль «Судья». */
  since: string | null;
  category: { id: string; label: string; points: number; since: string | null; documentId: string; documentTitle: string } | null;
  tournaments: number;
  last: { id: string; name: string; startsAt: string | null } | null;
  /** Поданных документов без решения. */
  pending: number;
};

/** Строки реестра; `only` — по этим людям (карточка судьи). Порядок — по имени. Проверочных учёток в общем списке нет; `self` — чей это
 *  просмотр: себя она видит. */
export async function registry(x: Exec, only?: string[], self?: string): Promise<RegistryRow[]> {
  if (only && !only.length) return [];
  const roleRows = await x.select({ u: usersUser, region: usersRole.region, createdAt: usersRole.createdAt })
    .from(usersRole).innerJoin(usersUser, eq(usersUser.id, usersRole.userId))
    .where(and(eq(usersRole.kind, 'referee'), eq(usersRole.scope, 'system'), only ? inArray(usersRole.userId, only) : self ? or(notDemo(usersRole.userId), eq(usersRole.userId, self)) : notDemo(usersRole.userId)))
    .orderBy(usersUser.name, usersRole.createdAt);
  const people = new Map<string, RegistryRow>();
  for (const { u, region, createdAt } of roleRows) {
    const known = people.get(u.id);
    if (known) {
      if (!known.region && region) known.region = region;
      continue;
    }
    people.set(u.id, {
      id: u.id, name: u.name, avatar: fileUrl(u.avatar), region, since: isoPy(createdAt),
      category: null, tournaments: 0, last: null, pending: 0,
    });
  }
  const ids = [...people.keys()];
  if (!ids.length) return [];

  // Категория — последнее принятое удостоверение.
  const accepted = await x.select().from(docs)
    .where(and(inArray(docs.userId, ids), eq(docs.kind, 'category'), eq(docs.status, 'accepted')))
    .orderBy(desc(docs.decidedAt));
  for (const d of accepted) {
    const row = people.get(d.userId)!;
    const c = categoryOf(d.category);
    if (row.category || !c) continue;
    row.category = { id: c.id, label: c.label, points: c.points, since: isoPy(d.decidedAt), documentId: d.id, documentTitle: d.title };
  }

  const pending = await x.select({ userId: docs.userId, n: count() }).from(docs)
    .where(and(inArray(docs.userId, ids), eq(docs.status, 'submitted'))).groupBy(docs.userId);
  for (const p of pending) people.get(p.userId)!.pending = p.n;

  const judged = await x.select({ userId: usersRole.userId, kind: usersRole.kind, t: tournaments }).from(usersRole)
    .innerJoin(tournaments, eq(tournaments.id, usersRole.scopeId))
    .where(and(inArray(usersRole.userId, ids), eq(usersRole.scope, 'tournament'), inArray(usersRole.kind, REFEREE_POSITIONS)))
    .orderBy(sql`${tournaments.startsAt} desc nulls last`);
  const seen = new Set<string>();
  for (const { userId, kind, t } of judged) {
    if (!countsAsJudged(kind, t.status) || seen.has(userId + t.id)) continue;
    seen.add(userId + t.id);
    const row = people.get(userId)!;
    row.tournaments += 1;
    row.last ??= { id: t.id, name: t.name, startsAt: isoPy(t.startsAt) };
  }
  return [...people.values()];
}

