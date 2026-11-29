import 'server-only';

import { hasDatabase } from '../db/client';

/* Пока перенос не закончен, у одной ручки два исполнителя ✳ (29.11.2026, MIGRATION.md): своя
   реализация на Next, если у сервера есть база, и прежний Django — если нет (прод до переключения,
   любое окружение без DATABASE_URL). Ручка Next стоит в `app/api` и потому перехватывает адрес раньше
   правила `rewrites` из next.config; чтобы прод без базы не сломался, она сама отдаёт запрос Django —
   тем же путём, что и правило. */

const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

// Заголовки уровня соединения не пересылаются (RFC 9110 §7.6.1).
const HOP = ['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'host', 'content-length'];

export async function forward(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  for (const name of HOP) headers.delete(name);
  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: 'manual',
    signal: request.signal,
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    // Тело — целиком, а не потоком: поток уходит без Content-Length («chunked»), а WSGI-сервер Django
    // такое тело не читает — POST доходил пустым (вход отвечал «Неверная почта или пароль»).
    init.body = await request.arrayBuffer();
  }
  const upstream = await fetch(BACKEND + url.pathname + url.search, init);
  const out = new Headers(upstream.headers);
  out.delete('content-encoding'); // fetch уже распаковал тело
  out.delete('content-length');
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

type Handler<C> = (request: Request, context: C) => Promise<Response> | Response;

/** Ручка Next, если база есть; иначе — тот же запрос в Django. */
export function ported<C>(handler: Handler<C>): Handler<C> {
  return (request, context) => (hasDatabase() ? handler(request, context) : forward(request));
}
