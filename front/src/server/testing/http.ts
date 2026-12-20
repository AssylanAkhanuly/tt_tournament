import { issue } from '../auth/jwt';
import { cookieHeader } from './factories';

/* Вызов ручки в тесте ✳ (29.11.2026): запрос с кукой входа нужного человека (или гостевой), тело JSON,
   параметры адреса — как их отдаёт Next (`params` — обещание). */

export type Route = (request: Request, context: never) => Promise<Response> | Response;

export interface CallOptions {
  user?: string | null;
  method?: string;
  body?: unknown;
  /** Форма с файлом вместо JSON. */
  form?: FormData;
  params?: Record<string, string>;
  url?: string;
}

export async function call(route: Route, opts: CallOptions = {}) {
  const jar: Record<string, string> = opts.user ? { access_token: await issue(opts.user, 'access') } : {};
  const request = new Request(opts.url ?? 'http://test/api/x/', {
    method: opts.method ?? (opts.body === undefined && !opts.form ? 'GET' : 'POST'),
    headers: { Cookie: cookieHeader(jar), ...(opts.form ? {} : { 'Content-Type': 'application/json' }) },
    body: opts.form ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
  });
  return route(request, { params: Promise.resolve(opts.params ?? {}) } as never);
}

/** Ответ JSON с кодом — для проверок одной строкой. */
export async function callJson(route: Route, opts: CallOptions = {}) {
  const r = await call(route, opts);
  const text = await r.text();
  return { status: r.status, data: text ? JSON.parse(text) : null };
}
