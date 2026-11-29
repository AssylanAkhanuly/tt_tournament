import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/* Пересылка в Django ✳ (29.11.2026): тело POST доходит с Content-Length — WSGI-сервер не читает «chunked». */

let seen: { method?: string; length?: string; body?: string; path?: string } = {};
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    seen = { method: req.method, length: req.headers['content-length'], body, path: req.url };
    res.setHeader('Content-Type', 'application/json');
    res.end('{"ok":true}');
  });
});

beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  process.env.NEXT_PUBLIC_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe('forward', () => {
  it('sends the POST body with its length, keeps path and query', async () => {
    const { forward } = await import('./forward');
    const response = await forward(new Request('http://front/api/auth/login/email/?x=1', {
      method: 'POST', body: '{"email":"a@b.c"}', headers: { 'Content-Type': 'application/json' },
    }));
    expect(await response.json()).toEqual({ ok: true });
    expect(seen).toEqual({ method: 'POST', length: '17', body: '{"email":"a@b.c"}', path: '/api/auth/login/email/?x=1' });
  });
});
