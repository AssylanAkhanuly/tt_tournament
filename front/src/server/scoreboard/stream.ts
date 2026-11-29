import 'server-only';

import { boardRev, getBoard, wire } from './service';

/* Поток изменений одной доски (SSE) ✳ (29.11.2026, перенос `_stream` из back/scoreboard/views.py).

   Тот же контракт для клиента (`useScoreboardChannel`): первым кадром `retry: 250`, затем `data:` со
   счётом при каждом сдвиге версии, `event: ping` раз в 3 с тишины, сам закрывается через 300 с —
   EventSource переподключается через четверть секунды, в эфире это незаметно.

   Почему по-прежнему смотрим на строку в базе, а не ждём сигнала от пишущего: экземпляров сервера
   может быть несколько, общей памяти у них нет, общая — база. Отличие от Django: соединение не держит
   поток сервера, а закрытую вкладку видно сразу по `signal`, а не при следующей записи в сокет. */

export const SSE_TICK_MS = 300;
export const SSE_HEARTBEAT_MS = 3000;
export const SSE_MAX_MS = 300_000;

interface Options {
  signal?: AbortSignal;
  tickMs?: number;
  heartbeatMs?: number;
  maxMs?: number;
  now?: () => number;
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
  });

export async function* frames(key: string, opts: Options = {}): AsyncGenerator<string> {
  const { signal, tickMs = SSE_TICK_MS, heartbeatMs = SSE_HEARTBEAT_MS, maxMs = SSE_MAX_MS, now = Date.now } = opts;
  let lastRev: number | null = null;
  let lastSent = now();
  const started = now();

  yield 'retry: 250\n\n';

  while (!signal?.aborted && now() - started < maxMs) {
    const rev = await boardRev(key);
    if (rev === null) {
      await getBoard(key); // доски ещё нет — заводим и на следующем круге отдаём её снимок
      continue;
    }
    if (rev !== lastRev) {
      lastRev = rev;
      yield `data: ${JSON.stringify(wire(await getBoard(key)))}\n\n`;
      lastSent = now();
    } else if (now() - lastSent > heartbeatMs) {
      // Именованное событие, а не комментарий: комментарий до JS не доходит, и «тихо умерший»
      // поток выглядел бы живым до конца трансляции.
      yield 'event: ping\ndata: 1\n\n';
      lastSent = now();
    }
    await sleep(tickMs, signal);
  }
}

/** Ответ SSE поверх `frames`. Закрыли вкладку — `signal` прерывает цикл, соединение с базой свободно. */
export function streamResponse(key: string, signal: AbortSignal): Response {
  const encoder = new TextEncoder();
  const iterator = frames(key, { signal });
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await iterator.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(value));
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel() {
      await iterator.return(undefined);
    },
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no', // не буферизовать поток на прокси
    },
  });
}
