'use client';

/* Хук сессии: один источник на всю страницу.

   Оболочка экрана и карточка спортсмена спрашивают «кто вошёл» одновременно.
   Отдельный запрос из каждого компонента дал бы два ответа, которые на время
   могут разойтись: в меню уже «Выйти», а в карточке ещё нет кнопок
   председателя. Поэтому
   состояние общее (`useSyncExternalStore`), и запрос за ним уходит один раз. */

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from 'react';

import { rememberAccount } from './accounts';
import {
  fetchMe,
  loginByEmail,
  logout,
  switchAccount,
  ROLE_FEDERATION_ADMIN,
  ROLE_GSK_CHAIRMAN,
  type SessionUser,
} from './api';

type State = { user: SessionUser | null; loaded: boolean };

let state: State = { user: null, loaded: false };
const listeners = new Set<() => void>();

const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// На сервере сессии нет вовсе: куки читает браузер, а страница рендерится как
// для гостя и уточняется после гидратации.
const SERVER: State = { user: null, loaded: false };

/** Вошедший, которого узнал сервер страницы ✳ (27.12.2026): действует, пока браузер не спросил сам, — страница приходит
 *  готовой, а не пустой до ответа `me/`. Кладёт `SessionSeed`. */
export const SeedContext = createContext<SessionUser | null>(null);

let inflight: Promise<void> | null = null;

function load(): Promise<void> {
  if (inflight) return inflight;
  inflight = fetchMe()
    .then((user) => {
      // Открытая сессия попадает в карточки входа, даже если вошли до них.
      if (user) rememberAccount(user);
      set({ user, loaded: true });
    })
    .catch(() => set({ user: null, loaded: true }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useSession() {
  const seed = useContext(SeedContext);
  const store = useSyncExternalStore(subscribe, () => state, () => SERVER);
  const s: State = store.loaded || !seed ? store : { user: seed, loaded: true };

  useEffect(() => {
    if (!state.loaded) void load();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const user = await loginByEmail(email, password);
    rememberAccount(user);
    set({ user, loaded: true });
    return user;
  }, []);

  /** Перейти в сохранённый аккаунт устройства без пароля; нет его сессии — `null`. */
  const switchTo = useCallback(async (userId: string) => {
    const user = await switchAccount(userId).catch(() => null);
    if (user) {
      rememberAccount(user);
      set({ user, loaded: true });
    }
    return user;
  }, []);

  const signOut = useCallback(async () => {
    await logout().catch(() => undefined);
    set({ user: null, loaded: true });
  }, []);

  return {
    user: s.user,
    loading: !s.loaded,
    /** По роли экран решает, что показать. Права всё равно проверяет сервер. */
    isGskChairman: !!s.user?.roles.some((r) => r.kind === ROLE_GSK_CHAIRMAN),
    isFederationAdmin: !!s.user?.roles.some((r) => r.kind === ROLE_FEDERATION_ADMIN),
    /** Есть ли у человека роль этого вида — для кабинетов без своего флага. */
    hasRole: (kind: string) => !!s.user?.roles.some((r) => r.kind === kind),
    signIn,
    signOut,
    switchTo,
    reload: load,
  };
}
