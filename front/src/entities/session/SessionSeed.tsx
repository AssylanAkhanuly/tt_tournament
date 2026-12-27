'use client';

import { useMemo, type ReactNode } from 'react';

import { toUser } from './api';
import { SeedContext } from './useSession';

/** Вошедший с сервера — экранам под ним (`useSession`). `raw` — ответ `me/`. */
export function SessionSeed({ raw, children }: { raw: Record<string, unknown> | null; children: ReactNode }) {
  const user = useMemo(() => (raw ? toUser(raw) : null), [raw]);
  return <SeedContext value={user}>{children}</SeedContext>;
}
