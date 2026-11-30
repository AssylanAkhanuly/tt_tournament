/* Общий запрос транспорта ✳ (30.11.2026; первыми — кабинеты ролей 15, 23–25): JSON, куки первой стороны, отказ —
   текстом сервера (`detail`). */

export type Raw = Record<string, unknown>;

export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const json = typeof init?.body === 'string';
  const res = await fetch(url, { credentials: 'include', headers: json ? { 'Content-Type': 'application/json' } : undefined, ...init });
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as Raw;
  if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'Ошибка (' + res.status + ')');
  return body as T;
}

export const send = <T>(url: string, method: string, data?: unknown) =>
  request<T>(url, { method, body: data === undefined ? undefined : JSON.stringify(data) });

export const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
export const strOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
