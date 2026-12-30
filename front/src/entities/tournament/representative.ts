/* Тренер-представитель региона на турнире ✳ (30.12.2026, ADMISSION.md «Тренер-представитель»): кого назначил старший тренер. */

import { useCallback, useEffect, useState } from 'react';

export type RepresentativePerson = { id: string; name: string; avatar: string | null };

const url = (id: string) => `/api/tournaments/${id}/representative/`;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: 'include', ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { detail?: string }).detail || 'Не выполнено (' + res.status + ')');
  return data as T;
}

type Current = { region: string; representative: RepresentativePerson | null };

export function useRepresentative(id: string) {
  const [data, setData] = useState<Current | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    // Не загрузился — кнопки просто нет: заявку тренера это не держит.
    call<Current>(url(id)).then((d) => live && setData(d), () => {});
    return () => {
      live = false;
    };
  }, [id, tick]);
  return { data, reload: useCallback(() => setTick((t) => t + 1), []) };
}

export const findRepresentatives = (id: string, q: string) => call<RepresentativePerson[]>(url(id) + '?' + new URLSearchParams({ q }));

/** Назначить; `null` — снять. */
export const setRepresentative = (id: string, userId: string | null) =>
  call(url(id), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: userId }) });
