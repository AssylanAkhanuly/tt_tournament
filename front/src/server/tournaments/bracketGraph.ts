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
