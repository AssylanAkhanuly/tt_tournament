import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { scoreboardScoreboard as boards } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { getRoute, listRoute, putRoute, streamRoute } from './routes';
import { frames } from './stream';

/* Перенос back/scoreboard/tests.py ✳ (29.11.2026): те же сценарии против ручек Next. */

withTestDatabase(['scoreboard_scoreboard']);

const CLEAN = {
  mode: 'single',
  match_label: 'MT',
  round_label: 'R 16',
  best_of: 5,
  status_lang: 'en',
  status_override: null,
  visible: true,
  first_server: '',
  left: { name: '', name2: '', country: '', games: 0, points: 0, timeout: false, card: '' },
  right: { name: '', name2: '', country: '', games: 0, points: 0, timeout: false, card: '' },
  team: { left: 0, right: 0, left_name: '', right_name: '' },
};

const payload = (rev: number, changes: Record<string, unknown> = {}) => ({ ...CLEAN, rev, ...changes });
const ctx = (key: string) => ({ params: Promise.resolve({ key }) });
const url = (key: string) => `http://test/api/scoreboard/${key}/`;

const get = (key: string, headers: Record<string, string> = {}) => getRoute(new Request(url(key), { headers }), ctx(key));
const put = (key: string, body: unknown) =>
  putRoute(new Request(url(key), { method: 'PUT', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }), ctx(key));

describe('scoreboard API', () => {
  it('GET creates the board with defaults', async () => {
    const response = await get('main');
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.rev).toBe(0);
    expect(data.mode).toBe('single'); // новая доска — одиночный разряд
    expect(data.left.points).toBe(0);
    expect(await db().select().from(boards).where(eq(boards.key, 'main'))).toHaveLength(1);
  });

  it('PUT stores the score and bumps the revision', async () => {
    await get('main');
    const response = await put('main', payload(0, { left: { ...CLEAN.left, name: 'Герасименко', country: 'kaz', games: 1, points: 9 } }));
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.rev).toBe(1);
    expect(data.left.points).toBe(9);
    // Код страны приводим к верхнему регистру: он идёт в эфир как есть.
    expect(data.left.country).toBe('KAZ');
  });

  it('a stale revision is rejected with the current state', async () => {
    await get('main');
    await put('main', payload(0, { visible: false }));
    const response = await put('main', payload(0));
    expect(response.status).toBe(409);
    const data = await response.json();
    expect(data.rev).toBe(1);
    expect(data.visible).toBe(false); // чужая запись уцелела
  });

  it('invalid values are rejected field by field', async () => {
    await get('main');
    const response = await put('main', payload(0, { best_of: 3, left: { ...CLEAN.left, name: 'x', country: 'KZ', points: 500 } }));
    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data).toHaveProperty('best_of');
    expect(data.left).toHaveProperty('points');
    expect(data.left).not.toHaveProperty('name');
  });

  it('an unchanged board answers 304', async () => {
    const first = await get('main');
    const etag = first.headers.get('ETag')!;
    expect(etag).toBe('W/"main-0"');
    expect((await get('main', { 'If-None-Match': etag })).status).toBe(304);
    await put('main', payload(0));
    expect((await get('main', { 'If-None-Match': etag })).status).toBe(200);
  });

  it('boards are independent', async () => {
    await get('table-1');
    await get('table-2');
    await put('table-1', payload(0, { left: { ...CLEAN.left, name: 'A', country: 'KAZ', points: 7 } }));
    const first = await (await get('table-1')).json();
    const second = await (await get('table-2')).json();
    expect(first.left.points).toBe(7);
    expect(second.left.points).toBe(0);
    expect(second.rev).toBe(0);
  });

  it('the list shows boards in key order with Django-style fields', async () => {
    await get('table-2');
    await get('table-1');
    const data = await (await listRoute(new Request('http://test/api/scoreboard/'))).json();
    expect(data.boards.map((b: { key: string }) => b.key)).toEqual(['table-1', 'table-2']);
    expect(Object.keys(data.boards[0])).toEqual(['key', 'title', 'tournament', 'table_number', 'rev', 'updated_at']);
    expect(data.boards[0].updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{6})?\+05:00$/);
  });

  it('a key that is not a slug is 404', async () => {
    expect((await get('no%20slug')).status).toBe(404);
    expect((await get('x'.repeat(41))).status).toBe(404);
  });

  it('stores serve, pair, time-out and card', async () => {
    await get('main');
    const data = await (await put('main', payload(0, {
      first_server: 'left2',
      left: { ...CLEAN.left, name: 'Герасименко', name2: 'Колодяжный', timeout: true, card: 'yellow' },
    }))).json();
    expect(data.first_server).toBe('left2');
    expect(data.left.name2).toBe('Колодяжный');
    expect(data.left.timeout).toBe(true);
    expect(data.left.card).toBe('yellow');
  });

  it('stores the mode and team names', async () => {
    await get('main');
    const data = await (await put('main', payload(0, {
      mode: 'team',
      team: { left: 3, right: 2, left_name: 'SPAIN', right_name: 'GERMANY' },
    }))).json();
    expect(data.mode).toBe('team');
    expect(data.team).toEqual({ left: 3, right: 2, left_name: 'SPAIN', right_name: 'GERMANY' });
  });

  it('rejects an unknown card, server and mode', async () => {
    await get('main');
    for (const [field, body] of [
      ['card', payload(0, { left: { ...CLEAN.left, card: 'blue' } })],
      ['first_server', payload(0, { first_server: 'left3' })],
      ['mode', payload(0, { mode: 'mixed' })],
    ] as const) {
      expect((await put('main', body)).status, field).toBe(400);
    }
  });
});

describe('scoreboard stream', () => {
  it('opens with the retry interval and the current score', async () => {
    await get('main');
    await put('main', payload(0, { left: { ...CLEAN.left, points: 7 } }));
    const stream = frames('main', { tickMs: 10 });
    expect((await stream.next()).value).toBe('retry: 250\n\n');
    const frame = (await stream.next()).value as string;
    expect(frame.startsWith('data: ')).toBe(true);
    expect(JSON.parse(frame.slice(6)).left.points).toBe(7);
    await stream.return(undefined);
  });

  it('sends a frame only after the score changes, a ping in between', async () => {
    await get('main');
    const stream = frames('main', { tickMs: 10, heartbeatMs: 30 });
    await stream.next(); // retry
    await stream.next(); // снимок
    expect((await stream.next()).value).toBe('event: ping\ndata: 1\n\n'); // тишина — пинг, не повтор снимка
    await put('main', payload(0, { left: { ...CLEAN.left, points: 3 } }));
    let frame = (await stream.next()).value as string;
    while (frame.startsWith('event: ping')) frame = (await stream.next()).value as string;
    expect(JSON.parse(frame.slice(6)).left.points).toBe(3);
    await stream.return(undefined);
  });

  it('ends by itself after the time limit', async () => {
    await get('main');
    let t = 0;
    const stream = frames('main', { tickMs: 1, maxMs: 5, now: () => (t += 1) });
    const all: string[] = [];
    for await (const f of stream) all.push(f);
    expect(all[0]).toBe('retry: 250\n\n');
    expect(all.length).toBeLessThan(10);
  });

  it('answers as an event stream and stops when the client leaves', async () => {
    const abort = new AbortController();
    const response = await streamRoute(new Request(url('main') + 'stream/', { headers: { Accept: 'text/event-stream' }, signal: abort.signal }), ctx('main'));
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/event-stream; charset=utf-8');
    expect(response.headers.get('Cache-Control')).toBe('no-cache, no-transform');
    const reader = response.body!.getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe('retry: 250\n\n');
    abort.abort();
    await reader.cancel();
  });
});
