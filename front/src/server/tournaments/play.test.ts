import { and, asc, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { db } from '../db/client';
import {
  notificationsNotification as notes, ratingRatingentry as entries, tournamentsGroupmatch as groupMatches, tournamentsMatch as matches,
  tournamentsScorelog as scoreLog, tournamentsTournament as tournaments, tournamentsTournamentgroup as groups, tournamentsTournamentparticipant as participants,
} from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson, call } from '../testing/http';
import { ratingCard } from '../testing/league';
import { enroll, RATING_TABLES, reload, tournament } from '../testing/rating';
import * as live from './live';
import * as play from './play';
import * as tts from './tts';

/* Ход турнира на сервере Next ✳ (29.11.2026): старт, столы, счёт сетки и групп с подтверждением соперником,
   отмена, неявка, плей-офф, снимок для опроса, журнал счёта, текущий матч игрока, объявление стола.
   У Django тестов на эти ручки не было — проверки написаны заново по поведению views.py. */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable', 'tournaments_scorelog', 'notifications_notification']);

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld(n = 4, format = 'single_elimination') {
  const admin = await makeUser({ name: 'Организатор', isStaff: true });
  const outsider = await makeUser({ name: 'Посторонний' });
  const t = await tournament(admin.id, { name: 'Кубок', status: 'open', format, groupSize: 4 });
  const players = [];
  for (let i = 0; i < n; i++) {
    const p = await makeUser({ name: `Игрок ${i}` });
    await enroll(t.id, p.id);
    players.push(p);
  }
  return { admin, outsider, t, players };
}
beforeEach(async () => { w = await makeWorld(); });

const pk = () => ({ pk: w.t.id });
const start = (user = w.admin.id) => callJson(play.startRoute, { user, body: {}, params: pk() });
const ready = async () =>
  db().select().from(matches).where(and(eq(matches.tournamentId, w.t.id), eq(matches.status, 'in_progress'))).orderBy(asc(matches.roundNumber), asc(matches.matchNumber));
const mctx = (id: number) => ({ pk: w.t.id, matchId: String(id) });
const score = (user: string, id: number, body: Record<string, unknown>) => callJson(play.scoreRoute, { user, body, params: mctx(id) });
const confirm = (user: string, id: number, accept: boolean) => callJson(play.confirmRoute, { user, body: { accept }, params: mctx(id) });
const matchRow = async (id: number) => (await db().select().from(matches).where(eq(matches.id, id)))[0];

describe('start', () => {
  it('only the organizer starts; single elimination makes the bracket and starts the tournament', async () => {
    expect((await start(w.outsider.id)).status).toBe(403);
    const r = await start();
    expect(r.status).toBe(200);
    expect(r.data.tournament.status).toBe('in_progress');
    // «До одного поражения» — лист 32-1 ✳ (07.12.2026): все 80 встреч листа; четверо по посеву расходятся по четвертям,
    // и первыми готовы полуфиналы (29, 30) — остальное до них — проходы.
    expect(r.data.matches).toHaveLength(80);
    expect((await ready()).map((m) => m.matchNumber)).toEqual([29, 30]);
    expect((await start()).status).toBe(400);
  });

  it('fewer than two participants — refused', async () => {
    w = await makeWorld(1);
    const r = await start();
    expect([r.status, r.data.detail]).toEqual([400, 'Нужно минимум 2 участника.']);
  });

  it('group format makes groups', async () => {
    w = await makeWorld(6, 'group_playoff');
    const r = await start();
    expect(r.status).toBe(200);
    expect(r.data.groups.map((g: { name: string; participants: unknown[] }) => [g.name, g.participants.length])).toEqual([['A', 3], ['B', 3]]);
    expect(r.data.groups[0].matches).toHaveLength(3);
    expect((await reload(w.t.id)).status).toBe('in_progress');
  });
});

describe('start: double elimination («до двух поражений») ✳ 04.12.2026', () => {
  it('builds the federation net by rating: the strongest on position 1, the second on position 2', async () => {
    w = await makeWorld(8, 'double_elimination');
    // Рейтинг по убыванию — обратный порядку записи: сильнейший записался последним.
    for (const [i, p] of w.players.entries()) await ratingCard(p.id, { value: `${100 + i}.00` });
    const r = await start();
    expect(r.status).toBe(200);
    expect(r.data.tournament.status).toBe('in_progress');
    const all = await db().select().from(matches).where(eq(matches.tournamentId, w.t.id)).orderBy(asc(matches.matchNumber));
    expect(all).toHaveLength(14);
    // Лист 8-2: встреча 1 — позиции 1 и 8, встреча 4 — позиции 7 и 2.
    const [strongest, second] = [w.players[7].id, w.players[6].id];
    expect([all[0].player1Id, all[3].player2Id]).toEqual([strongest, second]);
    expect(all.filter((m) => m.status === 'in_progress').map((m) => m.matchNumber)).toEqual([1, 2, 3, 4]);
  });

  it('more entries than the largest sheet — refused', async () => {
    w = await makeWorld(49, 'double_elimination');
    const r = await start();
    expect(r.status).toBe(400);
    expect(r.data.detail).toMatch(/48/);
    expect((await reload(w.t.id)).status).toBe('open');
  }, 60_000);
});

describe('bracket score', () => {
  it('the organizer records a score — the winner advances', async () => {
    await start();
    const [m] = await ready();
    const r = await score(w.admin.id, m.id, { score1: 3, score2: 1 });
    expect(r.status).toBe(200);
    expect([r.data.status, r.data.winner.id, r.data.table_number]).toEqual(['finished', m.player1Id, null]);
    // Полуфинал 29 листа 32-1 ведёт в финал 31.
    const final = (await db().select().from(matches).where(and(eq(matches.tournamentId, w.t.id), eq(matches.matchNumber, 31))))[0];
    expect(final.player1Id).toBe(m.player1Id);
    const [log] = await db().select().from(scoreLog);
    expect([log.action, log.matchLabel, log.score1, log.score2, log.enteredByName]).toEqual(['score', 'Р4 · М29', 3, 1, 'Организатор']);
  });

  it('a player proposes, the opponent confirms; the proposer cannot confirm their own', async () => {
    await start();
    const [m] = await ready();
    const r = await score(m.player1Id!, m.id, { score1: 3, score2: 2 });
    expect([r.status, r.data.status, r.data.proposed_score1, r.data.proposed_by.id]).toEqual([200, 'score_proposed', 3, m.player1Id]);
    const [note] = await db().select().from(notes).where(and(eq(notes.userId, m.player2Id!), eq(notes.type, 'score_proposed')));
    expect(note.body).toBe('Игрок 0 ввёл счёт 3:2 — подтвердите или отклоните');
    expect((await score(m.player1Id!, m.id, { score1: 3, score2: 0 })).data.detail).toBe('Вы уже ввели счёт — ожидайте подтверждения соперника.');
    expect((await confirm(m.player1Id!, m.id, true)).status).toBe(400);
    expect((await confirm(w.outsider.id, m.id, true)).status).toBe(403);
    const ok = await confirm(m.player2Id!, m.id, true);
    expect([ok.status, ok.data.status, ok.data.score1, ok.data.score2, ok.data.proposed_score1]).toEqual([200, 'finished', 3, 2, null]);
    expect(await db().select().from(notes).where(and(eq(notes.userId, m.player2Id!), eq(notes.type, 'score_proposed')))).toHaveLength(0);
  });

  it('rejecting reopens the match and tells the proposer', async () => {
    await start();
    const [m] = await ready();
    await score(m.player2Id!, m.id, { score1: 0, score2: 3 });
    const r = await confirm(m.player1Id!, m.id, false);
    expect([r.status, r.data.status, r.data.proposed_score1]).toEqual([200, 'in_progress', null]);
    const [note] = await db().select().from(notes).where(and(eq(notes.userId, m.player2Id!), eq(notes.type, 'score_rejected')));
    expect(note.body).toBe('Игрок 0 отклонил счёт — согласуйте результат заново');
    expect((await db().select().from(scoreLog)).map((l) => l.action)).toEqual(['propose', 'reject']);
  });

  it('rules: no draws, no negatives, walkover only by the organizer, not before the match starts', async () => {
    await start();
    const [m] = await ready();
    expect((await score(w.admin.id, m.id, { score1: 2, score2: 2 })).data.detail).toBe('Ничья недопустима.');
    expect((await score(w.admin.id, m.id, { score1: -1, score2: 3 })).data.detail).toBe('Счёт не может быть отрицательным.');
    expect((await score(w.admin.id, m.id, { score1: 3 })).data.detail).toBe('Укажите score1 и score2.');
    expect((await score(m.player1Id!, m.id, { walkover: true, winner: 1 })).status).toBe(403);
    const wo = await score(w.admin.id, m.id, { walkover: true, winner: 2 });
    expect([wo.data.is_walkover, wo.data.winner.id, wo.data.score1]).toEqual([true, m.player2Id, 0]);
  });

  it('a match without players yet has not started', async () => {
    await start();
    // Финал листа 32-1 — встреча 31: до полуфиналов в нём никого.
    const final = (await db().select().from(matches).where(and(eq(matches.tournamentId, w.t.id), eq(matches.matchNumber, 31))))[0];
    expect((await score(w.admin.id, final.id, { score1: 3, score2: 0 })).data.detail).toBe('Матч ещё не начался.');
  });

  it('the last match finishes the tournament and applies the rating; reset brings it back', async () => {
    w = await makeWorld(4, 'group_playoff');
    await start();
    expect((await callJson(play.playoffRoute, { user: w.admin.id, body: {}, params: pk() })).status).toBe(200);
    let last = 0;
    for (let guard = 0; guard < 20; guard++) {
      const [m] = await ready();
      if (!m) break;
      expect((await score(w.admin.id, m.id, { score1: 3, score2: 1 })).status).toBe(200);
      last = m.id;
    }
    const done = await reload(w.t.id);
    expect(done.status).toBe('finished');
    expect(done.finishedAt).not.toBeNull();
    expect((await db().select().from(entries).where(eq(entries.tournamentId, w.t.id))).length).toBeGreaterThan(0);
    const first = (await db().select().from(matches).where(and(eq(matches.tournamentId, w.t.id), eq(matches.roundNumber, 1))).orderBy(asc(matches.matchNumber)))[0];
    expect((await callJson(play.resetRoute, { user: w.admin.id, body: {}, params: mctx(first.id) })).data.detail).toBe('Сначала отмените результат следующего матча.');
    const r = await callJson(play.resetRoute, { user: w.admin.id, body: {}, params: mctx(last) });
    expect([r.status, r.data.status, r.data.score1]).toEqual([200, 'in_progress', null]);
    const back = await reload(w.t.id);
    expect([back.status, back.finishedAt]).toEqual(['in_progress', null]);
    expect(await db().select().from(entries).where(and(eq(entries.tournamentId, w.t.id), eq(entries.isReverted, false)))).toHaveLength(0);
  });
});

describe('tables', () => {
  it('tables CRUD with a unique number per tournament', async () => {
    const create = (body: Record<string, unknown>, user = w.admin.id) => callJson(play.tableCreateRoute, { user, body, params: pk() });
    expect((await create({ number: 1 }, w.outsider.id)).status).toBe(403);
    const a = await create({ number: 1 });
    expect([a.status, a.data.display_name, a.data.is_active]).toEqual([201, 'Стол 1', true]);
    expect((await create({ number: 1 })).status).toBe(400);
    const b = await create({ number: 2, name: 'Центральный' });
    expect(b.data.display_name).toBe('Центральный');
    const tctx = (id: number) => ({ pk: w.t.id, tableId: String(id) });
    expect((await callJson(play.tablePatchRoute, { user: w.admin.id, method: 'PATCH', body: { is_active: false }, params: tctx(a.data.id) })).data.is_active).toBe(false);
    expect((await callJson(play.tableDeleteRoute, { user: w.admin.id, method: 'DELETE', params: tctx(b.data.id) })).status).toBe(204);
    expect((await callJson(play.tablesRoute, { user: w.outsider.id, params: pk() })).data.map((x: { number: number }) => x.number)).toEqual([1]);
  });

  it('assigning a table starts a waiting match and notifies the players; a busy table is refused', async () => {
    w = await makeWorld(8);
    await start();
    const all = await db().select().from(matches).where(eq(matches.tournamentId, w.t.id)).orderBy(asc(matches.id));
    const [m1, m2] = await ready();
    const table = (id: number, n: number | null) => callJson(play.matchTableRoute, { user: w.admin.id, method: 'PATCH', body: { table_number: n }, params: mctx(id) });
    expect((await table(m1.id, 5)).data.table_number).toBe(5);
    const busy = await table(m2.id, 5);
    expect([busy.status, busy.data.detail]).toEqual([400, 'Стол 5 уже занят другим матчем.']);
    expect((await table(m2.id, 0)).data.detail).toBe('Номер стола должен быть положительным числом.');
    const pending = all.find((m) => m.status === 'pending')!;
    await db().update(matches).set({ player1Id: w.players[0].id, player2Id: w.players[1].id }).where(eq(matches.id, pending.id));
    const r = await table(pending.id, 6);
    expect([r.data.status, r.data.table_number]).toEqual(['in_progress', 6]);
    const [note] = await db().select().from(notes).where(and(eq(notes.userId, w.players[0].id), eq(notes.matchId, pending.id)));
    expect(note.body).toBe('Стол 6: вы против Игрок 1');
    expect((await table(pending.id, null)).data.status).toBe('pending');
  });
});

describe('groups, absence and playoff', () => {
  beforeEach(async () => { w = await makeWorld(6, 'group_playoff'); await start(); });
  const groupMatch = async () => {
    const [g] = await db().select().from(groups).where(eq(groups.tournamentId, w.t.id)).orderBy(asc(groups.order));
    const [m] = await db().select().from(groupMatches).where(eq(groupMatches.groupId, g.id)).orderBy(asc(groupMatches.matchNumber));
    return { g, m, ctx: { pk: w.t.id, groupId: String(g.id), matchId: String(m.id) } };
  };

  it('a group score updates standings; a player only scores a started match; reset rolls back', async () => {
    const { m, ctx } = await groupMatch();
    expect((await callJson(play.groupScoreRoute, { user: m.player1Id!, body: { score1: 3, score2: 0 }, params: ctx })).data.detail).toBe('Матч ещё не начался.');
    const r = await callJson(play.groupScoreRoute, { user: w.admin.id, body: { score1: 3, score2: 1 }, params: ctx });
    expect([r.status, r.data.status, r.data.winner.id]).toEqual([200, 'finished', m.player1Id]);
    const groupsNow = (await callJson(live.groupsRoute, { user: w.outsider.id, params: pk() })).data;
    const winner = groupsNow[0].participants.find((p: { user: { id: string } }) => p.user.id === m.player1Id);
    expect([winner.points, winner.wins, winner.diff, winner.place]).toEqual([2, 1, 2, 1]);
    const reset = await callJson(play.groupResetRoute, { user: w.admin.id, body: {}, params: ctx });
    expect([reset.data.status, reset.data.score1]).toEqual(['pending', null]);
    const after = (await callJson(live.groupsRoute, { user: w.outsider.id, params: pk() })).data[0].participants.find((p: { user: { id: string } }) => p.user.id === m.player1Id);
    expect(after.points).toBe(0);
  });

  it('players propose and confirm a group score once the match has a table', async () => {
    const { m, ctx } = await groupMatch();
    await callJson(play.groupMatchTableRoute, { user: w.admin.id, method: 'PATCH', body: { table_number: 1 }, params: ctx });
    const p = await callJson(play.groupScoreRoute, { user: m.player2Id!, body: { score1: 1, score2: 3 }, params: ctx });
    expect(p.data.status).toBe('score_proposed');
    const c = await callJson(play.groupConfirmRoute, { user: m.player1Id!, body: { accept: true }, params: ctx });
    expect([c.data.status, c.data.winner.id]).toEqual(['finished', m.player2Id]);
  });

  it('marking absent forfeits the unplayed group matches', async () => {
    const [part] = await db().select().from(participants).where(and(eq(participants.tournamentId, w.t.id), eq(participants.userId, w.players[0].id)));
    const r = await callJson(play.absentRoute, { user: w.admin.id, method: 'PATCH', body: { is_absent: true, auto_forfeit: true }, params: { pk: w.t.id, participantId: String(part.id) } });
    expect([r.status, r.data.is_absent]).toEqual([200, true]);
    const own = (await db().select().from(groupMatches)).filter((m) => [m.player1Id, m.player2Id].includes(w.players[0].id));
    expect(own.length).toBeGreaterThan(0);
    expect(own.every((m) => m.isWalkover && m.status === 'finished' && m.winnerId !== w.players[0].id)).toBe(true);
    const back = await callJson(play.absentRoute, { user: w.admin.id, method: 'PATCH', body: { is_absent: false }, params: { pk: w.t.id, participantId: String(part.id) } });
    expect(back.data.is_absent).toBe(false);
    expect((await db().select().from(groupMatches)).filter((m) => m.isWalkover)).toHaveLength(0);
  });

  it('the playoff seeds everyone from the groups and locks group results', async () => {
    const r = await callJson(play.playoffRoute, { user: w.admin.id, body: {}, params: pk() });
    expect(r.status).toBe(200);
    const counted = new Set(r.data.matches.flatMap((m: { player1: { id: string } | null; player2: { id: string } | null }) => [m.player1?.id, m.player2?.id]).filter(Boolean));
    expect(counted.size).toBe(6);
    const { ctx } = await groupMatch();
    expect((await callJson(play.groupScoreRoute, { user: w.admin.id, body: { score1: 3, score2: 0 }, params: ctx })).data.detail).toBe('Плей-офф уже начат — групповые результаты заблокированы.');
  });
});

describe('state, score log, active match', () => {
  it('state returns a short answer while nothing changed', async () => {
    await start();
    const first = await callJson(live.stateRoute, { params: pk() });
    expect([first.status, first.data.changed, first.data.matches.length, first.data.participants.length]).toEqual([200, true, 80, 4]);
    const same = await callJson(live.stateRoute, { params: pk(), url: `http://test/x/?rev=${first.data.rev}` });
    expect(same.data).toEqual({ rev: first.data.rev, changed: false });
    const [m] = await ready();
    await score(w.admin.id, m.id, { score1: 3, score2: 0 });
    const next = await callJson(live.stateRoute, { params: pk(), url: `http://test/x/?rev=${first.data.rev}` });
    expect(next.data.changed).toBe(true);
    expect(next.data.rev).not.toBe(first.data.rev);
  });

  it('the score log is for staff and club admins only', async () => {
    await start();
    const [m] = await ready();
    await score(w.admin.id, m.id, { score1: 3, score2: 1 });
    const url = `http://test/x/?tournament_id=${w.t.id}`;
    expect((await callJson(live.scoreLogRoute, { user: w.outsider.id, url })).status).toBe(403);
    const r = await callJson(live.scoreLogRoute, { user: w.admin.id, url });
    expect(r.data.map((l: { action: string; tournament_name: string }) => [l.action, l.tournament_name])).toEqual([['score', 'Кубок']]);
    expect((await callJson(live.scoreLogRoute, { user: w.admin.id })).status).toBe(400);
  });

  it('the active match of a player, with a pending proposal', async () => {
    expect((await callJson(live.activeMatchRoute, { user: w.players[0].id })).data).toEqual({ active_match: null });
    await start();
    const [m] = await ready();
    await score(m.player1Id!, m.id, { score1: 3, score2: 1 });
    const mine = (await callJson(live.activeMatchRoute, { user: m.player2Id! })).data.active_match;
    expect([mine.kind, mine.tournament_name, mine.match_id, mine.opponent_name, mine.you_is_player1, mine.awaiting_my_confirmation, mine.i_proposed])
      .toEqual(['bracket', 'Кубок', m.id, 'Игрок 0', false, true, false]);
  });
});

describe('table call voice', () => {
  const body = { player1: '  Иванов  Иван ', player2: 'Петров', table_number: 3, voice_id: 'voice_1' };
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('without a key — 503; outsiders — 403', async () => {
    vi.stubEnv('ELABS_KEY', '');
    expect((await callJson(tts.tableCallRoute, { user: w.admin.id, body, params: pk() })).status).toBe(503);
    expect((await callJson(tts.tableCallRoute, { user: w.outsider.id, body, params: pk() })).status).toBe(403);
  });

  it('the phrase goes to ElevenLabs once, then comes from the cache', async () => {
    vi.stubEnv('ELABS_KEY', 'test-key');
    vi.stubEnv('MEDIA_ROOT', (await import('node:os')).tmpdir() + `/tts-${Date.now()}`);
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const first = await call(tts.tableCallRoute, { user: w.admin.id, body, params: pk() });
    expect([first.status, first.headers.get('X-TTS-Cache'), first.headers.get('Content-Type')]).toEqual([200, 'MISS', 'audio/mpeg']);
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    const sent = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(sent.text).toBe('Иванов Иван и Петров, стол 3.');
    const second = await call(tts.tableCallRoute, { user: w.admin.id, body, params: pk() });
    expect(second.headers.get('X-TTS-Cache')).toBe('HIT');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((await callJson(tts.tableCallRoute, { user: w.admin.id, body: { ...body, voice_id: 'bad id!' }, params: pk() })).data.detail).toBe('Invalid ElevenLabs voice id.');
    void tournaments;
  });
});
