/* Сетка как граф встреч ✳ (04.12.2026): общий вид, в котором движок отдаёт сетку на запись в базу
   (`bracket.writeBracketGraph`) — у «за все места» и у сеток «до двух поражений» федерации. Без базы. */

/** Встреча сетки: номер, круг (порядок записи и показа — каждый круг после тех, что его питают), игроки, которые
    стоят в ней с самого начала, куда идут победитель и проигравший (номер встречи и место 1|2) и полоса мест,
    которые ещё можно получить из этой встречи. */
export type GraphMatch = {
  number: number;
  round: number;
  players: [string | null, string | null];
  winnerTo: [number, 1 | 2] | null;
  loserTo: [number, 1 | 2] | null;
  placeLo: number;
  placeHi: number;
};

/** Сыгранная встреча — то, что нужно для итоговых мест. */
export type PlayedMatch = {
  winnerId: string | null;
  player1Id: string | null;
  player2Id: string | null;
  winnerNextId: number | null;
  loserNextId: number | null;
  placeLo: number | null;
  placeHi: number | null;
};

/** Итоговые места по сетке: победитель встречи, откуда дальше не идут, получает `placeLo`, проигравший —
    `placeHi`. Так у «за все места» и у сеток федерации (у 16-2 третьих мест два — оба `placeLo` своих встреч). */
export function finalPlaces(rows: PlayedMatch[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of rows) {
    if (!m.winnerId || m.placeLo === null || m.placeHi === null) continue;
    const loser = m.winnerId === m.player1Id ? m.player2Id : m.player1Id;
    if (m.winnerNextId === null) out.set(m.winnerId, m.placeLo);
    if (m.loserNextId === null && loser) out.set(loser, m.placeHi);
  }
  return out;
}

// ── Сетка по разделам для экранов ✳ (04.12.2026) ─────────────────────

/** Раздел сетки «до двух поражений»: верхняя (за 1–2), нижняя (за 3-е), встречи за места ниже. */
export type Section = 'upper' | 'lower' | 'places';

/** Откуда приходит сторона встречи: победитель или проигравший встречи с этим номером (`pool` — встреча подгруппы,
    а не этого листа ✳ 30.12.2026); `null` — позиция листа. */
export type SectionFrom = { winner: number; pool?: number } | { loser: number; pool?: number } | null;

/** Встреча для экрана: номер федерации, раздел, обе стороны (откуда и кто), счёт, исход, состояние, время,
    полоса мест и места, которые даёт сама встреча. Кого показывать игроком (`P`) — решает вызывающий: кабинету —
    с фото, сайту — ФИО. */
export type SectionMatch<P> = {
  number: number;
  /** Подгруппа ✳ (30.12.2026); `null` — финал или обычная сетка. */
  pool: number | null;
  section: Section;
  a: { from: SectionFrom; player: P | null };
  b: { from: SectionFrom; player: P | null };
  score1: number | null;
  score2: number | null;
  winner: 'a' | 'b' | null;
  status: 'pending' | 'live' | 'done';
  at: string | null;
  table: number | null;
  placeLo: number;
  placeHi: number;
  winnerPlace: number | null;
  loserPlace: number | null;
};

/** Строка матча сетки — то, что нужно для вида по разделам. */
export type SectionRow = PlayedMatch & {
  id: number;
  pool: number | null;
  matchNumber: number;
  winnerNextSlot: number | null;
  loserNextSlot: number | null;
  score1: number | null;
  score2: number | null;
  status: string;
  scheduledAt: string | null;
  tableNumber: number | null;
};

/** Раздел по полосе мест: верхняя может дать 1-е, нижняя — 3-е (сетки федерации), остальное — места ниже. У сетки
    без нижней («до одного поражения», 32-1 ✳ 07.12.2026) встреча за 3–4 — среди мест (`lower = false`). */
export const sectionOf = (placeLo: number | null, lower = true): Section => (placeLo === 1 ? 'upper' : lower && placeLo === 3 ? 'lower' : 'places');

/** Подпись встречи в строках расписания и журнале: раздел, у встреч за места — их полоса. Без нижней сетки
    основная — «Основная сетка». */
export function sectionLabel(m: { pool: number | null; placeLo: number | null; placeHi: number | null }, lower = true): string {
  if (m.pool !== null) return `Подгруппа ${m.pool}`;
  const s = sectionOf(m.placeLo, lower);
  return s === 'upper' ? (lower ? 'Верхняя сетка' : 'Основная сетка') : s === 'lower' ? 'Нижняя сетка' : `Места ${m.placeLo}–${m.placeHi}`;
}

/** Матчи сетки → встречи по разделам, по номеру. `side(id)` — как показать игрока; `shown` — показывать ли игроков
    несыгранной встречи (сайт до отправки расписания — нет). */
export function sectionMatches<P>(rows: SectionRow[], side: (userId: string) => P, o: { at?: (m: SectionRow) => string | null; shown?: (m: SectionRow) => boolean; lower?: boolean; /** Финал ещё не вытянут: откуда придёт сторона, неизвестно. */ finalOpen?: boolean } = {}): SectionMatch<P>[] {
  const from = new Map<string, SectionFrom>();
  const poolOf = new Map(rows.map((m) => [m.id, m.pool]));
  const main = new Set(o.finalOpen ? rows.filter((m) => m.pool === null && m.placeLo === 1).map((m) => m.id) : []);
  for (const f of rows) {
    const away = (to: number) => (f.pool !== null && poolOf.get(to) !== f.pool ? { pool: f.pool } : {});
    const open = (to: number) => f.pool !== null && main.has(to);
    if (f.winnerNextId !== null && !open(f.winnerNextId)) from.set(`${f.winnerNextId}:${f.winnerNextSlot}`, { winner: f.matchNumber, ...away(f.winnerNextId) });
    if (f.loserNextId !== null && !open(f.loserNextId)) from.set(`${f.loserNextId}:${f.loserNextSlot}`, { loser: f.matchNumber, ...away(f.loserNextId) });
  }
  // В подгруппе места ещё впереди, и по полосе мест раздел не узнать: нижняя — та, куда хоть раз пришёл проигравший.
  const at = new Map(rows.map((m) => [`${m.pool}:${m.matchNumber}`, m]));
  const fell = (m: SectionRow): boolean => [1, 2].some((slot) => {
    const f = from.get(`${m.id}:${slot}`);
    return !!f && ('loser' in f || fell(at.get(`${m.pool}:${f.winner}`)!));
  });
  return [...rows].sort((p, q) => (p.pool ?? 0) - (q.pool ?? 0) || p.matchNumber - q.matchNumber).map((m) => {
    const done = m.status === 'finished';
    const show = o.shown ? o.shown(m) : true;
    const who = (id: string | null) => (id && show ? side(id) : null);
    return {
      number: m.matchNumber,
      pool: m.pool,
      section: m.pool !== null ? (fell(m) ? 'lower' : 'upper') : sectionOf(m.placeLo, o.lower ?? true),
      a: { from: from.get(`${m.id}:1`) ?? null, player: who(m.player1Id) },
      b: { from: from.get(`${m.id}:2`) ?? null, player: who(m.player2Id) },
      score1: done || m.score1 !== null ? m.score1 : null,
      score2: done || m.score2 !== null ? m.score2 : null,
      winner: !m.winnerId ? null : m.winnerId === m.player1Id ? 'a' : m.winnerId === m.player2Id ? 'b' : null,
      status: done ? 'done' : m.status === 'in_progress' && m.score1 !== null ? 'live' : 'pending',
      at: o.at ? o.at(m) : m.scheduledAt,
      table: m.tableNumber,
      placeLo: m.placeLo ?? 0,
      placeHi: m.placeHi ?? 0,
      winnerPlace: m.winnerNextId === null ? m.placeLo : null,
      loserPlace: m.loserNextId === null ? m.placeHi : null,
    };
  });
}
