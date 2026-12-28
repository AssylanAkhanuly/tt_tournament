import 'server-only';

import { and, eq, inArray, isNotNull, ne } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { refereeDocument as docs, tournamentsTournament as tournaments, usersRole } from '../db/schema';
import { isoPy } from '../http/drf';
import { REFEREE_POSITIONS } from '../tournaments/roles';
import { penaltiesFor } from '../attestation/service';
import { kindOf, type KindId } from './catalog';
import { rankReferees, refereeRating, type RatingInput, type RatingLine } from './rating';
import { registry, type RegistryRow } from './registry';

/* Данные рейтинга судей из базы ✳ (07.12.2026; REFEREES.md «Рейтинг судей»). Карточку никто не заполняет руками
   (TZ §7.2): наряд — судейская должность в **завершённом** турнире (протокол закрыт, сутки правки прошли — тогда
   турнир получает `finished_at`, ENGINE.md «Итоговый протокол»; без неё — в год по окончанию, затем по началу); категория — из реестра (последнее принятое
   удостоверение); S3 и S4 — принятые документы с баллами, которые поставила комиссия, в год по дате мероприятия
   (нет даты — по дню решения). Хранить нечего: рейтинг считается при чтении и всегда живой. */

/** Порядок должностей одного человека в одном турнире: балл даёт старшая (две должности — один наряд). */
const SENIORITY = ['chief_referee', 'deputy_chief_referee', 'chief_secretary', 'referee'];

export async function ratingInputs(x: Exec, only?: string[], self?: string): Promise<{ row: RegistryRow; input: RatingInput }[]> {
  const rows = await registry(x, only, self);
  const ids = rows.map((r) => r.id);
  if (!ids.length) return [];

  const roles = await x.select({ userId: usersRole.userId, kind: usersRole.kind, t: tournaments }).from(usersRole)
    .innerJoin(tournaments, eq(tournaments.id, usersRole.scopeId))
    .where(and(
      inArray(usersRole.userId, ids), eq(usersRole.scope, 'tournament'), inArray(usersRole.kind, REFEREE_POSITIONS),
      eq(tournaments.status, 'finished'),
    ));
  const best = new Map<string, (typeof roles)[number]>();
  for (const r of roles) {
    const key = r.userId + ':' + r.t.id;
    const known = best.get(key);
    if (!known || SENIORITY.indexOf(r.kind) < SENIORITY.indexOf(known.kind)) best.set(key, r);
  }

  const accepted = await x.select().from(docs)
    .where(and(inArray(docs.userId, ids), eq(docs.status, 'accepted'), ne(docs.kind, 'category'), isNotNull(docs.points)));

  return rows.map((row) => ({
    row,
    input: {
      region: row.region,
      category: row.category ? { label: row.category.label, points: row.category.points, since: row.category.since } : null,
      assignments: [...best.values()].filter((r) => r.userId === row.id).flatMap(({ kind, t }) => {
        // В год — по дню завершения; у завершённых без него (засев, ранние пути) — по окончанию, затем по началу.
        const when = isoPy(t.finishedAt) ?? t.endsAt ?? isoPy(t.startsAt);
        return when ? [{ tournamentId: t.id, name: t.name, level: t.level, region: t.region, position: kind, finishedAt: when }] : [];
      }),
      documents: accepted.filter((d) => d.userId === row.id).map((d) => ({
        documentId: d.id,
        component: kindOf(d.kind as KindId).component as 'S3' | 'S4',
        title: d.title,
        points: Number(d.points),
        date: d.eventDate ?? isoPy(d.decidedAt)!,
      })),
    },
  }));
}

export type RatingRow = {
  id: string; name: string; avatar: string | null; region: string; category: string | null;
  s1: number; s2: number; s3: number; s4: number; total: number; counted: boolean; place: number | null;
  /** Поданных документов без решения — видит только комиссия (ручка убирает поле для остальных). */
  pending: number;
};

/** Рейтинг-лист судей за год: все судьи реестра, в зачёте — с местом. Вместе с журналом каждого — карточке. */
export async function ratingList(x: Exec, year: number, self?: string): Promise<(RatingRow & { lines: RatingLine[] })[]> {
  const all = await ratingInputs(x, undefined, self);
  // Штрафы аттестации за год — в S3 (Таблица 3 Положения; `attestation/rules.ts`) ✳ 08.12.2026.
  const fines = await penaltiesFor(x, all.map((a) => a.row.id), year);
  for (const a of all) a.input.extra = (fines.get(a.row.id) ?? []).map((f) => ({ component: 'S3' as const, title: f.title, basis: 'Аттестация', points: f.points, date: f.date }));
  return rankReferees(all.map(({ row, input }) => {
    const r = refereeRating(input, year);
    return {
      id: row.id, name: row.name, avatar: row.avatar, region: row.region, category: row.category?.label ?? null,
      s1: r.s1, s2: r.s2, s3: r.s3, s4: r.s4, total: r.total, counted: r.counted, pending: row.pending, lines: r.lines,
    };
  }));
}
