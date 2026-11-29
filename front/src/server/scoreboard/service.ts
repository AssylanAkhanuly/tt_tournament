import 'server-only';

import { asc, eq } from 'drizzle-orm';

import { db, type Db } from '../db/client';
import { scoreboardScoreboard as boards } from '../db/schema';
import { isoDateTime } from '../http/drf';
import type { BoardInput } from './validate';

/* Табло трансляции ✳ (29.11.2026, перенос с back/scoreboard — MIGRATION.md). Строка на стол: пульт
   оператора пишет, оверлей OBS читает. Поведение то же, что у Django: доска заводится при первом
   обращении, запись идёт с версией `rev` (чужая запись между — 409 с текущим счётом), ETag по версии. */

export type BoardRow = typeof boards.$inferSelect;

/** Значения новой доски. У Django они жили в Python (`default=` модели), в базе умолчаний нет. */
const fresh = (key: string): typeof boards.$inferInsert => ({
  key,
  title: '',
  tournamentId: null,
  tableNumber: null,
  rev: 0,
  mode: 'single',
  firstServer: '',
  matchLabel: 'MT',
  roundLabel: 'R 16',
  bestOf: 5,
  statusLang: 'en',
  statusOverride: null,
  visible: true,
  leftName: '', leftName2: '', leftCountry: '', leftGames: 0, leftPoints: 0, leftTimeout: false, leftCard: '',
  rightName: '', rightName2: '', rightCountry: '', rightGames: 0, rightPoints: 0, rightTimeout: false, rightCard: '',
  teamLeft: 0, teamRight: 0, teamLeftName: '', teamRightName: '',
  updatedAt: new Date().toISOString(),
});

/** Адрес доски — slug, как `<slug:key>` в urls.py; длиннее столбца — такой доски быть не может. */
export const validKey = (key: string) => /^[-a-zA-Z0-9_]{1,40}$/.test(key);

export const etagFor = (row: Pick<BoardRow, 'key' | 'rev'>) => `W/"${row.key}-${row.rev}"`;

/** Форма доски в ответе — та же, что у `ScoreboardSerializer.to_representation`. */
export function wire(b: BoardRow) {
  return {
    key: b.key,
    title: b.title,
    rev: b.rev,
    mode: b.mode,
    first_server: b.firstServer,
    match_label: b.matchLabel,
    round_label: b.roundLabel,
    best_of: b.bestOf,
    status_lang: b.statusLang,
    status_override: b.statusOverride,
    visible: b.visible,
    left: { name: b.leftName, name2: b.leftName2, country: b.leftCountry, games: b.leftGames, points: b.leftPoints, timeout: b.leftTimeout, card: b.leftCard },
    right: { name: b.rightName, name2: b.rightName2, country: b.rightCountry, games: b.rightGames, points: b.rightPoints, timeout: b.rightTimeout, card: b.rightCard },
    team: { left: b.teamLeft, right: b.teamRight, left_name: b.teamLeftName, right_name: b.teamRightName },
  };
}

async function ensure(d: Db, key: string) {
  await d.insert(boards).values(fresh(key)).onConflictDoNothing({ target: boards.key });
}

export async function getBoard(key: string): Promise<BoardRow> {
  const d = db();
  const [row] = await d.select().from(boards).where(eq(boards.key, key));
  if (row) return row;
  await ensure(d, key);
  const [created] = await d.select().from(boards).where(eq(boards.key, key));
  return created;
}

/** Только версия — дёшево; полную строку поток читает, лишь когда версия сдвинулась. */
export async function boardRev(key: string): Promise<number | null> {
  const [row] = await db().select({ rev: boards.rev }).from(boards).where(eq(boards.key, key));
  return row ? row.rev : null;
}

export type WriteResult = { kind: 'ok'; row: BoardRow } | { kind: 'conflict'; row: BoardRow };

/** Запись пульта. Блокируется одна строка — соседние столы пишут параллельно. */
export async function writeBoard(key: string, rev: unknown, input: () => BoardInput | null): Promise<WriteResult | { kind: 'invalid' }> {
  const d = db();
  await ensure(d, key);
  return d.transaction(async (tx) => {
    const [row] = await tx.select().from(boards).where(eq(boards.key, key)).for('update');
    // Пульт присылает версию, с которой начал; не совпала — кто-то записал между, отдаём его счёт.
    if (rev !== row.rev) return { kind: 'conflict' as const, row };
    const v = input();
    if (!v) return { kind: 'invalid' as const };
    const [saved] = await tx
      .update(boards)
      .set({
        mode: v.mode,
        matchLabel: v.match_label,
        roundLabel: v.round_label,
        bestOf: v.best_of,
        statusLang: v.status_lang,
        statusOverride: v.status_override,
        visible: v.visible,
        firstServer: v.first_server,
        leftName: v.left.name, leftName2: v.left.name2, leftTimeout: v.left.timeout, leftCard: v.left.card,
        leftCountry: v.left.country.toUpperCase(), leftGames: v.left.games, leftPoints: v.left.points,
        rightName: v.right.name, rightName2: v.right.name2, rightTimeout: v.right.timeout, rightCard: v.right.card,
        rightCountry: v.right.country.toUpperCase(), rightGames: v.right.games, rightPoints: v.right.points,
        teamLeft: v.team.left, teamRight: v.team.right, teamLeftName: v.team.left_name, teamRightName: v.team.right_name,
        rev: row.rev + 1,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(boards.id, row.id))
      .returning();
    return { kind: 'ok' as const, row: saved };
  });
}

/** Доски для выбора на пульте; `tournament` — только доски этого турнира. */
export async function listBoards(tournament: string | null) {
  const d = db();
  const uuid = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
  if (tournament && !uuid.test(tournament)) return [];
  const rows = await d
    .select()
    .from(boards)
    .where(tournament ? eq(boards.tournamentId, tournament) : undefined)
    .orderBy(asc(boards.key));
  return rows.map((b) => ({
    key: b.key,
    title: b.title,
    tournament: b.tournamentId,
    table_number: b.tableNumber,
    rev: b.rev,
    updated_at: isoDateTime(b.updatedAt),
  }));
}
