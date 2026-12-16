import 'server-only';

import { cookies } from 'next/headers';

import { ACCESS_COOKIE, REFRESH_COOKIE } from './cookies';
import { verify } from './jwt';

/** Вошёл ли посетитель — для страниц (серверных компонентов), где нет `Request`. Годится и одна кука обновления:
 *  короткий токен доступа мог истечь, а клиент обновит его сам при первом запросе; гостем считаем только того, у кого
 *  нет ни одного живого токена. Учётку не читаем — закрытые ручки всё равно проверят её сами. */
export async function signedIn(): Promise<boolean> {
  const jar = await cookies();
  const access = jar.get(ACCESS_COOKIE)?.value;
  if (access && (await verify(access, 'access'))) return true;
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  return !!refresh && !!(await verify(refresh, 'refresh'));
}
