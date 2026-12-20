/* Запрос к ручкам доступа: JSON или форма с файлом, отказ — `AccessError` с текстами по полям. */

/** Ошибка ответа: общий текст и тексты по полям (`{поле: ["…"]}`). */
export class AccessError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'AccessError';
  }
}

export type Raw = Record<string, unknown>;

export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: 'include',
      headers: typeof init?.body === 'string' ? { 'Content-Type': 'application/json' } : undefined,
      ...init,
    });
  } catch {
    throw new AccessError('Сервер недоступен', 0);
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as Raw;
  if (!res.ok) {
    const fields: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) if (Array.isArray(v) && typeof v[0] === 'string') fields[k] = v[0];
    const detail = typeof body.detail === 'string' ? body.detail : Object.values(fields)[0];
    throw new AccessError(detail ?? 'Ошибка (' + res.status + ')', res.status, fields);
  }
  return body as T;
}

export const send = <T>(url: string, method: string, data?: unknown) =>
  request<T>(url, { method, body: data === undefined ? undefined : JSON.stringify(data) });
