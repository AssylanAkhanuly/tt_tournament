// Серверная часть: страницы забирают счёт сразу на сервере и отдают его уже в разметке. Плашка в OBS
// появляется с верным счётом сразу после перезапуска сцены, не дожидаясь первого кадра потока.
//
// ✳ 29.11.2026 (MIGRATION.md): если у сервера Next своя база — счёт читается прямо из неё, без похода
// по HTTP; иначе, как прежде, — у Django.

import 'server-only';

import { hasDatabase } from '@/server/db/client';
import { getBoard, validKey, wire } from '@/server/scoreboard/service';

import { DEFAULT_STATE, type ScoreboardState } from './model';

// 127.0.0.1, а не localhost: Node сначала идёт на ::1, а runserver слушает
// только IPv4 — см. next.config.ts.
const BACKEND = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

export async function fetchBoard(key: string): Promise<ScoreboardState> {
  try {
    if (hasDatabase()) {
      if (!validKey(key)) return { ...DEFAULT_STATE, key };
      return wire(await getBoard(key)) as ScoreboardState;
    }
    const response = await fetch(`${BACKEND}/api/scoreboard/${encodeURIComponent(key)}/`, {
      cache: 'no-store',
    });
    if (!response.ok) return { ...DEFAULT_STATE, key };
    return (await response.json()) as ScoreboardState;
  } catch {
    // Бэкенд недоступен — страница всё равно должна открыться: оператор увидит
    // «нет связи», а в эфире будет пустая плашка вместо ошибки Next.
    return { ...DEFAULT_STATE, key };
  }
}
