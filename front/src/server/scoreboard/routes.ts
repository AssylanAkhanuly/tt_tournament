import 'server-only';

import { json, readJson } from '../http/drf';
import { etagFor, getBoard, listBoards, validKey, wire, writeBoard } from './service';
import { streamResponse } from './stream';
import { validateBoard } from './validate';

/* HTTP табло ✳ (29.11.2026): только перевод правил `service.ts` в ответы — те же коды, заголовки и тела,
   что у back/scoreboard/views.py. Открыто без входа, как и было: браузер OBS не умеет логиниться. */

type Ctx = { params: Promise<{ key: string }> };

const notFound = () => json({ detail: 'Страница не найдена.' }, { status: 404 });

/** GET /api/scoreboard/?tournament= — доски для выбора на пульте. */
export async function listRoute(request: Request) {
  const tournament = new URL(request.url).searchParams.get('tournament');
  return json({ boards: await listBoards(tournament) });
}

/** GET /api/scoreboard/<key>/ — снимок; 304, пока версия не сдвинулась. */
export async function getRoute(request: Request, { params }: Ctx) {
  const { key } = await params;
  if (!validKey(key)) return notFound();
  const board = await getBoard(key);
  const etag = etagFor(board);
  if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
  return json(wire(board), { headers: { ETag: etag } });
}

/** PUT /api/scoreboard/<key>/ — запись пульта с версией. */
export async function putRoute(request: Request, { params }: Ctx) {
  const { key } = await params;
  if (!validKey(key)) return notFound();
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const data = body.data as Record<string, unknown> | null;
  let errors: unknown = null;
  const result = await writeBoard(key, data && typeof data === 'object' ? data.rev : undefined, () => {
    const v = validateBoard(data);
    if (v.ok) return v.value;
    errors = v.errors;
    return null;
  });
  if (result.kind === 'invalid') return json(errors, { status: 400 });
  if (result.kind === 'conflict') return json(wire(result.row), { status: 409 });
  return json(wire(result.row), { headers: { ETag: etagFor(result.row) } });
}

/** GET /api/scoreboard/<key>/stream/ — поток изменений (SSE). */
export async function streamRoute(request: Request, { params }: Ctx) {
  const { key } = await params;
  if (!validKey(key)) return notFound();
  return streamResponse(key, request.signal);
}
