import 'server-only';

import { eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { usersUser } from '../db/schema';
import { CommandError, flag, type Args, type Out } from './cli';

/** Отметить учётку проверочной: в списках людей её не будет. `--off` — снять отметку. */
export async function demoAccount(x: Exec, args: Args, [email]: string[], out: Out) {
  const on = !flag(args, 'off');
  if (!email) throw new CommandError('Нужна почта учётки.');
  const rows = await x.update(usersUser).set({ isDemo: on }).where(eq(usersUser.email, email)).returning({ id: usersUser.id });
  if (!rows.length) throw new CommandError('Учётки с такой почтой нет');
  out(on ? 'Учётка проверочная: в списках её нет' : 'Отметка снята');
}
