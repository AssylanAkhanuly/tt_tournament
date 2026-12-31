/* Копирование настроек разряда в другие ✳ (31.12.2026, ENGINE.md «Несколько разрядов в одном турнире»). */

import type { EventKind } from '@/shared/lib/events';

export type CopyPart = 'schedule' | 'players';
/** У части — почему её в этот разряд не скопировать; `null` — можно. */
export type CopyTarget = EventKind & { id: string } & Record<CopyPart, string | null>;

async function call<T>(id: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/tournaments/${id}/copy-settings/`, { credentials: 'include', ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { detail?: string }).detail || 'Не выполнено (' + res.status + ')');
  return data as T;
}

export const fetchCopyTargets = async (id: string) => (await call<{ targets: CopyTarget[] }>(id)).targets;
export const copySettings = (id: string, to: string[], parts: CopyPart[]) =>
  call(id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to, parts }) });
