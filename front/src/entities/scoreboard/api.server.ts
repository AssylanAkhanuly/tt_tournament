// Серверная часть: страницы забирают счёт сразу на сервере и отдают его уже в разметке. Плашка в OBS
// появляется с верным счётом сразу после перезапуска сцены, не дожидаясь первого кадра потока.
// Счёт читается прямо из базы, без похода по HTTP ✳ (29.11.2026, MIGRATION.md).

import 'server-only';

import { getBoard, validKey, wire } from '@/server/scoreboard/service';

import { DEFAULT_STATE, type ScoreboardState } from './model';

export async function fetchBoard(key: string): Promise<ScoreboardState> {
  try {
    if (!validKey(key)) return { ...DEFAULT_STATE, key };
    return wire(await getBoard(key)) as ScoreboardState;
  } catch {
    // База недоступна — страница всё равно должна открыться: оператор увидит
    // «нет связи», а в эфире будет пустая плашка вместо ошибки Next.
    return { ...DEFAULT_STATE, key };
  }
}
