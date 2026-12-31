import type { Pool } from 'pg';
import { expect, it, vi } from 'vitest';

import { closeDatabase, useDatabase } from './client';

/* Обрыв простаивающего соединения ✳ (01.01.2027): событие `error` пула без обработчика — исключение на весь процесс. */
it('a dropped idle connection does not bring the process down', async () => {
  await closeDatabase();
  useDatabase(process.env.TEST_DATABASE_URL ?? 'postgres://localhost/none');
  const pool = (globalThis as unknown as { ttPool: Pool }).ttPool;
  const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(() => pool.emit('error', new Error('Connection terminated unexpectedly'), {} as never)).not.toThrow();
  expect(said).toHaveBeenCalledOnce();
  said.mockRestore();
  await closeDatabase();
});
