import type { ReactNode } from 'react';

import { SessionSeed } from '@/entities/session/SessionSeed';
import { pageRequest, pageUser } from '@/server/auth/pageUser';
import { serializeUser } from '@/server/users/service';

/** Рамка страниц турнира судьи и бригады ✳ (27.12.2026): вошедший известен с сервера, оболочка не ждёт `me/`. */
export async function PageSession({ children }: { children: ReactNode }) {
  const user = await pageUser();
  const raw = user ? ((await serializeUser(user, await pageRequest())) as Record<string, unknown>) : null;
  return <SessionSeed raw={raw}>{children}</SessionSeed>;
}
