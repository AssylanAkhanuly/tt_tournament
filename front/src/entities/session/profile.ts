'use client';

/* Свои данные ✳ (30.11.2026, flows/14 Э14.9, flows/00j Э0.8; ACCESS.md «Свои данные») — транспорт:
   прочитать, сохранить контакты (`/api/auth/me/profile/`), сменить или снять фото (`/api/auth/me/avatar/`).
   ФИО и рейтинговые поля здесь не меняются — их ведёт председатель ГСК. */

import { useCallback, useEffect, useState } from 'react';

export type MyProfile = {
  id: string;
  name: string;
  email: string | null;
  /** Настоящий номер; служебная метка учётки по почте сюда не попадает. */
  phone: string | null;
  avatar: string | null;
  /** Регион из рейтинговой карточки — только на чтение. */
  region: string;
  sex: string;
};

/** Отказ сервера по полям: `{email: ["…"], phone: ["…"]}`. */
export class ContactsRefused extends Error {
  constructor(readonly fields: Partial<Record<'email' | 'phone', string>>) {
    super(Object.values(fields)[0] ?? 'Не сохранено');
    this.name = 'ContactsRefused';
  }
}

const PROFILE_URL = '/api/auth/me/profile/';

export async function fetchMyProfile(): Promise<MyProfile> {
  const res = await fetch(PROFILE_URL, { credentials: 'include' });
  if (!res.ok) throw new Error('Данные не загрузились (' + res.status + ')');
  return (await res.json()) as MyProfile;
}

export async function saveMyContacts(contacts: { email: string; phone: string }): Promise<MyProfile> {
  const res = await fetch(PROFILE_URL, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(contacts),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const first = (k: string) => (Array.isArray(body[k]) ? String((body[k] as unknown[])[0]) : undefined);
    const fields = { email: first('email'), phone: first('phone') };
    throw new ContactsRefused(Object.fromEntries(Object.entries(fields).filter(([, v]) => v)) as ContactsRefused['fields']);
  }
  return body as unknown as MyProfile;
}

/** Своё фото: файл — загрузить, `null` — снять. */
export async function setMyAvatar(file: File | null): Promise<void> {
  const init: RequestInit = { method: file ? 'POST' : 'DELETE', credentials: 'include' };
  if (file) {
    const form = new FormData();
    form.append('avatar', file);
    init.body = form;
  }
  const res = await fetch('/api/auth/me/avatar/', init);
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { detail?: string }).detail ?? 'Фото не сохранено (' + res.status + ')');
}

export function useMyProfile() {
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<{ data: MyProfile | null; error: string | null; tick: number } | null>(null);
  useEffect(() => {
    let live = true;
    fetchMyProfile()
      .then((data) => live && setState({ data, error: null, tick }))
      .catch((e: Error) => live && setState((prev) => ({ data: prev?.data ?? null, error: e.message, tick })));
    return () => {
      live = false;
    };
  }, [tick]);
  return {
    data: state?.data ?? null,
    error: state?.error ?? null,
    loading: state?.tick !== tick,
    reload: useCallback(() => setTick((t) => t + 1), []),
  };
}

/** Своя фигура по пояс ✳ (13.12.2026): файл — загрузить, `null` — снять. */
export async function setMyFigure(file: File | null): Promise<void> {
  const init: RequestInit = { method: file ? 'POST' : 'DELETE', credentials: 'include' };
  if (file) {
    const form = new FormData();
    form.append('figure', file);
    init.body = form;
  }
  const res = await fetch('/api/auth/me/figure/', init);
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { detail?: string }).detail ?? 'Фигура не сохранена (' + res.status + ')');
}
