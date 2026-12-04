import { readFileSync } from 'node:fs';
import path from 'node:path';

import { asc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsMatch as matches } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { RATING_TABLES, tournament } from '../testing/rating';
import { generateAllPlacesBracket } from './bracket';
import { planGraph, type PlanMatch } from './doubleElimPlan';

/* Сетка «за все места» движка против листа федерации «32-1» ✳ (04.12.2026). Лист «32-1» (до одного поражения с
   розыгрышем мест, docs/refs/setki-minus2-8-48-2026-12-04.xlsx → fixtures/net-32-1.json) — не то, что строит
   `generateAllPlacesBracket` (лестница RTTF, сверена с прежним Python). Поведение движка не меняли; эта проверка
   фиксирует разницу, чтобы её не забыли: ENGINE.md «Двойное выбывание» → «32-1 и сетка „за все места“». Станет
   красной — значит, сетку «за все места» переделали, и разбор надо обновить. */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable']);

const sheet: PlanMatch[] = JSON.parse(readFileSync(path.join(__dirname, 'fixtures', 'net-32-1.json'), 'utf8')).matches;

async function ladder() {
  const owner = await makeUser({ name: 'Главный судья' });
  const t = await tournament(owner.id, { name: 'Первенство', status: 'open' });
  const players: string[] = [];
  for (let i = 0; i < 32; i++) players.push((await makeUser({ name: `Посев ${i + 1}` })).id);
  await generateAllPlacesBracket(db(), t, players);
  const all = await db().select().from(matches).where(eq(matches.tournamentId, t.id)).orderBy(asc(matches.matchNumber));
  return { all, players };
}

describe('all-places ladder vs the federation 32-1 sheet', () => {
  it('both decide 1–2 in the final of the main bracket and 3–4 in one match', async () => {
    const { all } = await ladder();
    const terminal = all.filter((m) => m.winnerNextId === null && m.loserNextId === null);
    expect(terminal.map((m) => [m.placeLo, m.placeHi]).filter(([lo]) => lo! <= 3)).toEqual([[1, 2], [3, 4]]);
    expect(sheet.filter((m) => m.winnerPlace !== null && m.winnerPlace <= 3).map((m) => [m.n, m.winnerPlace, m.loserPlace])).toEqual([[31, 1, 2], [32, 3, 4]]);
  }, 60_000);

  it('differs: 98 matches instead of 80, and a first-round loser can still finish 3rd instead of 17th at best', async () => {
    const { all } = await ladder();
    expect([all.length, sheet.length]).toEqual([98, 80]);
    const first = all.find((m) => m.matchNumber === 1)!;
    const ladderNext = all.find((m) => m.id === first.loserNextId)!;
    const sheetNext = planGraph(sheet, () => null).find((g) => g.number === sheet.find((m) => 'loser' in m.a && m.a.loser === 1)!.n)!;
    expect([ladderNext.placeLo, sheetNext.placeLo]).toEqual([3, 17]);
  }, 60_000);

  it('differs: the ladder seeds 1 against 32, the sheet pairs positions 1 and 2', async () => {
    const { all, players } = await ladder();
    const first = all.find((m) => m.matchNumber === 1)!;
    expect([first.player1Id, first.player2Id]).toEqual([players[0], players[31]]);
    expect([sheet[0].a, sheet[0].b]).toEqual([{ seed: 1 }, { seed: 2 }]);
  }, 60_000);
});
