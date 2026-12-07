import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { siteAlbum, siteTournamentCategory, siteVideo, tournamentsMatch, tournamentsTournament } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { RATING_TABLES } from '../testing/rating';
import * as core from '../tournaments/core';
import { competition, roundLabel } from './competition';
import { tournamentsTournamentparticipant } from '../db/schema';
import { freshParticipant } from '../tournaments/model';
import { advanceWinnerAndLoser, saveMatch } from '../tournaments/bracket';
import { generateSheetBracket } from '../tournaments/doubleElim';
import { asc } from 'drizzle-orm';

/* Страница соревнования для гостя ✳ (30.11.2026, competition.ts; SITE.md). */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable', 'clubs_club', 'clubs_clubtable', 'tournaments_tournamenttemplate', 'site_album', 'site_video', 'site_tournament_category']);

async function world() {
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const created = await callJson(core.createRoute, { user: chair.id, body: { name: 'Кубок черновик', starts_at: '2026-12-15T07:00:00Z', format: 'single_elimination' } });
  const pk = created.data.id as string;
  return { chair, pk, publish: () => callJson(core.publishRoute, { user: chair.id, method: 'POST', body: {}, params: { pk } }) };
}

describe('roundLabel', () => {
  it('names the last rounds by their place', () => {
    expect(roundLabel(3, 3, false)).toBe('Финал');
    expect(roundLabel(2, 3, false)).toBe('Полуфинал');
    expect(roundLabel(1, 3, false)).toBe('1/4 финала');
    expect(roundLabel(1, 3, true)).toBe('Утешительный');
    expect(roundLabel(1, 1, false, false)).toBe('');
    expect(roundLabel(2, 3, false, false)).toBe('Круг 2');
  });
});

describe('competition page', () => {
  it('a draft has no public page; after publishing the guest sees the published details, not later edits', async () => {
    const w = await world();
    expect(await competition(db(), w.pk)).toBeNull();
    await w.publish();
    await callJson(core.updateRoute, { user: w.chair.id, method: 'PATCH', body: { name: 'Новое название' }, params: { pk: w.pk } });
    const page = await competition(db(), w.pk);
    expect(page).toMatchObject({ name: 'Кубок черновик', startsOn: '2026-12-15', version: 1, status: 'open', cancelReason: null });
    expect(await competition(db(), 'not-a-uuid')).toBeNull();
  });

  it('lists participants and finished matches; unfinished ones only when the schedule is sent', async () => {
    const w = await world();
    // Плакат олимпийской с подписями кругов — у плей-офф после групп; «до одного поражения» с 07.12.2026 — лист 32-1.
    await db().update(tournamentsTournament).set({ format: 'group_playoff' }).where(eq(tournamentsTournament.id, w.pk));
    await w.publish();
    const a = await makeUser({ name: 'Иванов Иван Иванович' });
    const b = await makeUser({ name: 'Петров Пётр' });
    for (const u of [a, b]) await db().insert(tournamentsTournamentparticipant).values(freshParticipant({ tournamentId: w.pk, userId: u.id }));
    const base = { tournamentId: w.pk, player1Id: a.id, player2Id: b.id, isConsolation: false, isWalkover: false };
    await db().insert(tournamentsMatch).values([
      { ...base, roundNumber: 1, matchNumber: 1, status: 'finished', score1: 3, score2: 1, winnerId: a.id },
      { ...base, roundNumber: 2, matchNumber: 1, status: 'pending', score1: null, score2: null, winnerId: null },
    ]);
    let page = (await competition(db(), w.pk))!;
    expect(page.participants.map((p) => p.name)).toEqual(['ИВАНОВ Иван Иванович', 'ПЕТРОВ Пётр']);
    expect(page.matches).toHaveLength(1);
    expect(page.matches[0]).toMatchObject({ label: 'Полуфинал', player1: 'ИВАНОВ Иван Иванович', score1: 3, score2: 1, winner: 1, finished: true });
    await db().update(tournamentsTournament).set({ scheduleStatus: 'final' }).where(eq(tournamentsTournament.id, w.pk));
    page = (await competition(db(), w.pk))!;
    expect(page.matches.map((m) => [m.label, m.finished])).toEqual([['Полуфинал', true], ['Финал', false]]);
  });
});

describe('competition page: results, bracket, photos, streams ✳ 03.12.2026', () => {
  it('a finished bracket gives final places and the poster bracket; unpublished albums and videos are hidden', async () => {
    const w = await world();
    await db().update(tournamentsTournament).set({ format: 'group_playoff' }).where(eq(tournamentsTournament.id, w.pk));
    await w.publish();
    const [a, b, c, d] = await Promise.all(['Алиев Али', 'Борисов Борис', 'Валиев Вали', 'Глебов Глеб'].map((name) => makeUser({ name })));
    for (const u of [a, b, c, d]) await db().insert(tournamentsTournamentparticipant).values(freshParticipant({ tournamentId: w.pk, userId: u.id }));
    const base = { tournamentId: w.pk, isConsolation: false, isWalkover: false, status: 'finished' };
    await db().insert(tournamentsMatch).values([
      { ...base, roundNumber: 1, matchNumber: 1, player1Id: a.id, player2Id: b.id, score1: 3, score2: 0, winnerId: a.id },
      { ...base, roundNumber: 1, matchNumber: 2, player1Id: c.id, player2Id: d.id, score1: 1, score2: 3, winnerId: d.id },
      { ...base, roundNumber: 2, matchNumber: 1, player1Id: a.id, player2Id: d.id, score1: 3, score2: 2, winnerId: a.id },
    ]);
    let page = (await competition(db(), w.pk))!;
    // Пока турнир не завершён — мест нет, сетка есть.
    expect(page.placings).toEqual([]);
    expect(page.bracket.map((m) => [m.round, m.slot, m.a?.name, m.b?.name, m.winner, m.status])).toEqual([
      [0, 0, 'АЛИЕВ Али', 'БОРИСОВ Борис', 'a', 'done'],
      [0, 1, 'ВАЛИЕВ Вали', 'ГЛЕБОВ Глеб', 'b', 'done'],
      [1, 0, 'АЛИЕВ Али', 'ГЛЕБОВ Глеб', 'a', 'done'],
    ]);
    await db().update(tournamentsTournament).set({ status: 'finished' }).where(eq(tournamentsTournament.id, w.pk));
    page = (await competition(db(), w.pk))!;
    expect(page.placings.map((p) => [p.place, p.name])).toEqual([[1, 'АЛИЕВ Али'], [2, 'ГЛЕБОВ Глеб'], [3, 'БОРИСОВ Борис'], [3, 'ВАЛИЕВ Вали']]);
    expect(page.siteCategory).toBe('cup');

    const album = { title: 'Фото финала', eventOn: '2026-12-15', tournamentId: w.pk, cover: 'gallery/finals.jpg' };
    await db().insert(siteAlbum).values([
      { id: randomUUID(), slug: 'finals', isPublished: true, ...album },
      { id: randomUUID(), slug: 'hidden', isPublished: false, ...album, title: 'Скрытый' },
    ]);
    await db().insert(siteVideo).values([
      { id: randomUUID(), title: 'Финал', youtubeId: 'dQw4w9WgXcQ', publishedOn: '2026-12-15', tournamentId: w.pk, isPublished: true },
      { id: randomUUID(), title: 'Скрытое', youtubeId: 'xxxxxxxxxxx', publishedOn: '2026-12-15', tournamentId: w.pk, isPublished: false },
    ]);
    await db().insert(siteTournamentCategory).values({ tournamentId: w.pk, category: 'top12' });
    page = (await competition(db(), w.pk))!;
    expect(page.albums).toEqual([{ slug: 'finals', title: 'Фото финала', cover: '/media/gallery/finals.jpg', eventOn: '2026-12-15' }]);
    expect(page.videos.map((v) => [v.title, v.youtubeId])).toEqual([['Финал', 'dQw4w9WgXcQ']]);
    expect(page.siteCategory).toBe('top12');
  });

  it('matches entered as a list give no invented places; places of the final protocol are shown as recorded', async () => {
    const w = await world();
    await w.publish();
    const [a, b, c, d] = await Promise.all(['Алиев Али', 'Борисов Борис', 'Валиев Вали', 'Глебов Глеб'].map((name) => makeUser({ name })));
    for (const u of [a, b, c, d]) await db().insert(tournamentsTournamentparticipant).values(freshParticipant({ tournamentId: w.pk, userId: u.id }));
    const base = { tournamentId: w.pk, isConsolation: false, isWalkover: false, status: 'finished', roundNumber: 1 };
    await db().insert(tournamentsMatch).values([
      { ...base, matchNumber: 1, player1Id: a.id, player2Id: b.id, score1: 3, score2: 0, winnerId: a.id },
      { ...base, matchNumber: 2, player1Id: c.id, player2Id: d.id, score1: 1, score2: 3, winnerId: d.id },
    ]);
    await db().update(tournamentsTournament).set({ status: 'finished' }).where(eq(tournamentsTournament.id, w.pk));
    let page = (await competition(db(), w.pk))!;
    expect([page.placings, page.bracket]).toEqual([[], []]);
    await db().update(tournamentsTournamentparticipant).set({ place: 2 }).where(eq(tournamentsTournamentparticipant.userId, a.id));
    await db().update(tournamentsTournamentparticipant).set({ place: 1 }).where(eq(tournamentsTournamentparticipant.userId, d.id));
    page = (await competition(db(), w.pk))!;
    expect(page.placings.map((p) => [p.place, p.name, p.wins, p.losses])).toEqual([[1, 'ГЛЕБОВ Глеб', 1, 0], [2, 'АЛИЕВ Али', 1, 0]]);
  });

  it('a double elimination net reaches the page by sections with federation numbers; places by the last match ✳ 04.12.2026', async () => {
    const w = await world();
    await db().update(tournamentsTournament).set({ format: 'double_elimination', scheduleStatus: 'final' }).where(eq(tournamentsTournament.id, w.pk));
    await w.publish();
    const players = await Promise.all(Array.from({ length: 8 }, (_, i) => makeUser({ name: `Игроков Игрок${i}` })));
    for (const u of players) await db().insert(tournamentsTournamentparticipant).values(freshParticipant({ tournamentId: w.pk, userId: u.id }));
    const [t] = await db().select().from(tournamentsTournament).where(eq(tournamentsTournament.id, w.pk));
    await generateSheetBracket(db(), t, players.map((p) => p.id), { autoTables: false });
    let page = (await competition(db(), w.pk))!;
    expect(page.bracket).toEqual([]);
    expect(page.sections.map((m) => [m.number, m.section])).toEqual([
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => [n, 'upper']), ...[8, 9, 10, 11, 12].map((n) => [n, 'lower']), [13, 'places'], [14, 'places'],
    ]);
    expect([page.sections[9].a.from, page.sections[9].b.from, page.sections[0].a.player?.name]).toEqual([{ loser: 6 }, { winner: 8 }, 'ИГРОКОВ Игрок0']);
    expect(page.matches.filter((m) => m.stage === 'playoff').map((m) => m.label)).toEqual(['Верхняя сетка · № 1', 'Верхняя сетка · № 2', 'Верхняя сетка · № 3', 'Верхняя сетка · № 4']);
    // Доиграть: побеждает первый; турнир завершён — места по последней встрече.
    for (;;) {
      const ready = (await db().select().from(tournamentsMatch).where(eq(tournamentsMatch.tournamentId, w.pk)).orderBy(asc(tournamentsMatch.matchNumber)))
        .find((m) => m.status === 'in_progress' && m.player1Id && m.player2Id);
      if (!ready) break;
      Object.assign(ready, { score1: 3, score2: 1, winnerId: ready.player1Id, status: 'finished' });
      await advanceWinnerAndLoser(db(), await saveMatch(db(), ready), ready.player1Id, ready.player2Id);
    }
    await db().update(tournamentsTournament).set({ status: 'finished' }).where(eq(tournamentsTournament.id, w.pk));
    page = (await competition(db(), w.pk))!;
    expect(page.placings.map((p) => p.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(page.sections.find((m) => m.number === 7)!.winner).toBe('a');
  });
});
